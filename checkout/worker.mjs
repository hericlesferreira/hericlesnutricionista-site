const PRICE = 4700
const BASE = '/api/protocolo-glp1'
const ASAAS_BASE = 'https://api-sandbox.asaas.com/v3/'
const AUTH_CODES = new Set(['invalid_environment', 'access_token_not_found', 'invalid_access_token_format', 'invalid_access_token'])
const SAFE_DESCRIPTIONS = new Set([
  'A chave de API informada não pertence a este ambiente',
  "O cabeçalho de autenticação 'access_token' é obrigatório e não foi encontrado na requisição",
  'O valor fornecido não parece ser uma chave de API válida do Asaas. Verifique o formato da sua chave',
  'A chave de API fornecida é inválida',
  'O CPF ou CNPJ informado é inválido.',
  'O campo items deve ser informado.',
])
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const PAYMENT_ID = /^pay_[a-zA-Z0-9_-]{1,96}$/
const REFUSAL_CARDS = new Set(['5184019740373151', '4916561358240741'])
const TEST_CARDS = new Set([...REFUSAL_CARDS, '4539656048392220', '5263837253278275', '347175696623141', '6011665074930565'])
const ATTRIBUTION = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id']
const STATES = {
  PAYMENT_CONFIRMED: 'paid',
  PAYMENT_RECEIVED: 'paid',
  PAYMENT_OVERDUE: 'expired',
  PAYMENT_REFUNDED: 'refunded',
  PAYMENT_PARTIALLY_REFUNDED: 'partially_refunded',
  PAYMENT_REFUND_IN_PROGRESS: 'refund_pending',
  PAYMENT_CHARGEBACK_REQUESTED: 'chargeback',
  PAYMENT_CHARGEBACK_DISPUTE: 'chargeback',
  PAYMENT_AWAITING_CHARGEBACK_REVERSAL: 'chargeback',
  PAYMENT_CREDIT_CARD_CAPTURE_REFUSED: 'refused',
  PAYMENT_AWAITING_RISK_ANALYSIS: 'review',
  PAYMENT_APPROVED_BY_RISK_ANALYSIS: 'pending',
  PAYMENT_REPROVED_BY_RISK_ANALYSIS: 'refused',
}
const FINAL = new Set(['paid', 'refunded', 'partially_refunded', 'refund_pending', 'chargeback'])

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function options(env) {
  const result = [{ method: 'PIX', installments: 1, cents: PRICE }]
  const totals = (env.CARD_TOTALS_CENTS || '').split(',').map(Number)
  if (totals.length === 3 && totals.every((total, index) => Number.isSafeInteger(total) &&
      total >= PRICE && total <= PRICE * 2 && total % (index + 1) === 0 &&
      (index === 0 || total > totals[index - 1]))) {
    totals.forEach((cents, index) => result.push({ method: 'CREDIT_CARD', installments: index + 1, cents }))
  }
  return result
}

function enabled(env) {
  return env.ASAAS_ENV === 'sandbox' && !!(env.ASAAS_API_KEY && env.ASAAS_WEBHOOK_TOKEN && env.ORDERS)
}

async function hash(input) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

async function validWebhook(request, env) {
  const supplied = request.headers.get('asaas-access-token') || ''
  const [left, right] = await Promise.all([hash(supplied), hash(env.ASAAS_WEBHOOK_TOKEN)])
  let difference = 0
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  return difference === 0
}

function checkoutLog(order, stage, outcome, details = {}) {
  const entry = { event: 'checkout_pix_sandbox', orderId: order.id, method: order.method, stage, outcome, ...details }
  if (outcome === 'error') console.warn(entry)
  else console.info(entry)
}

function diagnostic(order, code) {
  return { code, orderId: order.id }
}

function providerError(context, stage, code, httpStatus, details = {}) {
  checkoutLog(context, stage, 'error', { asaasHttpStatus: httpStatus, code, ...details })
  return Object.assign(new Error(code), { code, httpStatus, ...details })
}

function safeAsaasCode(code) {
  if (typeof code !== 'string') return null
  if (AUTH_CODES.has(code)) return code
  // Treat even the provider's code as untrusted. Exclude tokens, IDs and values.
  return /^(?:invalid|access_token|required|missing|not_found|forbidden|unauthorized|customer|payment|pix|credit_?card|capture|permission|rate_limit)(?:_[a-zA-Z]+){0,7}$/.test(code) &&
    code.length <= 64 ? code : null
}

