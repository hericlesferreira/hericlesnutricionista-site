const api = '/api/protocolo-glp1'
const form = document.querySelector('#order')
const statusLine = document.querySelector('#status')
const select = form.elements.option
const cardFields = document.querySelector('#card-fields')
const pix = document.querySelector('#pix')
const thanks = document.querySelector('#thanks')
const reset = document.querySelector('#reset')
const quote = document.querySelector('#quote')
const submit = form.querySelector('button')
const orderKey = 'nh_protocol_sandbox_order'
const money = cents => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const attributionKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id']
let paymentOptions = []
let order
let timeout
let available = false
let failures = 0
let analyticsId
let analyticsStarted = false
let checkoutMeasured = false
let lastPaid
const purchasesMeasured = new Set()

try {
  order = JSON.parse(sessionStorage.getItem(orderKey))
} catch {
  order = null
}

function remember(value) {
  order = value
  try {
    if (value) sessionStorage.setItem(orderKey, JSON.stringify(value))
    else sessionStorage.removeItem(orderKey)
  } catch {
    // The current tab can still follow the payment while it remains open.
  }
}

function attribution() {
  const params = new URLSearchParams(location.search)
  const current = Object.fromEntries(attributionKeys.map(key => [key, params.get(key)])
    .filter(([, value]) => value && /^[a-zA-Z0-9_.+-]{1,100}$/.test(value)))
  try {
    const previous = JSON.parse(sessionStorage.getItem('nh_attribution') || '{}')
    const merged = Object.keys(current).length ? current : previous
    sessionStorage.setItem('nh_attribution', JSON.stringify(merged))
    return merged
  } catch {
    return current
  }
}
const campaign = attribution()

async function request(path, body) {
  const response = await fetch(api + path, body ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  } : { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) {
    const error = new Error(result.message || 'Serviço indisponível.')
    error.status = response.status
    error.diagnostic = result.diagnostic
    throw error
  }
  return result
}

function refreshQuote() {
  const option = paymentOptions[Number(select.value)]
  if (!option) return
  const card = option.method === 'CREDIT_CARD'
  cardFields.hidden = !card
  cardFields.disabled = !card
  const interest = option.cents - 4700
  quote.textContent = card
    ? option.installments + '× de ' + money(option.cents / option.installments) + ' · total ' +
      money(option.cents) + ' · juros ' + money(interest)
    : 'Total no Pix ' + money(option.cents)
}

function analyticsAllowed() {
  try {
    return JSON.parse(localStorage.getItem('nh_cookie_consent'))?.analytics === true
  } catch {
    return false
  }
}

function measure(name, cents = 4700, extra = {}) {
  if (!analyticsStarted || !analyticsAllowed()) return false
  window.gtag('event', name, {
    currency: 'BRL', value: cents / 100,
    items: [{ item_id: 'PN90', price: cents / 100, quantity: 1 }],
    ...extra,
  })
  return true
}

function markPurchase(result) {
  const key = 'nh_ga4_sandbox_purchase_' + result.transactionId
  if (!result.transactionId || purchasesMeasured.has(key)) return
  try {
    if (sessionStorage.getItem(key)) return
  } catch { /* The in-memory Set still prevents duplicates in this tab. */ }
  if (measure('purchase', result.cents, { transaction_id: result.transactionId })) {
    purchasesMeasured.add(key)
    try { sessionStorage.setItem(key, '1') } catch { /* See in-memory check above. */ }
  }
}

function startAnalytics() {
  if (!analyticsId || !analyticsAllowed() || analyticsStarted) return
  analyticsStarted = true
  window.dataLayer = window.dataLayer || []
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments) }
  const tag = document.createElement('script')
  tag.async = true
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + analyticsId
  document.head.append(tag)
  window.gtag('js', new Date())
  window.gtag('config', analyticsId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: location.origin + location.pathname,
    page_referrer: '',
  })
  window.gtag('event', 'page_view')
  measure('view_item')
  if (lastPaid) markPurchase(lastPaid)
}

function diagnosticText(value) {
  if (!/^[A-Z_]{1,48}$/.test(value?.code || '')) return ''
  const id = /^[a-f0-9-]{36}$/i.test(value.orderId || '') ? ' · Pedido ' + value.orderId : ''
  return ' Diagnóstico: ' + value.code + id + '.'
}

