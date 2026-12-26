export default {
  worker: {
    name: 'hericlesnutricionista-site',
    entrypoint: './checkout/worker.mjs',
    env: { ASSETS: { type: 'assets' } },
    compatibilityDate: '2026-12-07',
    assets: {
      htmlHandling: 'force-trailing-slash',
    },
  },
}
