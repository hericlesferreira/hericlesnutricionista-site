import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const bloggerPosts = JSON.parse(await readFile(new URL('../data/blogger-posts.json', import.meta.url), 'utf8'))

const base = 'https://www.nutrihericles.com.br/'
const pages = [...new Set([
  '',
  'nutricionista-emagrecimento-joinville',
  'nutricionista-esportivo-joinville',
  'consultoria-nutricional-online',
  'acompanhamento-nutricional',
  'protocolo-glp1',
  'artigos/alimentacao-mounjaro-ozempic-tirzepatida',
  'sobre-hericles-ferreira',
  'artigos',
  'artigos/como-emagrecer-sem-passar-fome',
  'artigos/como-perder-gordura-sem-perder-massa-muscular',
  'artigos/porque-parei-de-emagrecer-mesmo-fazendo-dieta',
  ...(Array.isArray(bloggerPosts) ? bloggerPosts.map(post => 'artigos/' + post.slug) : []),
])]

const fail = (reason, page) => { throw new Error('Schema audit [' + (page || '/') + ']: ' + reason) }
const seenTitles = new Set()
const seenDescriptions = new Set()
const normalize = value => value.trim().replace(/\s+/g, ' ')
const attrs = tag => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m => [m[1].toLowerCase(), m[2] ?? m[3]]))
for (const page of pages) {
  const path = join('dist', ...(page ? [page, 'index.html'] : ['index.html']))
  const html = await readFile(path, 'utf8')
  const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
  if (headings.length !== 1 || !normalize(headings[0][1].replace(/<[^>]*>/g, ''))) fail('Esperado exatamente um H1 não vazio', page)
  const titles = [...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map(m => normalize(m[1]))
  if (titles.length !== 1 || !titles[0] || seenTitles.has(titles[0])) fail('Title ausente, vazio ou duplicado', page)
  seenTitles.add(titles[0])
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => attrs(m[0]))
  const descriptions = metas.filter(m => m.name?.toLowerCase() === 'description').map(m => normalize(m.content ?? ''))
  if (descriptions.length !== 1 || !descriptions[0] || seenDescriptions.has(descriptions[0])) fail('Description ausente, vazia ou duplicada', page)
  seenDescriptions.add(descriptions[0])
  if (metas.some(m => ['robots', 'googlebot'].includes(m.name?.toLowerCase()) && /\b(noindex|none)\b/i.test(m.content ?? ''))) fail('Diretiva noindex em URL estratégica', page)
  const jsonLd = [...html.matchAll(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/g)]
  if (!jsonLd.length) fail('JSON-LD ausente', page)
  let graphs = []
  for (const found of jsonLd) {
    let data
    try { data = JSON.parse(found[1]) } catch (e) { fail('JSON-LD inválido: ' + e.message, page) }
    graphs.push(...(data['@graph'] ?? [data]))
  }
  const ids = graphs.map(x => x['@id']).filter(Boolean)
  if (new Set(ids).size !== ids.length) fail('@id duplicado', page)
  if (html.includes('"@type": "MedicalTherapy"') || html.includes("'@type': 'MedicalTherapy'")) fail('MedicalTherapy usado para serviço', page)
  if (!graphs.some(x => x['@type'] === 'Person' && x['@id'] === base + '#professional')) fail('Entidade Person sem ID padronizado', page)
  const canonical = page ? base + page + '/' : base
  const canonicals = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => attrs(m[0])).filter(m => m.rel?.toLowerCase() === 'canonical')
  if (canonicals.length !== 1 || canonicals[0].href !== canonical) fail('Canônico ausente, duplicado ou divergente', page)
  const graphTypes = graphs.map(x => x['@type'])
  if (page === '' && (!graphTypes.includes('MedicalBusiness') || !graphTypes.includes('WebSite'))) fail('Entidades principais ausentes', page)
  if (page === 'sobre-hericles-ferreira' && !graphTypes.includes('ProfilePage')) fail('ProfilePage ausente', page)
  if (page.startsWith('artigos/') && !graphTypes.includes('Article')) fail('Article ausente', page)
  if (page === 'artigos' && !graphTypes.includes('CollectionPage')) fail('CollectionPage ausente', page)
  if (page.startsWith('nutricionista-') || page.startsWith('consultoria-') || page.startsWith('acompanhamento-')) {
    if (!graphTypes.includes('Service')) fail('Service ausente', page)
  }
  console.log('Schema OK:', canonical, '(', graphTypes.join(', '), ')')
}
const sitemap = await readFile('dist/sitemap.xml', 'utf8')
const expectedUrls = new Set(pages.map(page => base + (page ? page + '/' : '')))
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
if (new Set(sitemapUrls).size !== sitemapUrls.length || sitemapUrls.some(url => !expectedUrls.has(url))) fail('Sitemap contém URL duplicada ou inesperada', '/')
for (const page of pages) {
  const url = base + (page ? page + '/' : '')
  if (!sitemap.includes('<loc>' + url + '</loc>')) fail('Sitemap sem URL ' + url, page)
}
console.log('Validação local: ' + pages.length + ' páginas e sitemap coerentes.')