async function asaas(env, context, stage, path, body, validResponse) {
  checkoutLog(context, stage, 'started')
  let response
  try {
    response = await fetch(new URL(path, ASAAS_BASE), {
      method: body ? 'POST' : 'GET',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json',
        access_token: env.ASAAS_API_KEY, 'User-Agent': 'HericlesNutriCheckout/1.0' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(65000),
      redirect: 'manual',
    })
  } catch (error) {
    // Fetch exceptions can contain the full URL, including the customer filter.
    const failure = error.name === 'TimeoutError' ? 'timeout' : 'transport'
    throw providerError(context, stage, stage + '_UNAVAILABLE', null, { failure })
  }
  // Never forward the API key or the request body to a redirect target.
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel()
    throw providerError(context, stage, stage + '_REDIRECT', response.status)
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const asaasErrors = (Array.isArray(payload?.errors) ? payload.errors : []).slice(0, 5).map(item => ({
      code: safeAsaasCode(item?.code),
      description: SAFE_DESCRIPTIONS.has(item?.description) ? item.description :
        item?.description ? '[descrição omitida por privacidade]' : null,
    }))
    const auth = [401, 403].includes(response.status) || asaasErrors.some(item => AUTH_CODES.has(item.code))
    const code = auth ? 'ASAAS_AUTH_REJECTED' : stage
    throw providerError(context, stage, code, response.status, { asaasErrors })
  }
  if (!validResponse(payload)) {
    const responseShape = payload === null ? 'missing_json' :
      Array.isArray(payload) ? 'array' : typeof payload
    throw providerError(context, stage, stage + '_RESPONSE', response.status, { responseShape })
  }
  checkoutLog(context, stage, 'ok', { asaasHttpStatus: response.status })
  return payload
}

const digits = value => String(value || '').replace(/\D/g, '')
function validCpf(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false
  return [9, 10].every(length => {
    const sum = [...cpf.slice(0, length)].reduce((total, digit, index) => total + Number(digit) * (length + 1 - index), 0)
    return (sum * 10 % 11) % 10 === Number(cpf[length])
  })
}

function cardPayload(data, buyer, request) {
  const card = data.card || {}
  const month = digits(card.expiryMonth).padStart(2, '0')
  const year = digits(card.expiryYear)
  const number = digits(card.number)
  const ccv = digits(card.ccv)
  const postalCode = digits(card.postalCode)
  const holderName = String(card.holderName || '').trim()
  const addressNumber = String(card.addressNumber || '').trim()
  const remoteIp = request.headers.get('CF-Connecting-IP')
  if (!TEST_CARDS.has(number) || !/^(0[1-9]|1[0-2])$/.test(month) ||
      !/^20\d{2}$/.test(year) || !/^\d{3,4}$/.test(ccv) || !/^\d{8}$/.test(postalCode) ||
      !holderName || holderName.length > 100 || !addressNumber || addressNumber.length > 15 || !remoteIp) return null
  return {
    remoteIp,
    creditCard: { holderName, number, expiryMonth: month, expiryYear: year, ccv },
    creditCardHolderInfo: { name: holderName, email: buyer.email, cpfCnpj: buyer.cpfCnpj, postalCode, addressNumber, mobilePhone: buyer.mobilePhone },
  }
}

async function orderStatus(env, id, secret) {
  if (!UUID.test(id || '') || !UUID.test(secret || '')) return null
  return env.ORDERS.prepare('SELECT * FROM orders WHERE id = ? AND lookup_hash = ?')
    .bind(id, await hash(secret)).first()
}