function render(result) {
  if (result.status === 'paid') {
    lastPaid = result
    markPurchase(result)
  }
  clearTimeout(timeout)
  form.hidden = true
  thanks.hidden = result.status !== 'paid'
  pix.hidden = true
  reset.hidden = true
  const messages = {
    paid: 'Pagamento confirmado pelo Asaas.',
    pending: 'Aguardando confirmação do Asaas. Mantenha esta aba para acompanhar.',
    creating: 'Estamos aguardando o retorno do processador. Evite tentar pagar de novo.',
    review: 'Pagamento em análise. Atualizamos esta tela quando o Asaas responder.',
    expired: 'A cobrança venceu.',
    failed: 'Não conseguimos criar a cobrança. Confira os dados antes de iniciar outro teste.',
    refused: 'O cartão foi recusado.',
    refund_pending: 'Estorno em processamento.',
    refunded: 'A cobrança foi estornada.',
    partially_refunded: 'A cobrança foi estornada parcialmente.',
    chargeback: 'A cobrança está em contestação.',
  }
  const stillRelevant = ['creating', 'failed', 'refused'].includes(result.status) ||
    (result.status === 'pending' && !result.pix)
  const issue = result.diagnostic || (stillRelevant ? order?.diagnostic : undefined)
  if (order && order.diagnostic !== issue) remember({ ...order, diagnostic: issue })
  const message = result.status === 'pending' && issue
    ? 'A cobrança Pix foi criada. Estamos tentando recuperar o QR Code do mesmo pedido.'
    : messages[result.status] || 'Consultando o pagamento.'
  statusLine.textContent = message + diagnosticText(issue)
  if (result.pix && /^[a-zA-Z0-9+/=]+$/.test(result.pix.encodedImage || '')) {
    document.querySelector('#qr').src = 'data:image/png;base64,' + result.pix.encodedImage
    document.querySelector('#pix-code').value = result.pix.payload
    pix.hidden = false
  } else if (result.status === 'pending' && !result.pix && document.querySelector('#pix-code').value) {
    pix.hidden = false
  }
  if (['failed', 'refused', 'expired', 'refunded', 'paid'].includes(result.status)) reset.hidden = false
  if (['pending', 'creating', 'review'].includes(result.status)) {
    timeout = setTimeout(() => check(result.status === 'pending' && pix.hidden), result.diagnostic ? 30000 : 5000)
  }
}

async function check(includePix = false) {
  if (!order) return
  try {
    const result = await request('/status', { id: order.id, secret: order.secret, includePix })
    failures = 0
    render(result)
  } catch (error) {
    if (error.status === 404) {
      remember(null)
      form.hidden = !available
      statusLine.textContent = 'Nenhuma cobrança foi encontrada. Você pode conferir os dados e tentar novamente.'
      return
    }
    failures++
    statusLine.textContent = 'Consultando o status da cobrança. Aguarde antes de tentar outro pagamento.' + diagnosticText(error.diagnostic || order?.diagnostic)
    timeout = setTimeout(() => check(true), Math.min(30000, failures * 5000))
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled || order) return
  submit.disabled = true
  const fields = new FormData(form)
  const option = paymentOptions[Number(fields.get('option'))]
  const { name, email, cpf, phone } = Object.fromEntries(fields)
  const card = option.method === 'CREDIT_CARD' ? Object.fromEntries(
    ['holderName', 'number', 'expiryMonth', 'expiryYear', 'ccv', 'postalCode', 'addressNumber'].map(key => [key, fields.get(key)])) : undefined
  remember({ id: crypto.randomUUID(), secret: crypto.randomUUID() })
  statusLine.textContent = 'Enviando ao Asaas Sandbox…'
  measure('add_payment_info', option.cents, { payment_type: option.method === 'PIX' ? 'Pix' : 'Cartão' })
  try {
    const result = await request('/orders', { ...order, name, email, cpf, phone, card,
      method: option.method, installments: option.installments, cents: option.cents,
      attribution: campaign, accept: fields.get('accept') === 'on' })
    render(result)
  } catch (error) {
    if (error.status === 400) {
      remember(null)
      statusLine.textContent = error.message + diagnosticText(error.diagnostic)
    } else {
      form.hidden = true
      await check(true)
    }
  } finally {
    for (const input of cardFields.querySelectorAll('input')) input.value = ''
    submit.disabled = false
  }
})

form.addEventListener('focusin', () => {
  if (!checkoutMeasured) checkoutMeasured = measure('begin_checkout')
})
document.addEventListener('nh-consent-updated', startAnalytics)
select.addEventListener('change', refreshQuote)
reset.addEventListener('click', () => {
  remember(null)
  clearTimeout(timeout)
  form.reset()
  document.querySelector('#pix-code').value = ''
  reset.hidden = pix.hidden = thanks.hidden = true
  form.hidden = !available
  statusLine.textContent = 'Use apenas dados fictícios e cartões de teste do Asaas.'
  refreshQuote()
})
document.querySelector('#copy').addEventListener('click', async () => {
  const input = document.querySelector('#pix-code')
  try {
    await navigator.clipboard.writeText(input.value)
    statusLine.textContent = 'Código Pix copiado.'
  } catch {
    input.select()
    statusLine.textContent = 'Código selecionado. Copie manualmente.'
  }
})

try {
  const config = await request('/config')
  analyticsId = config.analytics
  startAnalytics()
  available = config.enabled
  paymentOptions = config.options
  paymentOptions.forEach((option, index) => {
    const label = option.method === 'PIX' ? 'Pix · ' + money(option.cents) :
      'Cartão · ' + option.installments + '× de ' + money(option.cents / option.installments)
    select.add(new Option(label, index))
  })
  refreshQuote()
  form.hidden = !available || Boolean(order)
  statusLine.textContent = available ? 'Use apenas dados fictícios e cartões de teste do Asaas.' :
    'A prévia está no ar. As cobranças de teste ficam disponíveis após configurar o Asaas Sandbox.'
  if (available && order) await check(true)
} catch {
  statusLine.textContent = 'A configuração do checkout está temporariamente indisponível.'
}
