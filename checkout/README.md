# Além da Caneta · homologação

Página no build estático em `/protocolo-glp1/`. O Worker resolve `/api/protocolo-glp1/*` e usa `ASSETS` para o restante do site. A prévia usa um Worker separado, `hericlesnutricionista-site-sandbox`, e o banco D1 `alem-da-caneta-sandbox` (binding `ORDERS`). O script `schema.sql` cria as tabelas. O backend fica desabilitado por padrão e só aceita o ambiente Asaas sandbox. A página de teste tem `noindex`.

## Cloudflare · somente no Worker sandbox

| Nome | Tipo | Valor |
| --- | --- | --- |
| `ASAAS_ENV` | Texto | `sandbox` |
| `ASAAS_API_KEY` | Secret | Chave do Asaas Sandbox com acesso ao cadastro de clientes e às cobranças |
| `ASAAS_WEBHOOK_TOKEN` | Secret | Mesmo token que você cadastrar no webhook do Asaas Sandbox |
| `CARD_TOTALS_CENTS` | Texto | Três totais separados por vírgula, em centavos, para 1×, 2× e 3×. Defina os valores a partir das taxas verificadas na conta. O total deve dividir igualmente pelo número de parcelas e as opções parceladas devem incluir os juros aprovados. Sem essa configuração, o checkout oferece somente o Pix de R$ 47. |
| `GA4_MEASUREMENT_ID` | Texto opcional | `G-QSN1ZZ7BNL`. Ative somente durante teste com dados fictícios. Os eventos vão para a propriedade existente quando a pessoa autoriza Analytics. |
| `META_PIXEL_ID` | Reservado | Dataset existente `1460707263790898`. Aguarde a revisão de elegibilidade da rota e dos eventos no Gerenciador de Eventos. |
| `META_CAPI_TOKEN` | Secret reservado | Aguarde a revisão de elegibilidade. O Worker não envia eventos à Meta. |

O GTM do site já contém a tag da propriedade GA4 existente. O checkout fica fora do GTM para que Pixel, captura de cliques e tags de terceiros não herdem a URL nem tenham contato com o formulário. Com Analytics autorizado no sandbox, a página de teste dispara `page_view`, `view_item`, `begin_checkout`, `add_payment_info` e `purchase`; somente este último contém o ID de uma cobrança que o webhook marcou como paga. Os eventos não incluem campos do formulário ou do questionário. Confirme a coleta das outras páginas no GA4 em tempo real com consentimento ativo.

## Webhook Asaas

- Nome **Protocolo GLP1 - Sandbox**
- URL `https://hericlesnutricionista-site-sandbox.nutri-hericles.workers.dev/api/protocolo-glp1/webhook`
- API v3, envio Sequencial, token igual a `ASAAS_WEBHOOK_TOKEN`.
- Confirmação e recebimento — `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`.
- Vencimento — `PAYMENT_OVERDUE`.
- Estorno — `PAYMENT_REFUND_IN_PROGRESS`, `PAYMENT_PARTIALLY_REFUNDED`, `PAYMENT_REFUNDED`.
- Chargeback — `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_CHARGEBACK_DISPUTE`, `PAYMENT_AWAITING_CHARGEBACK_REVERSAL`.
- Recusa e análise — `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED`, `PAYMENT_AWAITING_RISK_ANALYSIS`, `PAYMENT_APPROVED_BY_RISK_ANALYSIS`, `PAYMENT_REPROVED_BY_RISK_ANALYSIS`.

## Roteiro

1. Abra a prévia com UTMs de teste. Confira as opções, os totais e as parcelas. Use dados fictícios. No Pix, confira QR e copia e cola; confirme o pagamento pelo painel sandbox e compare a atualização da tela com o registro no D1.
2. Faça uma compra com um [cartão de aprovação do Asaas Sandbox](https://docs.asaas.com/docs/testando-pagamento-com-cart%C3%A3o-de-cr%C3%A9dito), incluindo 3×. Valide o valor de cada parcela e verifique se há um único pedido confirmado. Repita com um cartão de recusa e confirme a mensagem e o diagnóstico.
3. Reenvie a mesma notificação de confirmação e depois o recebimento da mesma cobrança. Confirme que a confirmação não se duplica. Simule também estorno e chargeback. Sem confirmação válida, a tela não libera o questionário.
4. Na tela de confirmação, abra o Google Forms. Combine previamente um envio fictício com Hericles para validar o fluxo manual de revisão de sinal de alerta, entrega no Dietitian e mensagem de acesso por WhatsApp. O código do checkout não processa respostas clínicas.
5. Confira os eventos no GA4 em tempo real após aceitar Analytics. Repita com consentimento recusado para verificar ausência de envio na página de teste. Para Meta, valide primeiro os eventos disponíveis e as restrições do dataset. A prévia não envia PageView ou conversões da oferta para a Meta.
6. Antes da abertura comercial, revisar termos, privacidade e o fluxo profissional de atendimento, confirmar taxas e antecipação da conta PF e homologar o fluxo de cartão com dados reais sob os requisitos do Asaas e de PCI. A passagem ao ambiente real requer implementação da configuração de produção com banco, credenciais, token e webhook próprios, seguida de compra controlada. Nenhuma chave de produção deve ser colocada no sandbox.


## Diagnóstico de um único Pix

1. Abra a página do sandbox em uma aba anônima, selecione Pix e envie uma vez com dados fictícios válidos. Se houver falha, copie somente o código e o ID interno do pedido exibidos na tela.
2. Abra **Workers & Pages → hericlesnutricionista-site-sandbox → Observability → Logs** e selecione o período da tentativa. Filtre por `event = checkout_pix_sandbox` e pelo `orderId` copiado. Abra o registro com `outcome = error` para ver `stage`, `asaasHttpStatus` e `asaasErrors`.
3. `CHECKOUT_VALIDATION` indica recusa local. `ASAAS_AUTH_ENV` indica que o formato da chave não corresponde ao prefixo do sandbox. `ASAAS_AUTH_REJECTED` aponta para autenticação ou permissão devolvida pelo Asaas. `ASAAS_CUSTOMER_LOOKUP` e `ASAAS_CUSTOMER_CREATE` distinguem consulta e cadastro. `ASAAS_PAYMENT_CREATE` indica criação da cobrança. `ASAAS_PIX_QR` indica falha ao buscar o QR Code da cobrança existente. Sufixos `_UNAVAILABLE` e `_RESPONSE` indicam transporte/timeout e resposta inesperada, respectivamente.
4. Se o QR não aparecer, mantenha a mesma aba e consulte o mesmo pedido. A recuperação do QR não recria a cobrança. O log registra apenas descrições do Asaas que correspondem a mensagens estáticas permitidas. Descrições livres são omitidas porque podem repetir dados do pagador.
