import type { DadosExportacao } from './exporters'
import { desempacotar, empacotar } from './qr'

/**
 * Link curto criptografado (opcional, só quando o usuário pede).
 *
 * 1. Os dados são compactados e criptografados AQUI, com AES-GCM 256 e uma chave aleatória.
 * 2. Só o arquivo cifrado é enviado ao ntfy.sh (serviço open source), que o apaga sozinho
 *    em até 3 horas. Sem a chave, o arquivo é ruído.
 * 3. A chave vai só no QR Code, depois do "#": essa parte do link nunca sai do celular
 *    para servidor nenhum (nem para o GitHub Pages, nem para o ntfy).
 */

export const SERVICO = 'https://ntfy.sh'
export const VALIDADE_HORAS = 3

const b64url = (b: Uint8Array) => {
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const deB64url = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}
const aleatorio = (n: number) => crypto.getRandomValues(new Uint8Array(n))

/** Chave (32 bytes) + IV (12 bytes) num só texto, para o link. */
export async function cifrar(texto: string): Promise<{ cifrado: Uint8Array; segredo: string }> {
  const chave = aleatorio(32)
  const iv = aleatorio(12)
  const k = await crypto.subtle.importKey('raw', chave, 'AES-GCM', false, ['encrypt'])
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(texto))
  return { cifrado: new Uint8Array(c), segredo: b64url(new Uint8Array([...chave, ...iv])) }
}

export async function decifrar(cifrado: Uint8Array, segredo: string): Promise<string> {
  const s = deB64url(segredo)
  if (s.length !== 44) throw new Error('Chave inválida no link.')
  const k = await crypto.subtle.importKey('raw', s.slice(0, 32), 'AES-GCM', false, ['decrypt'])
  try {
    const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.slice(32) }, k, cifrado as BufferSource)
    return new TextDecoder().decode(p)
  } catch {
    throw new Error('Não foi possível abrir os dados: o link está incompleto ou o arquivo foi alterado.')
  }
}

/** Envia o arquivo cifrado e devolve o identificador + segredo para montar o link. */
export async function enviar(d: DadosExportacao): Promise<{ id: string; segredo: string; expira: Date }> {
  const { cifrado, segredo } = await cifrar(await empacotar(d))
  // tópico aleatório e descartável: ninguém consegue adivinhar nem assinar
  const topico = 'qt-' + b64url(aleatorio(15))
  let r: Response
  try {
    // parâmetros na URL em vez de cabeçalhos próprios: menos atrito com CORS
    r = await fetch(`${SERVICO}/${topico}?filename=dados.bin`, {
      method: 'PUT',
      body: cifrado as BodyInit,
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    })
  } catch {
    throw new Error('Sem conexão com o serviço do link curto. Use o QR único ou a sequência.')
  }
  if (!r.ok) throw new Error(`O serviço do link curto recusou o envio (HTTP ${r.status}). Use o QR único ou a sequência.`)
  const j = (await r.json()) as { attachment?: { url?: string; expires?: number } }
  const url = j.attachment?.url ?? ''
  const id = url.split('/file/')[1]
  if (!id) throw new Error('Resposta inesperada do serviço do link curto.')
  return { id, segredo, expira: new Date((j.attachment?.expires ?? Date.now() / 1000 + VALIDADE_HORAS * 3600) * 1000) }
}

/** Baixa o arquivo cifrado e abre com o segredo que veio no link. */
export async function receber(id: string, segredo: string): Promise<DadosExportacao> {
  if (!/^[\w.-]+$/.test(id)) throw new Error('Link inválido.')
  let r: Response
  try {
    r = await fetch(`${SERVICO}/file/${id}`, { referrerPolicy: 'no-referrer', credentials: 'omit' })
  } catch {
    throw new Error('Sem conexão para baixar os dados. Verifique a internet do celular.')
  }
  if (r.status === 404) throw new Error(`Este link expirou (vale por ${VALIDADE_HORAS} horas). Gere um novo QR Code no computador.`)
  if (!r.ok) throw new Error(`Não foi possível baixar os dados (HTTP ${r.status}).`)
  return desempacotar(await decifrar(new Uint8Array(await r.arrayBuffer()), segredo))
}

export const montarUrlCurta = (base: string, id: string, segredo: string, formato: 'xlsx' | 'csv') =>
  `${base}#/l?f=${formato === 'csv' ? 'c' : 'x'}&u=${id}&k=${segredo}`
