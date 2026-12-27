import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sharedHeader, sharedFooter, trackingHead, trackingBody } from './shared-layout.mjs'

const base = 'https://www.nutrihericles.com.br'
const author = base + '/#professional'
const img = base + '/img/hericles-ferreira-retrato-perfil.webp'
const image = '/img/hericles-ferreira-sofa-profissional.webp'
const contact = 'https://api.whatsapp.com/send?phone=5547988602379&text=' + encodeURIComponent('Olá, Hericles! Li um artigo do seu site e gostaria de saber mais sobre acompanhamento nutricional.')
const bloggerPosts = JSON.parse(await readFile(new URL('../data/blogger-posts.json', import.meta.url), 'utf8'))

const sanitizeBloggerHtml = (html = '') => String(html)
  .replace(/<script[\s\S]*?<\/script>/gi, '')
  .replace(/<style[\s\S]*?<\/style>/gi, '')
  .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
  .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
  .replace(/javascript:/gi, '')
  // O título da página já é o H1; títulos importados são subordinados.
  .replace(/<(\/?)(h1)\b/gi, '<$1h2')
  .replace(/<(?:p|div|h[1-6]|span)[^>]*>\s*(?:<[^>]+>)*\s*ARTIGO\s+E\s+ORIENTA(?:Ç|C)(?:ÕES|OES)\s+PR(?:Á|A)TICAS\s*(?:<\/[^>]+>)*\s*<\/(?:p|div|h[1-6]|span)>/gi, '')
  .replace(/<a[^>]*>\s*(?:<[^>]+>)*\s*QUERO\s+ACOMPANHAMENTO\s+NUTRICIONAL\s*(?:<\/[^>]+>)*\s*<\/a>/gi, '')
