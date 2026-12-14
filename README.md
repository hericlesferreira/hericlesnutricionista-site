# Hericles Nutricionista — Landing Page React + Vite

## Como rodar localmente

```bash
npm install
npm run dev
```

## Como fazer o build para produção

```bash
npm run build
```

Os arquivos finais ficam na pasta `dist/`.

## Deploy no Cloudflare Workers

Conecte este repositório a um Worker chamado `hericlesnutricionista-site` em Workers Builds.

- Branch de produção: `main`
- Build (Node.js 22.18+): `npm run build:cloudflare`
- Deploy: `npx --yes cf@1.0.0-rc.8 deploy --prebuilt`

O [roteiro do checkout sandbox](checkout/README.md) fica separado da configuração do Worker de produção.

Antes de alterar o DNS, teste a URL do Worker. Confira a home, os serviços, os
artigos, `/robots.txt` e `/sitemap.xml`. Uma URL inexistente deve retornar 404.
Depois vincule `www.nutrihericles.com.br` e `nutrihericles.com.br` como domínios
personalizados do mesmo Worker. O domínio canônico do sitemap é a versão com
`www`. O workflow do Blogger atualiza a `main` às 6h de Brasília quando há mudanças.

## Personalizar

- **Número do WhatsApp**: edite as constantes `WA_LINK`, `WA_ONLINE`, `WA_PRESENCIAL` no início de `src/App.jsx`
- **Fotos**: substitua os arquivos em `public/img/`
- **Logo**: substitua `public/img/logo-dark.png` e `public/img/logo-light.png`
- **Textos**: edite diretamente em `src/App.jsx`
