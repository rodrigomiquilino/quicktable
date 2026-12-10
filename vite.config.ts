/// <reference types="vitest/config" />
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

/**
 * Política de segurança aplicada só no build (o modo dev precisa de scripts inline para o HMR).
 * Bloqueia qualquer conexão para fora do próprio site: os dados das planilhas não têm como sair
 * do navegador, nem por um bug, nem por uma dependência comprometida.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // única exceção: o link curto opcional envia só dados CIFRADOS ao ntfy.sh (ver src/lib/linkCurto.ts)
  "connect-src 'self' https://ntfy.sh",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

const seguranca = (): Plugin => ({
  name: 'quicktable-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
})

// base relativo: funciona em https://<user>.github.io/<qualquer-repo>/ sem configuração extra.
// O roteamento é por hash (#/export), então não há 404 no refresh nem ao abrir via QR Code.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), seguranca()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
