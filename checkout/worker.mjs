const PRICE = 4700
const BASE = '/api/protocolo-glp1'
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const PAYMENT_ID = /^pay_[a-zA-Z0-9]+$/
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
const ALERT = new Set(['paid', 'refunded', 'partially_refunded', 'chargeback', 'refused'])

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

async function asaas(env, path, body) {
  const response = await fetch(new URL(path, 'https://api-sandbox.asaas.com/v3/'), {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', access_token: env.ASAAS_API_KEY, 'User-Agent': 'HericlesNutriCheckout/1.0' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(65000),
    redirect: 'error',
  })
  if (!response.ok) {
    const payload = response.status === 400 ? await response.json().catch(() => ({})) : {}
    const error = new Error('Erro do processador')
    error.codes = payload.errors?.map(item => item.code) || []
    error.status = response.status
    throw error
  }
  return response.json()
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
  const { card = {} } = data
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
    const pix = await asaas(env, 'payments/' + order.payment_id + '/pixQrCode')
    result.pix = { encodedImage: pix.encodedImage, payload: pix.payload, expirationDate: pix.expirationDate }
  }
  return json(result)
}

async function alert(env, orderId, paymentId, kind, key = kind) {
  if (!env.ALERT_API_KEY || !env.ALERT_FROM || !env.ALERT_TO) return
  const id = orderId + ':' + key
  const entry = await env.ORDERS.prepare(`UPDATE alerts SET lease_until = datetime('now', '+2 minutes')
    WHERE id = ? AND sent_at IS NULL AND (lease_until IS NULL OR lease_until <= datetime('now')) RETURNING id`).bind(id).first()
  if (!entry) {
    const known = await env.ORDERS.prepare('SELECT sent_at FROM alerts WHERE id = ?').bind(id).first()
    if (known && !known.sent_at) throw new Error('Notificação em processamento')
    return
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.ALERT_API_KEY, 'Idempotency-Key': id, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.ALERT_FROM, to: [env.ALERT_TO], subject: 'Checkout · ' + kind,
        text: 'Ambiente sandbox. Pedido: ' + orderId + '. Cobrança: ' + (paymentId || 'sem ID Asaas') + '. Status: ' + kind }),
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw new Error('Notificação pendente')
    await env.ORDERS.prepare('UPDATE alerts SET sent_at = CURRENT_TIMESTAMP WHERE id = ?').bind(id).run()
  } catch (error) {
    await env.ORDERS.prepare('UPDATE alerts SET lease_until = NULL WHERE id = ?').bind(id).run()
    throw error
  }
}

async function createOrder(request, env) {
  const data = await request.json()
  const { id, secret, method, installments } = data
  const selected = options(env).find(item => item.method === method && item.installments === installments)
  if (!UUID.test(id || '') || !UUID.test(secret || '') || data.accept !== true || !selected || selected.cents !== data.cents) {
    return json({ message: 'Confira as condições do pagamento e tente novamente.' }, 400)
  }
  const current = await orderStatus(env, id, secret)
  if (current) return orderResponse(env, current)
  const buyer = { name: String(data.name || '').trim(), email: String(data.email || '').trim(),
    cpfCnpj: digits(data.cpf), mobilePhone: digits(data.phone).replace(/^55(?=\d{11}$)/, '') }
  if (buyer.name.length < 3 || buyer.name.length > 120 || buyer.email.length > 160 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email) ||
      !validCpf(buyer.cpfCnpj) || !/^\d{10,11}$/.test(buyer.mobilePhone)) {
    return json({ message: 'Confira nome, e-mail, CPF e WhatsApp com DDD.' }, 400)
  }
  const card = method === 'CREDIT_CARD' ? cardPayload(data, buyer, request) : {}
  if (!card) return json({ message: 'Confira os dados do cartão de teste.' }, 400)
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
    const list = await asaas(env, 'customers?cpfCnpj=' + buyer.cpfCnpj)
    customer = list.data?.find(item => item.email?.toLowerCase() === buyer.email.toLowerCase() &&
      digits(item.mobilePhone) === buyer.mobilePhone)
    if (!customer) customer = await asaas(env, 'customers', { ...buyer, notificationDisabled: true })
  } catch {
    await env.ORDERS.prepare("UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'creating'").bind(id).run()
    return json({ status: 'failed' })
  }

  let payment
  try {
    payment = await asaas(env, 'payments', {
      customer: customer.id,
      billingType: method,
      externalReference: id,
      description: 'Protocolo alimentar - teste',
      dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      ...(installments > 1 ? { installmentCount: installments, totalValue: selected.cents / 100 } : { value: selected.cents / 100 }),
      ...card,
    })
  } catch (error) {
    if (error.status === 400) {
      // Only the published refusal fixtures are classified here when the API
      // rejects the request synchronously without issuing a payment ID.
      const refusalFixture = REFUSAL_CARDS.has(card.creditCard?.number)
      const refused = method === 'CREDIT_CARD' && (refusalFixture ||
        error.codes.some(code => /(?:credit_?card|capture).*(?:denied|refus|reprov)/i.test(code)))
      const status = refused ? 'refused' : 'failed'
      await env.ORDERS.batch([
        env.ORDERS.prepare("UPDATE orders SET status = ? WHERE id = ? AND status = 'creating'").bind(status, id),
        env.ORDERS.prepare("INSERT OR IGNORE INTO alerts (id, order_id, kind) SELECT ?, ?, 'refused' WHERE ? = 1")
          .bind(id + ':refused', id, Number(refused)),
      ])
      if (refused) await alert(env, id, null, status).catch(() => {})
      return json({ status })
    }
    // The processor may have accepted the charge before a timeout. Keep this order
    // locked and allow the webhook to reconcile it instead of sending another charge.
    return json({ status: 'creating' }, 202)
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
  const alertKey = next === 'paid' || next === 'refused' ? next : payment.id + ':' + next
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
  if (ALERT.has(next) && (primaryPayment || adverse) && (next !== 'paid' || !FINAL.has(order.status) || order.status === 'paid')) {
    statements.push(env.ORDERS.prepare(`INSERT OR IGNORE INTO alerts (id, order_id, kind)
      SELECT ?, id, ? FROM orders WHERE id = ? AND status = ?`).bind(order.id + ':' + alertKey, next, order.id, next))
  }
  await env.ORDERS.batch(statements)
  if (ALERT.has(next)) await alert(env, order.id, payment.id, next, alertKey)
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
        return includePix ? await orderResponse(env, order) : json({ status: order.status, transactionId: order.status === 'paid' ? order.payment_id : undefined, cents: order.status === 'paid' ? order.amount_cents : undefined })
      }
      return json({ message: 'Rota indisponível.' }, 404)
    } catch (error) {
      if (error instanceof SyntaxError) return json({ message: 'JSON inválido.' }, 400)
      return json({ message: 'Serviço temporariamente indisponível. Consulte o status antes de tentar novamente.' }, 503)
    }
  },
}