const bloggerImageAlts = {
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEivOlzjDwBVhXXKohdmDP8XQPhEwnesgRqB4ZmLZGeCiIaCjkZer_QWw17zXUuknWSyh7Woota5zTgCc79dUWjmqFYfVHllYAxKef1NCKuNHORVpOJzh2BTOsq11d929vdPZPiu3VMjsEZs8mGHbfSYFof3doR8cZl75VAwOAeEXPl6u-hCJLD58cgPKRXw/w645-h362/image.png": "",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhrF_oeojZRQRRTq8ZZgmiRoAsaPRwV2slvmQsZC_SeixLNtRRZuQUrlwBzEDt6sh9DlAH0TG28TgIBfhkXH8j2SFYTOBPQr2OT1kGKNa7ehV0OBBbX4tTORrjmZ-HoHuKblcChlYzN9IPISkicWdVYzFZQ4waYQ87MhyZUUCNTSZFlmXNGmLsKFeKT9zAa/w640-h427/image.png": "Feijão",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhwJYCk-y2mFBVy0_EtojT-q-RNWXdDvhhwOx3rVfVXE7PYIhPRC8ywcqXhEjvafkIs1rMB8LMgF6vM1K38kHuyclASIaxiV3WMN5tKkHstjGRnrh8Suy0kdea-xu20r1ncPGzrBWGSMb6lW18nDWLUL9iCf4b-K36Oz4EBjR3oVI_2HnQlYsOWOHWvNDCR/w640-h426/image.png": "Ovos",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgnkRAL2qDXnqsQvt7Tt5qiLO2ZAlEKxQqTuh_OMBkeLL-e_JbJSNsTj47QEWKVNlZrmMBCmZwOlTegUXUT4k1nyZWbMUhtqJ4xQ0bFf9-t99hwGCXQ49bXSDhTOi0zA3nOgaZSBqYp6C0AJxcauywjbAt0yENeGbq_Vn7t0saVD8L-6jzJaSiFaUQgnHlL/w640-h426/image.png": "Iogurte natural",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjeuROHop7iXDj7LK9jxOMzr17kG8JIJ3Gw0LdSeyGjy9RNRGHvgR5K_Qqy-ZnT-0_-Pdkwf4Vv2SgrE-iwLS7KbjPjZpr_nJQLPDsDUpnthibwTWSGyLHAESgidgTzsWt92zzqKKscrHVAumfn4s5pM9Gm6GMX8-sYCsJOcJNvfSBhKL8cYuW6XbRkxpS4/w640-h426/image.png": "Aveia",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhDMbDn1OEWImQ1kkmhB7r1vFtr3rQQkfuJ7Qb3gCYAUIGAODt8pi5TbCEmsEEjoahkSMljTajH7nUBvSevwQjFMTOtiWzGuRaz5YQs3dJmvsQB8zi897ShpUiq6LvT2mNowJ0CLk7OF9rl_S8P_0YlxgbAkeS3pdbS9PuW3Tkf7V3PL7HhAU9ZsrekVNA1/s1600/image.png": "Frutas inteiras",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgBnE4WRm8tZB9np9n8fxLA6yRQ6NDw8fr7woWrFIiEa3cyjSkQbARaS_jpSyxjEZnWQ7IsDcLAxL_0VRErMPsZX_dYze54U3BPDl-rvpI6FrnUplVwgLOAx1PH5mZ3MB0pva510iLixsiwxb4Bldjfb41DJCTNBur-aNrybD78Mif6KxUm5znH7DfePGaa/w640-h426/image.png": "Verduras e legumes",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgx2Cje3txbTyOZNw1r1VzxLHbeP7_EsONQQaoTekOieKquPzWE8sQyRVdrqwuEXOYv_mogVhZ2IwhZGqjzOriXUeZFBD7JEjfGL2gA5bKIj2ZSxyMRZ1kuoL9c4RN8Qop_dPNZmHQNE3uR5hsUFNr3uyzQuQpsMM-zj8HixGQjJajbePp2dUaJKSn8zI3E/s1600/image.png": "Batata",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhfoOYzijge-7bYS_T_QUyXttSyGcn4fcSwTCa8_yHLfBcjjFEbAKGzqxrYyr9Rw3xod4Yxpn0kBCSpJ1kqma-jrkbOYeLSI4C9UZ__B9Yr9mgtob_eU6Ouv8WaeQChgrfrD_pH3yMepvgfWZlSCW6KDrmQnTWk5q3BzkdO0-BKtHn0c_wtlUOhBp1uUtoZ/s1600/image.png": "Frango",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgs1388rup3HlaBYiRD9uuF62yD44FBAHHnM7x-UIheL1RFWNWZ0MFIy8hTMtT5WXhMuzb6iUxzbsS59RcZMRmz3ck13EKSTVqfBbbPaujvUAUPNkYnGOEpHyjwox4ZUxZXTifocUtqCkqsf1iNSAVbmNEYDP-vAEs_i9Mp6SK722KBDvQDWEmFoB63rET-/s1600/image.png": "Sardinha",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgCNhO6-ALj24_3e6w27FU6Yv3-hjvlkcYNoe8GPsNSGKP7ktuDSSmUJooJLPM3cUGACVWV1_wAgNnWvInLAj1fUZhPBfFJ4I09BIJ1Fp0DNYOpHpIb8IZZ4C-5Ul014ozMFK0VWCGjcKhKZmuyn0XPrCW14EfnKzK6icUrb_I-uziCqnDkumWM_RKJh5iB/w640-h426/image.png": "Pipoca",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjAdAheDZDp19eDt7FVJWVFMljt7bTA2lqQH4hIF9I6OZh0B7sk4UY_H082X7S-yi_gYb0x3F2i1-Tnwq6PIeYiHbyolaqVaWZVQ8eM23QHuSG-OqaBwd-LCs13UwBtUvD97vjm23yEUza1_CvLNlwVaQv1LJ8SztE8ZAz75banP8Zqz12uCj-_zcfvVxel/s1600/image.png": "",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEiSB9kL-TEqJsXDC18ifSEHWSDAXlZDFQPfY-Rf_RnwhpiLkpPrdwt5duAD9EZnT1IoHOhKogzpjxT_4a18m8INrTso0vDqYMakyu0EPa6fqwd1uF7ywA24dJ80Yl1jVj5Xrhdbe7QegW0irUHfZPPxMaeuRwuekNn6WtFT59dDfwQxbW_mgvJTvKGeZz51/w500-h333/image.png": "",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEit9XaaRM3uSSkHILpm47hsx6ps-6ZdlF4yFA6RIk3VAX_sZEkCfzpWMPnC-nq9gxOwJIEOi4LZ3LaBUBMmxBjpNtf3XgJflv7zAKe0RgcaVzEztAIiDIEjafVE1_OMeNgYdB6qbYdlxwjMSwxlW_XwQPoSrkJeyxOLJoApn5GjjfHSf6eb90irQkx9Pxs8/s1600/image.png": "Ilustração sobre a ação da tirzepatida nos sinais de GIP e GLP-1",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhNfmalW5tg8Q4RFEqykJhxZJvuGeYpdvRkhOmRuAOlqObOFzLFvOx1fLoezsQhkJ2F8Rc67EOxQPOpEZZ8s0uE8j9pAl6g9UtGgv8tOKWyVwHIDBPhmsffzfryTi9gtSUVx3DR-zy5eQHPpCGMgXC89ExR1LyHQU9Rzgkio8FAkZuZSshCl31q6OKbUz4Q/w556-h291/0b338a1f-6d4e-4abf-b904-d40b94022c3f.png": "",
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEigM3AkhVlM3oomGVEKt3TZMcIIXkXohjvUDtD5uGkTRDvyc31oa0GpNnTQD-p9tJa_XJmCGHfbq5an1dqEQf8LuVbYy8Byk_TOfL8mWqcf2n-dccH8XbsZTk6UzDlJKORlv-v_tldHFqBmWfKY7OaFE4hwZBql0mgeAirgX83A-nyxaEUQvj4E7Uuun0Kz/s320/caneta-azul.jpg": ""
}

