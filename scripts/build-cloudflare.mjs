import { cp, mkdir, writeFile } from 'node:fs/promises'
import config from '../cloudflare.config.ts'
import './build-static.mjs'

const output = new URL('../.cloudflare/output/v1/', import.meta.url)
const workerDir = new URL('workers/default/', output)
const bundleDir = new URL('bundle/', workerDir)
const { entrypoint, ...worker } = config.worker
const sandboxDatabase = process.env.NH_SANDBOX_D1
if (sandboxDatabase) {
  worker.name = 'hericlesnutricionista-site-sandbox'
  worker.observability = { enabled: true, headSamplingRate: 1 }
  worker.env = {
    ...worker.env,
    ORDERS: { type: 'd1', id: sandboxDatabase },
    CHECKOUT_RATE: { type: 'rate-limit', namespace: '47190', simple: { limit: 5, period: 60 } },
    ASAAS_ENV: { type: 'text', value: 'sandbox' },
    CARD_TOTALS_CENTS: { type: 'text', value: '4700,4800,4899' },
    GA4_MEASUREMENT_ID: { type: 'text', value: 'G-QSN1ZZ7BNL' },
    ASAAS_API_KEY: { type: 'secret' },
    ASAAS_WEBHOOK_TOKEN: { type: 'secret' },
  }
}
const mainModule = 'worker.mjs'
await mkdir(bundleDir, { recursive: true })
await cp(new URL(entrypoint, new URL('../', import.meta.url)), new URL(mainModule, bundleDir))
await cp(new URL('../dist/', import.meta.url), new URL('assets/', workerDir), { recursive: true })
await writeFile(new URL('config.json', output), JSON.stringify({ buildContext: { isPreview: false } }))
await writeFile(new URL('worker.config.json', workerDir), JSON.stringify({
  ...worker,
  manifest: { type: 'complete', mainModule, modules: { [mainModule]: { type: 'esm' } } },
}))