async function orderResponse(env, order) {
  const result = { status: order.status }
  if (order.status === 'paid') {
    result.transactionId = order.payment_id
    result.cents = order.amount_cents
  }
  if (order.status === 'pending' && order.method === 'PIX' && order.payment_id) {
    try {
      const pix = await asaas(env, order, 'ASAAS_PIX_QR', 'payments/' + order.payment_id + '/pixQrCode', undefined,
        value => typeof value?.payload === 'string' && value.payload.length > 0 &&
          typeof value.encodedImage === 'string' && /^[a-zA-Z0-9+/=]+$/.test(value.encodedImage))
      result.pix = { encodedImage: pix.encodedImage, payload: pix.payload, expirationDate: pix.expirationDate }
    } catch (error) {
      // The charge already exists. Keep its state and retry only the QR lookup.
      result.diagnostic = diagnostic(order, error.code || 'ASAAS_PIX_QR')
    }
  }
  return json(result)
}

async function reconcilePix(env, order, secret) {
  if (order.status !== 'creating' || order.method !== 'PIX' || order.payment_id) {
    return orderResponse(env, order)
  }
  const stage = 'ASAAS_PAYMENT_RECONCILE'
  const query = new URLSearchParams({ externalReference: order.id, billingType: 'PIX', limit: '2' })
  try {
    const list = await asaas(env, order, stage, 'payments?' + query, undefined, value => Array.isArray(value?.data))
    const matches = list.data.filter(payment =>
      payment?.externalReference === order.id && payment.billingType === 'PIX' &&
      PAYMENT_ID.test(payment.id || '') && Math.round(Number(payment.value) * 100) === order.amount_cents)
    if (matches.length !== 1 || list.hasMore || list.data.length !== 1) {
      const code = list.data.length ? stage + '_MISMATCH' : stage + '_NOT_FOUND'
      checkoutLog(order, stage, 'error', { code })
      return json({ status: 'creating', diagnostic: diagnostic(order, code) })
    }
    const [payment] = matches
    if (payment.status !== 'PENDING') {
      const code = stage + '_STATE'
      checkoutLog(order, stage, 'error', { code })
      return json({ status: 'creating', diagnostic: diagnostic(order, code) })
    }
    await env.ORDERS.prepare(`UPDATE orders SET payment_id = ?, status = 'pending'
      WHERE id = ? AND status = 'creating' AND payment_id IS NULL`).bind(payment.id, order.id).run()
    return orderResponse(env, await orderStatus(env, order.id, secret))
  } catch (error) {
    return json({ status: 'creating', diagnostic: diagnostic(order, error.code || stage) })
  }
}

