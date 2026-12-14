const campaignParameters = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
const pageParameters = new URLSearchParams(window.location.search)
const campaign = new URLSearchParams()

for (const key of campaignParameters) {
  const value = pageParameters.get(key)
  if (!value || !/^[\p{L}\p{M}\p{N} ._~+-]{1,120}$/u.test(value) || /^\s+$/.test(value)) continue

  const digitsOnly = value.replace(/[ .+-]/g, '')
  const looksLikePersonalIdentifier = /^\d{10,14}$/.test(digitsOnly) ||
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) ||
    /(?:^|[ ._+-])(?:cpf|cnpj|email|telefone|paciente|diagnostico|prontuario)(?:$|[ ._+-])/i.test(value.normalize('NFD').replace(/\p{M}/gu, ''))

  if (!looksLikePersonalIdentifier) campaign.set(key, value)
}

if (campaign.size) {
  for (const button of document.querySelectorAll('[data-checkout]')) {
    const checkout = new URL(button.href)
    for (const [key, value] of campaign) checkout.searchParams.set(key, value)
    button.href = checkout.href
  }
}