// Preserve supplied alternative text; use source-keyed editorial labels, never image order.
function withBloggerImageAlts(html) {
  return html.replace(/<img\b[^>]*>/gi, tag => {
    const src = tag.match(/\ssrc\s*=\s*["']([^"']*)["']/i)?.[1]
    const alt = tag.match(/\salt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
    if (alt && (alt[1] ?? alt[2]).trim()) return tag
    const label = bloggerImageAlts[src]
    if (label === undefined && alt) return tag
    const replacement = ' alt="' + esc(label ?? '') + '"'
    return alt ? tag.replace(alt[0], replacement) : tag.replace(/<img\b/i, '<img' + replacement)
  })
}

export const articles = [
  {
    slug: 'como-emagrecer-sem-passar-fome',
    nav: 'Emagrecer sem fome',
    title: 'Como emagrecer sem passar fome e sem cortar tudo o que gosta?',
    description: 'É possível emagrecer sem passar fome? Entenda saciedade, volume das refeições e flexibilidade alimentar com orientações do nutricionista Hericles Ferreira.',
    lead: 'Não existe emagrecimento mágico: o balanço energético importa. Mas a maneira de organizar as refeições pode tornar o processo mais satisfatório e sustentável, sem transformar arroz, pão ou encontros com amigos em inimigos.',
    summary: 'Para emagrecer, costuma ser necessário consumir menos energia do que se gasta ao longo do tempo. O segredo de um planejamento viável é adequar porções, combinar alimentos que dão saciedade e manter flexibilidade, em vez de passar o dia inteiro lutando contra a fome.',
    sections: [
      ['Por que algumas dietas deixam você com tanta fome?', [
        'Quando o plano é excessivamente restritivo, a fome pode aumentar e a rotina fica mais difícil de sustentar. O objetivo não é simplesmente comer o mínimo possível: é construir um padrão alimentar que forneça energia e nutrientes adequados e permita um déficit energético compatível com a sua situação.',
        'Dormir pouco, passar muitas horas sem opções práticas de refeição e depender de regras inflexíveis também pode tornar a adesão mais difícil. O que funciona no papel precisa funcionar no trabalho, em casa e no fim de semana.'
      ]],
      ['Volume de comida não é a mesma coisa que quantidade de calorias', [
        'Um prato com vegetais, feijão, uma fonte de proteína e uma porção de arroz pode oferecer bastante volume e saciedade sem precisar excluir os alimentos de que você gosta. Frutas, legumes e outros alimentos ricos em água ou fibras ajudam a compor refeições com menor densidade energética.',
        'Isso não significa que vegetais sejam obrigatórios em toda refeição ou que alimentos mais calóricos estejam proibidos. A ideia é equilibrar quantidades e frequência ao longo do dia.'
      ]],
      ['Proteínas e fibras ajudam, mas não existe alimento milagroso', [
        'Ovos, leite e derivados, feijão, carnes, peixes e outras fontes proteicas podem fazer parte de uma estratégia para controlar a fome e preservar a qualidade da dieta. Frutas, leguminosas, vegetais e cereais integrais contribuem com fibras.',
        'As necessidades de proteínas, calorias e fibras variam. Em pessoas com doenças renais, alterações gastrointestinais ou outras condições clínicas, as recomendações devem ser individualizadas.'
      ]],
      ['Posso continuar comendo pão, arroz e um doce?', [
        'Sim, esses alimentos podem fazer parte de um planejamento para emagrecimento. Não é preciso excluir automaticamente um grupo alimentar para perder gordura. O que conta é a alimentação ao longo do tempo, incluindo porções, frequência e adequação às necessidades.',
        'No consultório, gosto de trabalhar com substituições e combinações que façam sentido para cada pessoa. Se você gosta de arroz e batata, por exemplo, é possível planejar uma refeição com as duas opções, ajustando as quantidades.'
      ]],
      ['O que fazer quando a fome aparece à noite?', [
        'Antes de culpar a falta de força de vontade, vale observar se você comeu muito pouco durante o dia, se as refeições foram pouco satisfatórias ou se existe um padrão de beliscar associado a sono, estresse e rotina.',
        'Uma boa avaliação nutricional procura a causa do problema antes de simplesmente acrescentar mais uma proibição. Fome persistente, episódios frequentes de perda de controle alimentar ou sofrimento com a alimentação merecem avaliação individualizada.'
      ]]
    ],
    faqs: [
      ['Para emagrecer preciso comer de três em três horas?', 'Não existe uma frequência universal. O melhor número e horário de refeições depende da sua rotina, fome, preferências e necessidades.'],
      ['Posso comer carboidrato à noite?', 'Sim. Não é o horário isoladamente que determina o ganho ou perda de gordura, e sim o contexto da alimentação e do gasto energético ao longo do tempo.'],
      ['Uma refeição fora do plano estraga tudo?', 'Não. Um episódio isolado não define o resultado. O mais útil é retomar a rotina e entender o que pode ser ajustado sem compensações extremas.']
    ],
    refs: [
      ['NIDDK: alimentação e atividade física para perder ou manter o peso','https://www.niddk.nih.gov/health-information/weight-management/adult-overweight-obesity/eating-physical-activity'],
      ['NIDDK: mitos sobre nutrição e atividade física','https://www.niddk.nih.gov/health-information/weight-management/myths-nutrition-physical-activity']
    ],
    relatedService: '/nutricionista-emagrecimento-joinville/',
    relatedLabel: 'Conhecer o acompanhamento para emagrecimento'
  },
  {
    slug: 'como-perder-gordura-sem-perder-massa-muscular',
    nav: 'Preservar massa muscular',
    title: 'Como perder gordura sem perder massa muscular no emagrecimento?',
    description: 'Saiba por que parte da massa magra pode diminuir durante o emagrecimento e como alimentação, proteína e treino de força ajudam a preservar músculos.',
    lead: 'Perder peso e perder gordura não são sinônimos. Durante o emagrecimento, a atenção à proteína, ao treinamento de força e à evolução corporal ajuda a reduzir a perda de massa muscular.',
    summary: 'Para priorizar a perda de gordura e reduzir a perda muscular, vale combinar um plano alimentar individualizado com ingestão adequada de proteína e treino de força. Não há garantia de preservar 100% da massa magra, e a balança não mostra sozinha o que mudou no corpo.',
    sections: [
      ['Por que a balança não conta toda a história?', [
        'O peso corporal inclui gordura, músculos, água, ossos e outros tecidos. Quando o número da balança diminui, não significa que toda a diferença corresponde a gordura. Parte das mudanças também pode refletir água e massa livre de gordura.',
        'Por isso, além do peso, podemos acompanhar medidas, força, desempenho, rotina e avaliações de composição corporal, interpretando cada método dentro de suas limitações.'
      ]],
      ['É possível emagrecer sem perder absolutamente nenhum músculo?', [
        'O objetivo é minimizar perdas de massa muscular, não prometer que elas nunca acontecerão. A proporção de gordura e massa livre de gordura perdida depende de fatores como idade, composição corporal inicial, intensidade da restrição energética, prática de exercícios e ingestão proteica.',
        'Planos muito agressivos podem dificultar o consumo de nutrientes e prejudicar a recuperação, especialmente quando o paciente também treina.'
      ]],
      ['Quanto de proteína preciso?', [
        'A proteína é importante para a manutenção de tecidos e para a adaptação aos exercícios. A quantidade adequada varia conforme peso, treino, idade, condição clínica, ingestão energética e objetivo.',
        'Em vez de copiar uma meta de proteína de outra pessoa, prefiro ajustar a prescrição ao histórico e à rotina do paciente. A escolha das fontes também pode ser prática: ovos, carnes, laticínios, feijão, soja e outras opções alimentares.'
      ]],
      ['Musculação e treino de força fazem diferença', [
        'Uma revisão sistemática e metanálise publicada em 2025 encontrou benefícios do treinamento resistido para a composição corporal e a força durante programas de perda de peso em adultos com sobrepeso ou obesidade.',
        'A frequência, intensidade e progressão devem respeitar a capacidade individual. Para quem está começando ou possui limitações, o treinamento precisa ser orientado por profissional habilitado.'
      ]],
      ['E quando a pessoa utiliza Mounjaro ou Ozempic?', [
        'Medicamentos que reduzem o apetite podem tornar mais difícil atingir uma ingestão adequada de proteína e energia. O cuidado nutricional inclui verificar o que a pessoa está conseguindo comer, a tolerância digestiva e a evolução da composição corporal.',
        'O medicamento não substitui o plano alimentar ou o exercício, e qualquer prescrição ou ajuste medicamentoso depende do médico responsável.'
      ]]
    ],
    faqs: [
      ['Preciso tomar whey para preservar músculos?', 'Não necessariamente. Suplementos são ferramentas opcionais quando ajudam a atingir necessidades individuais; a alimentação pode ser suficiente.'],
      ['Cardio faz perder músculo?', 'Exercícios aeróbicos não provocam obrigatoriamente perda muscular. O contexto de alimentação, recuperação e treinamento de força importa.'],
      ['É possível ganhar músculo enquanto perde gordura?', 'Em algumas situações, especialmente em pessoas que começam ou retomam o treino, as duas mudanças podem acontecer ao mesmo tempo. A resposta é individual.']
    ],
    refs: [
      ['Revisão sistemática sobre treinamento resistido durante perda de peso, 2025','https://pubmed.ncbi.nlm.nih.gov/40909191/'],
      ['Diretriz VA/DOD para manejo do sobrepeso e obesidade, 2025','https://www.healthquality.va.gov/HEALTHQUALITY/guidelines/CD/obesity/OBE-CPG_2025-Guideline_final_20251105.pdf'],
      ['NIDDK: escolhas alimentares e atividade física para controle do peso','https://www.niddk.nih.gov/health-information/weight-management/adult-overweight-obesity/eating-physical-activity']
    ],
    relatedService: '/nutricionista-esportivo-joinville/',
    relatedLabel: 'Conhecer o atendimento para composição corporal'
  },
  {
    slug: 'porque-parei-de-emagrecer-mesmo-fazendo-dieta',
    nav: 'Estagnação do peso',
    title: 'Por que parei de emagrecer mesmo fazendo dieta?',
    description: 'O peso parou de baixar? Entenda adaptações do metabolismo, retenção de líquidos, adesão ao plano alimentar e quando revisar a estratégia.',
    lead: 'A estagnação do peso não significa automaticamente que seu metabolismo está “quebrado”. À medida que o corpo muda, o gasto energético e a rotina também podem mudar. E nem toda semana sem queda na balança representa um platô verdadeiro.',
    summary: 'O peso pode oscilar por água, conteúdo intestinal e outros fatores. Com a perda de peso, o gasto energético tende a diminuir; por isso, uma estratégia que funcionava antes pode deixar de gerar o mesmo déficit. Vale observar tendências ao longo de várias semanas e revisar hábitos e medidas antes de restringir mais a comida.',
    sections: [
      ['Primeiro: alguns dias sem perder peso não são estagnação', [
        'O peso varia por hidratação, sal, ciclo menstrual, conteúdo intestinal, treino e outras condições. Uma medição isolada não representa necessariamente mudança na gordura corporal.',
        'Por isso, prefiro olhar uma sequência de medidas em condições semelhantes, junto de circunferências, evolução clínica e comportamento alimentar.'
      ]],
      ['O corpo passa a gastar menos energia?', [
        'Sim, em geral um corpo menor precisa de menos energia para se movimentar e se manter. Durante o emagrecimento também podem ocorrer adaptações fisiológicas que tornam a progressão mais lenta.',
        'Isso não quer dizer que o metabolismo parou, nem que seja necessário seguir dietas cada vez mais restritivas. Significa que o planejamento talvez precise de revisão, considerando a realidade atual.'
      ]],
      ['A dieta continua sendo seguida como antes?', [
        'A rotina muda. Porções podem crescer sem perceber, bebidas e beliscos podem se acumular, finais de semana podem ser diferentes e atividades físicas podem diminuir. Esses fatores não devem ser tratados como falhas morais, mas como informações úteis para ajustar a estratégia.',
        'No acompanhamento, o check-in semanal serve justamente para identificar obstáculos e retomar decisões mais viáveis. Muitas vezes, organizar a rotina ajuda mais do que reduzir drasticamente as calorias.'
      ]],
      ['Sono, estresse e atividade física também entram na conta', [
        'O sono e o estresse podem influenciar fome, disposição e adesão. Além disso, durante uma dieta algumas pessoas se movimentam menos fora dos treinos, o que altera o gasto energético total.',
        'Quando necessário, revisamos caminhada, treinos, horários, planejamento das refeições e disponibilidade de alimentos, sem usar o exercício como punição pelo que foi comido.'
      ]],
      ['O que fazer antes de cortar ainda mais calorias?', [
        'Confirme a tendência do peso, revise a consistência do plano, avalie sua fome e energia, observe medidas e resultados funcionais. Se a evolução estiver realmente estável por tempo prolongado, vale discutir mudanças graduais na estratégia.',
        'Em casos de sintomas persistentes, suspeitas de alterações clínicas ou uso de medicamentos, é importante trabalhar em conjunto com a equipe de saúde. Uma orientação generalizada pela internet não substitui essa investigação.'
      ]]
    ],
    faqs: [
      ['Quanto tempo parado é considerado platô?', 'Não existe uma regra universal para todos. Alguns dias sem mudança não bastam; a tendência de várias semanas, o contexto e a adesão devem ser avaliados.'],
      ['Devo fazer jejum ou cortar carboidratos para voltar a emagrecer?', 'Não necessariamente. Nenhuma dessas medidas é obrigatória; primeiro é melhor entender as causas da estagnação e revisar o planejamento.'],
      ['Se meu peso não cai, posso estar perdendo gordura?', 'Sim, em algumas situações mudanças em água e massa muscular podem mascarar alterações na gordura. Medidas e composição corporal ajudam na interpretação.']
    ],
    refs: [
      ['NIDDK: manutenção do peso e mudanças no gasto energético','https://www.niddk.nih.gov/health-information/weight-management/adult-overweight-obesity/eating-physical-activity'],
      ['Physiology of the weight-loss plateau, 2024','https://pubmed.ncbi.nlm.nih.gov/38644683/'],
      ['Management of Weight Loss Plateau, NCBI Bookshelf','https://www.ncbi.nlm.nih.gov/books/NBK576400/']
    ],
    relatedService: '/nutricionista-emagrecimento-joinville/',
    relatedLabel: 'Conhecer o acompanhamento para emagrecimento em Joinville'
  }
]

const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const linked = (a) => '/artigos/' + a.slug + '/'
const refMarkup = refs => refs.map(([label,url]) => '<li><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a></li>').join('')
const articleLinks = (current) => articles.filter(a => a.slug !== current).map(a=>'<a class="svc-more-link" href="'+linked(a)+'">'+esc(a.nav)+' →</a>').join('')

function renderArticleAuthor() {
  return '<section class="article-author-home">'+
    '<div class="article-author-home__media" aria-hidden="true"><img src="/img/quem-sou-eu.webp" alt="" loading="lazy" decoding="async"></div>'+
    '<div class="svc-wrap article-author-home__inner">'+
      '<div class="article-author-home__mobile-avatar" aria-hidden="true"><img src="/img/perfil-hericles-nutricionista.jpg" alt="" loading="lazy" decoding="async"></div>'+
      '<div class="article-author-home__text">'+
      '<p class="svc-kicker">Quem sou eu</p>'+
      '<h2>Atuação em <span>metabolismo, emagrecimento e hipertrofia</span></h2>'+
      '<p>Sou Hericles Ferreira, nutricionista em Joinville/SC, formado pela Católica-SC e pós-graduado em Metabolismo e Emagrecimento pela Faculdade Uniguaçu.</p>'+
      '<p>Apaixonado por comida e pelos momentos que envolvem comida, minha relação com a nutrição começou em um processo muito pessoal. Quando precisei de ajuda para emagrecer, encontrei muitas informações divergentes na internet e me deparei com profissionais que me passavam dietas irreais e promessas vazias.</p>'+
      '<p>Hoje minha missão é simples: <strong>ajudar você a emagrecer, ganhar massa magra e sustentar resultados com estratégia, clareza e sem terrorismo nutricional.</strong></p>'+
      '<div class="article-author-home__creds"><span>📋 CRN-10 12284</span><span>🎓 Pós em Metabolismo e Emagrecimento</span><span>📍 Joinville/SC</span><span>@nutrihericles</span></div>'+
      '<a class="svc-outline" href="/sobre-hericles-ferreira/">Minha trajetória, formação e consultório</a>'+
    '</div></div>'+
  '</section>'
}

function renderArticleCta(servicePath = '/nutricionista-emagrecimento-joinville/') {
  const sports = servicePath === '/nutricionista-esportivo-joinville/'
  const serviceLabel = sports ? 'Nutricionista esportivo em Joinville' : 'Nutricionista para emagrecimento em Joinville'
  return '<section class="svc-end article-standard-cta"><div class="svc-wrap">'+
    '<p>Atendimento presencial em Joinville e consultoria nutricional online, conforme a necessidade de cada pessoa.</p>'+
    '<p><a class="svc-more-link" href="'+esc(servicePath)+'">'+esc(serviceLabel)+' — conheça o atendimento presencial</a></p>'+
    '<a class="svc-button track-whatsapp" href="'+contact+'">Conversar sobre meu objetivo</a>'+
  '</div></section>'
}
function shell(head, content) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  ${head}
  <link rel="icon" type="image/png" href="/img/favicon-hericles.png">
  <link rel="stylesheet" href="/service-pages.css">
  <link rel="stylesheet" href="/refresh-pages.css">
  ${trackingHead}
</head>
<body>
  ${trackingBody}
  ${content}
</body>
</html>`
}
function render(article) {
  const url = base + linked(article)
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type':'Article','@id':url+'#article',headline:article.title,description:article.description,inLanguage:'pt-BR',
        author: {'@id':author},publisher:{'@id':base+'/#business'},datePublished:'2026-11-23',dateModified:'2026-11-23',
        image:img, mainEntityOfPage:{'@id':url+'#webpage'}},
      { '@type':'WebPage','@id':url+'#webpage',url,name:article.title,inLanguage:'pt-BR',description:article.description,
        isPartOf:{'@id':base+'/#website'},about:{'@id':author},breadcrumb:{'@id':url+'#breadcrumbs'}},
      { '@type':'Person','@id':author,name:'Hericles Ferreira',jobTitle:'Nutricionista',identifier:'CRN-10 12284',
        url:base+'/sobre-hericles-ferreira/',image:img},
      { '@type':'BreadcrumbList','@id':url+'#breadcrumbs',itemListElement:[
        {'@type':'ListItem',position:1,name:'Início',item:base+'/'},
        {'@type':'ListItem',position:2,name:'Artigos',item:base+'/artigos/'},
        {'@type':'ListItem',position:3,name:article.nav,item:url}
      ]}
    ]
  }
  const head = '<title>'+esc(article.title)+' | Hericles Ferreira Nutricionista</title>'+
    '<meta name="description" content="'+esc(article.description)+'"><meta name="robots" content="index,follow">'+
    '<link rel="canonical" href="'+url+'">'+
    '<meta property="og:type" content="article"><meta property="og:locale" content="pt_BR">'+
    '<meta property="og:title" content="'+esc(article.title)+'"><meta property="og:description" content="'+esc(article.description)+'">'+
    '<meta property="og:url" content="'+url+'"><meta property="og:image" content="'+img+'">'+
    '<meta name="twitter:card" content="summary_large_image">'+
    '<script type="application/ld+json">'+JSON.stringify(graph).replaceAll('<','\\u003c')+'</script>'
  const sections = article.sections.map(([h,paras])=>'<section class="svc-article"><h2>'+esc(h)+'</h2>'+paras.map(p=>'<p>'+esc(p)+'</p>').join('')+'</section>').join('')
  const faq = article.faqs.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join('')
  const header = sharedHeader(contact)
  return shell(head,header+'<main><article>'+
    '<section class="svc-hero article-hero"><div class="svc-wrap svc-narrow"><nav class="svc-breadcrumb" aria-label="Caminho de navegação"><a href="/">Início</a> / <a href="/artigos/">Artigos</a> / '+esc(article.nav)+'</nav>'+
    '<p class="svc-eyebrow">Artigo educativo · Nutrição baseada em evidências</p><h1>'+esc(article.title)+'</h1>'+
    '<div class="svc-author-mini"><img src="/img/hericles-ferreira-retrato-perfil.webp" alt="Retrato profissional de Hericles Ferreira" width="82" height="82" decoding="async">'+
    '<p><strong><a href="/sobre-hericles-ferreira/">Hericles Ferreira</a></strong><br>Nutricionista, CRN-10 12284 · Pós-graduado em Metabolismo e Emagrecimento<br><small>Publicado em 23/11/2026</small></p></div></div></section>'+
    '<section class="svc-section article-reading"><div class="svc-wrap svc-narrow"><div class="svc-article"><p>'+esc(article.summary)+'</p></div>'+sections+'<p><a class="svc-more-link" href="'+esc(article.relatedService)+'">'+esc(article.relatedLabel)+'</a></p></div></section>'+
    '<section class="svc-section svc-muted article-references"><div class="svc-wrap svc-narrow"><p class="svc-kicker">Referências</p><h2>Referências utilizadas</h2><p>Conteúdo educativo de Hericles Ferreira, CRN-10 12284. As orientações gerais não substituem avaliação nutricional ou médica individual. Não há garantia de resultados específicos.</p><ul class="ed-references">'+refMarkup(article.refs)+'</ul></div></section>'+
    renderArticleAuthor()+
    renderArticleCta(article.relatedService)+
    '</article></main>'+sharedFooter())
}
// Complementos editoriais do site, sem alterar o conteúdo importado do Blogger.
function renderBloggerRelated(post) {
  const medication = /mounjaro|ozempic|tirzepatida|glp.?1/i.test(post.title + ' ' + post.slug)
  const sports = /hipertrofia|massa muscular|esportiv|muscula[cç][aã]o/i.test(post.title)
  const links = medication ? [
    ['/artigos/alimentacao-mounjaro-ozempic-tirzepatida/', 'Alimentação durante o uso de Mounjaro, Ozempic e tirzepatida'],
    ['/artigos/como-perder-gordura-sem-perder-massa-muscular/', 'Como perder gordura sem perder massa muscular?'],
    ['/nutricionista-emagrecimento-joinville/', 'Acompanhamento nutricional para emagrecimento em Joinville']
  ] : sports ? [
    ['/artigos/como-perder-gordura-sem-perder-massa-muscular/', 'Como perder gordura sem perder massa muscular?'],
    ['/nutricionista-esportivo-joinville/', 'Nutrição esportiva e composição corporal em Joinville'],
    ['/consultoria-nutricional-online/', 'Consultoria nutricional online']
  ] : [
    ['/artigos/como-emagrecer-sem-passar-fome/', 'Como emagrecer sem passar fome?'],
    ['/artigos/porque-parei-de-emagrecer-mesmo-fazendo-dieta/', 'Por que parei de emagrecer mesmo fazendo dieta?'],
    ['/nutricionista-emagrecimento-joinville/', 'Acompanhamento nutricional para emagrecimento em Joinville']
  ]
  if (post.slug === 'qual-diferenca-entre-nutrologo-e') {
    links[2] = ['/acompanhamento-nutricional/', 'Como funciona o acompanhamento nutricional']
  }
  return '<section class="svc-section"><div class="svc-wrap svc-narrow"><h2>Continue sua leitura</h2><ul class="svc-article">'+
    links.filter(([href]) => href !== '/artigos/' + post.slug + '/').map(([href,label]) => '<li><a class="svc-more-link" href="'+esc(href)+'">'+esc(label)+'</a></li>').join('')+
    '</ul></div></section>'
}

function renderBlogger(post) {
  const path = '/artigos/' + post.slug + '/'
  const url = base + path
  const published = post.published ? new Date(post.published).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : ''
  const graph = {
    '@context':'https://schema.org',
    '@graph':[
      {'@type':'Article','@id':url+'#article',headline:post.title,description:post.description,inLanguage:'pt-BR',
        author:{'@id':author},publisher:{'@id':base+'/#business'},datePublished:post.published,dateModified:post.updated||post.published,
        image:post.image||img,mainEntityOfPage:{'@id':url+'#webpage'}},
      {'@type':'WebPage','@id':url+'#webpage',url,name:post.title,description:post.description,inLanguage:'pt-BR',
        isPartOf:{'@id':base+'/#website'},about:{'@id':author},breadcrumb:{'@id':url+'#breadcrumbs'}},
      {'@type':'Person','@id':author,name:'Hericles Ferreira',jobTitle:'Nutricionista',identifier:'CRN-10 12284',
        url:base+'/sobre-hericles-ferreira/',image:img},
      {'@type':'BreadcrumbList','@id':url+'#breadcrumbs',itemListElement:[
        {'@type':'ListItem',position:1,name:'Início',item:base+'/'},
        {'@type':'ListItem',position:2,name:'Artigos',item:base+'/artigos/'},
        {'@type':'ListItem',position:3,name:post.title,item:url}
      ]}
    ]
  }
  const head = '<title>'+esc(post.title)+' | Hericles Ferreira Nutricionista</title>'+
    '<meta name="description" content="'+esc(post.description)+'"><meta name="robots" content="index,follow">'+
    '<link rel="canonical" href="'+url+'">'+
    '<meta property="og:type" content="article"><meta property="og:locale" content="pt_BR">'+
    '<meta property="og:title" content="'+esc(post.title)+'"><meta property="og:description" content="'+esc(post.description)+'">'+
    '<meta property="og:url" content="'+url+'"><meta property="og:image" content="'+esc(post.image||img)+'">'+
    '<meta name="twitter:card" content="summary_large_image">'+
    '<script type="application/ld+json">'+JSON.stringify(graph).replaceAll('<','\\u003c')+'</script>'
  const labels = post.labels?.length ? '<p class="svc-kicker">'+post.labels.map(esc).join(' · ')+'</p>' : '<p class="svc-kicker">Artigo educativo</p>'
  const header = sharedHeader(contact)
  return shell(head, header+'<main><article>'+
    '<section class="svc-hero article-hero"><div class="svc-wrap svc-narrow"><nav class="svc-breadcrumb" aria-label="Caminho de navegação"><a href="/">Início</a> / <a href="/artigos/">Artigos</a> / '+esc(post.title)+'</nav>'+
    labels+'<h1>'+esc(post.title)+'</h1>'+
    '<div class="svc-author-mini"><img src="/img/hericles-ferreira-retrato-perfil.webp" alt="Retrato profissional de Hericles Ferreira" width="82" height="82" decoding="async">'+
    '<p><strong><a href="/sobre-hericles-ferreira/">Hericles Ferreira</a></strong><br>Nutricionista, CRN-10 12284 · Pós-graduado em Metabolismo e Emagrecimento'+(published?'<br><small>Publicado em '+published+'</small>':'')+'</p></div></div></section>'+
    '<section class="svc-section article-reading"><div class="svc-wrap svc-narrow"><div class="svc-article blogger-article">'+withBloggerImageAlts(sanitizeBloggerHtml(post.contentHtml))+'</div></div></section>'+
    renderBloggerRelated(post)+
    renderArticleAuthor()+
    renderArticleCta(/hipertrofia|massa muscular|esportiv|muscula[cç][aã]o/i.test(post.title) ? '/nutricionista-esportivo-joinville/' : '/nutricionista-emagrecimento-joinville/')+
    '</article></main>'+sharedFooter())
}

function renderIndex(){
  const url=base+'/artigos/'
  const schema={'@context':'https://schema.org','@graph':[
    {'@type':'CollectionPage','@id':url+'#webpage',url,name:'Artigos de nutrição | Hericles Ferreira',description:'Conteúdos educativos sobre emagrecimento e composição corporal.',inLanguage:'pt-BR',isPartOf:{'@id':base+'/#website'},about:{'@id':author}},
    {'@type':'Person','@id':author,name:'Hericles Ferreira',jobTitle:'Nutricionista',identifier:'CRN-10 12284',url:base+'/sobre-hericles-ferreira/'},
    {'@type':'BreadcrumbList','@id':url+'#breadcrumbs',itemListElement:[{'@type':'ListItem',position:1,name:'Início',item:base+'/'},{'@type':'ListItem',position:2,name:'Artigos',item:url}]}
  ]}
  const head='<title>Artigos de Nutrição e Emagrecimento | Hericles Ferreira</title>'+
    '<meta name="description" content="Artigos educativos de Hericles Ferreira, nutricionista em Joinville, sobre emagrecimento, composição corporal e alimentação real.">'+
    '<link rel="canonical" href="'+url+'"><meta name="robots" content="index,follow">'+
    '<script type="application/ld+json">'+JSON.stringify(schema)+'</script>'

  const strategic = [
    {
      href:'/artigos/como-emagrecer-sem-passar-fome/',
      category:'Emagrecimento',
      title:'Como emagrecer sem passar fome?',
      description:'Volume, saciedade e flexibilidade alimentar para construir uma rotina que realmente seja possível manter.',
      image:'/img/hericles-ferreira-atendimento-nutricional-joinville.webp?v=2',
      alt:'Hericles Ferreira durante atendimento nutricional em Joinville'
    },
    {
      href:'/artigos/como-perder-gordura-sem-perder-massa-muscular/',
      category:'Composição corporal',
      title:'Como perder gordura sem perder massa muscular?',
      description:'Proteína, treinamento e estratégia nutricional para preservar massa muscular durante o emagrecimento.',
      image:'/img/avaliacao-fisica-bioimpedancia-dobras-cutaneas-joinville.webp',
      alt:'Avaliação de composição corporal durante acompanhamento nutricional'
    },
    {
      href:'/artigos/porque-parei-de-emagrecer-mesmo-fazendo-dieta/',
      category:'Metabolismo',
      title:'Por que parei de emagrecer mesmo fazendo dieta?',
      description:'O que vale a pena observar antes de simplesmente comer menos ou aumentar ainda mais as restrições.',
      image:'/img/plano-alimentar-personalizado-hericles-ferreira.webp',
      alt:'Planejamento alimentar personalizado elaborado por Hericles Ferreira'
    },
    {
      href:'/artigos/alimentacao-mounjaro-ozempic-tirzepatida/',
      category:'Tratamento e alimentação',
      title:'Alimentação durante o uso de Mounjaro, Ozempic e tirzepatida',
      description:'Como organizar a alimentação, preservar massa muscular e lidar com dificuldades nutricionais durante o tratamento.',
      image:'/img/aplicativo-acompanhamento-nutricional-plano-alimentar.webp',
      alt:'Acompanhamento nutricional e planejamento alimentar'
    }
  ]

  const blogger = bloggerPosts.map(post=>({
    href:'/artigos/'+post.slug+'/',
    category:post.labels?.[0] || 'Nutrição',
    title:post.title,
    description:post.description,
    image:post.image || '/img/hericles-ferreira-retrato-institucional.webp',
    alt:post.title
  }))

  strategic[0].markers=['Emagrecimento']
  strategic[1].markers=['Emagrecimento','Esportiva']
  strategic[2].markers=['Emagrecimento']
  strategic[3].markers=['Emagrecimento','Medicamentos']
  blogger.forEach((item,index)=>{ item.markers = bloggerPosts[index]?.labels || [] })

  const items=[...strategic,...blogger.filter(post=>!strategic.some(item=>item.href===post.href))]
  const normalizeMarker=value=>String(value||'').trim().toLocaleLowerCase('pt-BR')
  const markers=[...new Set(items.flatMap(item=>item.markers||[]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
  const filters='<div class="articles-index-filters" aria-label="Filtrar artigos por marcador">'+
    '<button type="button" class="articles-index-filter is-active" data-article-filter="todos" aria-pressed="true">Todos</button>'+
    markers.map(marker=>'<button type="button" class="articles-index-filter" data-article-filter="'+esc(normalizeMarker(marker))+'" aria-pressed="false">'+esc(marker)+'</button>').join('')+
  '</div>'

  const cards=items.map((item,index)=>
    '<article class="articles-index-card'+(index>=6?' is-hidden':'')+'" data-article-card data-markers="'+esc((item.markers||[]).map(normalizeMarker).join('|'))+'">'+
      '<a class="articles-index-card__cover" href="'+esc(item.href)+'" aria-label="Ler artigo '+esc(item.title)+'">'+
        '<div class="articles-index-card__image"><img src="'+esc(item.image)+'" alt="'+esc(item.alt)+'" loading="lazy" decoding="async"></div>'+
        '<div class="articles-index-card__body">'+
          '<div class="articles-index-card__meta"><span>'+esc(item.category)+'</span><span>Hericles Ferreira</span></div>'+
          '<h2>'+esc(item.title)+'</h2>'+
          '<p>'+esc(item.description)+'</p>'+
          '<span class="articles-index-card__link">Ler artigo →</span>'+
        '</div>'+
      '</a>'+
    '</article>'
  ).join('')

  const moreButton=items.length>6
    ? '<div class="articles-index-more"><button type="button" id="articles-index-more">Mostrar mais</button></div>'
    : ''

  const behavior='<script>(function(){const cards=[...document.querySelectorAll("[data-article-card]")];const filters=[...document.querySelectorAll("[data-article-filter]")];const more=document.getElementById("articles-index-more");let active="todos";let visible=6;function matches(card){if(active==="todos")return true;return (card.dataset.markers||"").split("|").includes(active)}function render(){let shown=0,total=0;cards.forEach(card=>{const ok=matches(card);if(ok)total++;const display=ok&&shown<visible;if(display)shown++;card.classList.toggle("is-hidden",!display)});if(more)more.style.display=total>visible?"inline-flex":"none"}filters.forEach(btn=>btn.addEventListener("click",function(){active=this.dataset.articleFilter;visible=6;filters.forEach(x=>{const on=x===this;x.classList.toggle("is-active",on);x.setAttribute("aria-pressed",on?"true":"false")});render()}));if(more)more.addEventListener("click",function(){visible+=6;render()});render();})();</script>'

  return shell(head,sharedHeader(contact)+
   '<main><section class="svc-hero"><div class="svc-wrap"><p class="svc-eyebrow">Leituras do Nutri</p><h1>Artigos que escrevi recentemente</h1><p class="svc-lead">Aqui você encontra informação clara e didática, com referências confiáveis e estratégias que fazem sentido na vida real.</p><p class="articles-index-author">Por Hericles Ferreira | Nutricionista CRN 10 12284</p></div></section>'+
   '<section class="svc-section articles-index"><div class="svc-wrap">'+filters+'<div class="articles-index-grid">'+cards+'</div>'+moreButton+'</div></section></main>'+
   sharedFooter()+behavior)
}
export async function generateEducationalArticles(){
  const indexDir=join('dist','artigos')
  await mkdir(indexDir,{recursive:true})
  await writeFile(join(indexDir,'index.html'),renderIndex(),'utf8')
  for(const article of articles){
    const path=join(indexDir,article.slug)
    await mkdir(path,{recursive:true})
    await writeFile(join(path,'index.html'),render(article),'utf8')
  }
  for(const post of bloggerPosts){
    const path=join(indexDir,post.slug)
    await mkdir(path,{recursive:true})
    await writeFile(join(path,'index.html'),renderBlogger(post),'utf8')
  }
  console.log('SEO: biblioteca, '+articles.length+' artigos nativos e '+bloggerPosts.length+' artigo(s) do Blogger gerados.')
}