async function createOrder(request, env) {
  const data = await request.json().catch(() => null)
  const { id, secret, method, installments } = data || {}
  const context = { id: typeof id === 'string' && UUID.test(id) ? id : null,
    method: ['PIX', 'CREDIT_CARD'].includes(method) ? method : null }
  const validationFailure = message => {
    checkoutLog(context, 'CHECKOUT_VALIDATION', 'error')
    return json({ message, diagnostic: diagnostic(context, 'CHECKOUT_VALIDATION') }, 400)
  }
  const selected = options(env).find(item => item.method === method && item.installments === installments)
  if (!context.id || typeof secret !== 'string' || !UUID.test(secret) || data.accept !== true || !selected || selected.cents !== data.cents) {
    return validationFailure('Confira as condições do pagamento e tente novamente.')
  }
  const current = await orderStatus(env, id, secret)
  if (current) return orderResponse(env, current)
  const buyer = { name: String(data.name || '').trim(), email: String(data.email || '').trim(),
    cpfCnpj: digits(data.cpf), mobilePhone: digits(data.phone).replace(/^55(?=\d{10,11}$)/, '') }
  if (buyer.name.length < 3 || buyer.name.length > 120 || buyer.email.length > 160 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email) ||
      !validCpf(buyer.cpfCnpj) || !/^\d{10,11}$/.test(buyer.mobilePhone)) {
    return validationFailure('Confira nome, e-mail, CPF e WhatsApp com DDD.')
  }
  const card = method === 'CREDIT_CARD' ? cardPayload(data, buyer, request) : {}
  if (!card) return validationFailure('Confira os dados do cartão de teste.')
  checkoutLog(context, 'CHECKOUT_VALIDATION', 'ok')

  if (!/^\$aact_hmlg_[!-~]+$/.test(env.ASAAS_API_KEY)) {
    const code = 'ASAAS_AUTH_ENV'
    checkoutLog(context, 'ASAAS_AUTH', 'error', { asaasHttpStatus: null, code })
    return json({ status: 'failed', diagnostic: diagnostic(context, code) })
  }
  const attribution = Object.fromEntries(ATTRIBUTION.map(key => [key, data.attribution?.[key]])
    .filter(([, value]) => typeof value === 'string' && /^[a-zA-Z0-9_.+-]{1,100}$/.test(value)))
  const inserted = await env.ORDERS.prepare(`INSERT OR IGNORE INTO orders
    (id, lookup_hash, method, installments, amount_cents, attribution, status)
    VALUES (?, ?, ?, ?, ?, ?, 'creating')`)
    .bind(id, await hash(secret), method, installments, selected.cents, JSON.stringify(attribution)).run()
  if (!inserted.meta.changes) {
    const existing = await orderStatus(env, id, secret)
    return existing ? orderResponse(env, existing) : json({ message: 'Pedido indisponível.' }, 409)
  }

  let customer
  try {
    const list = await asaas(env, context, 'ASAAS_CUSTOMER_LOOKUP',
      'customers?' + new URLSearchParams({ cpfCnpj: buyer.cpfCnpj }), undefined, value => Array.isArray(value?.data))
    customer = list.data.find(item => typeof item?.email === 'string' &&
      item.email.toLowerCase() === buyer.email.toLowerCase() && digits(item.mobilePhone) === buyer.mobilePhone &&
      typeof item.id === 'string' && /^cus_[a-zA-Z0-9]+$/.test(item.id))
    if (!customer) customer = await asaas(env, context, 'ASAAS_CUSTOMER_CREATE', 'customers',
      { ...buyer, notificationDisabled: true }, value => typeof value?.id === 'string' && /^cus_[a-zA-Z0-9]+$/.test(value.id))
  } catch (error) {
    await env.ORDERS.prepare("UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'creating'").bind(id).run()
    return json({ status: 'failed', diagnostic: diagnostic(context, error.code || 'ASAAS_CUSTOMER_CREATE') })
  }

  let payment
  try {
    payment = await asaas(env, context, 'ASAAS_PAYMENT_CREATE', method === 'PIX' ? 'lean/payments' : 'payments', {
      customer: customer.id,
      billingType: method,
      externalReference: id,
      description: 'Protocolo alimentar - teste',
      dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      ...(installments > 1 ? { installmentCount: installments, totalValue: selected.cents / 100 } : { value: selected.cents / 100 }),
      ...card,
    }, value => typeof value?.id === 'string' && PAYMENT_ID.test(value.id))
  } catch (error) {
    const issue = diagnostic(context, error.code || 'ASAAS_PAYMENT_CREATE')
    if (error.httpStatus >= 400 && error.httpStatus < 500 && ![408, 409, 425, 429].includes(error.httpStatus)) {
      const refusalFixture = REFUSAL_CARDS.has(card.creditCard?.number)
      const refused = method === 'CREDIT_CARD' && error.httpStatus === 400 && (refusalFixture ||
        error.asaasErrors?.some(item => /(?:credit_?card|capture).*(?:denied|refus|reprov)/i.test(item.code || '')))
      const status = refused ? 'refused' : 'failed'
      await env.ORDERS.prepare("UPDATE orders SET status = ? WHERE id = ? AND status = 'creating'").bind(status, id).run()
      return json({ status, diagnostic: issue })
    }
    // An uncertain response may hide a created charge. For Pix, try one
    // read-only lookup before giving control back to the existing order.
    if (method === 'PIX') {
      const existing = await orderStatus(env, id, secret)
      if (existing) return reconcilePix(env, existing, secret)
    }
    return json({ status: 'creating', diagnostic: issue }, 202)
  }
  await env.ORDERS.prepare(`UPDATE orders SET payment_id = COALESCE(payment_id, ?),
    installment_id = COALESCE(installment_id, ?), status = CASE WHEN status = 'creating' THEN 'pending' ELSE status END
    WHERE id = ?`).bind(payment.id, payment.installment || null, id).run()
  return orderResponse(env, await orderStatus(env, id, secret))
}

