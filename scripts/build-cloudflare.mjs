import { cp, mkdir, writeFile } from 'node:fs/promises'
import config from '../cloudflare.config.ts'
import './build-static.mjs'

const output = new URL('../.cloudflare/output/v1/', import.meta.url)
const workerDir = new URL('workers/default/', output)
const bundleDir = new URL('bundle/', workerDir)
const { entrypoint, ...worker } = config.worker
const mainModule = 'worker.mjs'
await mkdir(bundleDir, { recursive: true })
await cp(new URL(entrypoint, new URL('../', import.meta.url)), new URL(mainModule, bundleDir))
await cp(new URL('../dist/', import.meta.url), new URL('assets/', workerDir), { recursive: true })
await writeFile(new URL('config.json', output), JSON.stringify({ buildContext: { isPreview: false } }))
await writeFile(new URL('worker.config.json', workerDir), JSON.stringify({
  ...worker,
  manifest: { type: 'complete', mainModule, modules: { [mainModule]: { type: 'esm' } } },
}))