async function webhook(request, env) {
  if (!await validWebhook(request, env)) return json({ message: 'Não autorizado.' }, 401)
  const body = await request.json()
  const payment = body.payment
  const next = Object.hasOwn(STATES, body.event) ? STATES[body.event] : null
  if (!next || !PAYMENT_ID.test(payment?.id || '') || typeof body.id !== 'string' || body.id.length > 140) return json({ ok: true })
  const reference = UUID.test(payment.externalReference || '') ? payment.externalReference : ''
  const order = await env.ORDERS.prepare(`SELECT * FROM orders WHERE payment_id = ? OR
    (installment_id IS NOT NULL AND installment_id = ?) OR id = ?`)
    .bind(payment.id, payment.installment || '', reference).first()
  if (!order || payment.billingType !== order.method ||
      Math.round(Number(payment.value) * 100) !== order.amount_cents / order.installments) return json({ ok: true })
  const primaryPayment = order.payment_id ? order.payment_id === payment.id :
    order.installments === 1 || Number(payment.installmentNumber) === 1
  const adverse = ['refunded', 'partially_refunded', 'refund_pending', 'chargeback'].includes(next)
  const eventKey = payment.id + ':' + body.event
  const statements = [env.ORDERS.prepare('INSERT OR IGNORE INTO payment_events (id, order_id, payment_id, kind) VALUES (?, ?, ?, ?)')
    .bind(eventKey, order.id, payment.id, body.event)]
  if (primaryPayment || adverse) {
    statements.push(env.ORDERS.prepare(`UPDATE orders SET status = ?, payment_id = COALESCE(payment_id, ?),
      installment_id = COALESCE(installment_id, ?), confirmed_at = CASE WHEN ? = 'paid' THEN COALESCE(confirmed_at, CURRENT_TIMESTAMP) ELSE confirmed_at END
      WHERE id = ? AND changes() > 0
      AND (? = 1 OR status NOT IN ('paid', 'refunded', 'partially_refunded', 'refund_pending', 'chargeback'))
      AND NOT (status = 'refused' AND ? IN ('pending', 'review', 'expired'))
      AND NOT (status = 'refunded' AND ? IN ('refund_pending', 'partially_refunded'))`)
      .bind(next, primaryPayment ? payment.id : null, payment.installment || null, next, order.id, Number(adverse), next, next))
  }
  await env.ORDERS.batch(statements)
  return json({ ok: true })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname !== BASE && !url.pathname.startsWith(BASE + '/')) return env.ASSETS.fetch(request)
    try {
      if (url.pathname === BASE + '/config' && request.method === 'GET') {
        return json({ enabled: enabled(env), options: options(env),
          analytics: env.ASAAS_ENV === 'sandbox' && env.GA4_MEASUREMENT_ID === 'G-QSN1ZZ7BNL' ? env.GA4_MEASUREMENT_ID : null })
      }
      if (!enabled(env)) return json({ message: 'Checkout sandbox em configuração.' }, 503)
      if (request.method !== 'POST') return json({ message: 'Método indisponível.' }, 405)
      if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return json({ message: 'Formato inválido.' }, 415)
      if (url.pathname === BASE + '/webhook') return await webhook(request, env)
      if (request.headers.get('Origin') !== url.origin) return json({ message: 'Origem inválida.' }, 403)
      if (url.pathname === BASE + '/orders') {
        if (env.CHECKOUT_RATE) {
          const key = request.headers.get('CF-Connecting-IP') || 'unavailable'
          if (!(await env.CHECKOUT_RATE.limit({ key })).success) return json({ message: 'Muitas tentativas. Aguarde um minuto.' }, 429)
        }
        return await createOrder(request, env)
      }
      if (url.pathname === BASE + '/status') {
        const { id, secret, includePix } = await request.json()
        const order = await orderStatus(env, id, secret)
        if (!order) return json({ message: 'Pedido não encontrado.' }, 404)
        return includePix === true ? await reconcilePix(env, order, secret) : json({ status: order.status, transactionId: order.status === 'paid' ? order.payment_id : undefined, cents: order.status === 'paid' ? order.amount_cents : undefined })
      }
      return json({ message: 'Rota indisponível.' }, 404)
    } catch (error) {
      if (error instanceof SyntaxError) return json({ message: 'JSON inválido.' }, 400)
      return json({ message: 'Serviço temporariamente indisponível. Consulte o status antes de tentar novamente.' }, 503)
    }
  },
}
