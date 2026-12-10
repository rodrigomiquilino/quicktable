import { describe, expect, it } from 'vitest'
import { comprimir, descomprimir } from './compressao'

describe('compressão', () => {
  it('comprime e descomprime (deflate)', async () => {
    const { c, texto } = await comprimir('{"a":"ção ✓"}')
    expect(c).toBe('d')
    expect(await descomprimir(c, texto)).toBe('{"a":"ção ✓"}')
  })
})

describe('exportarColunas', () => {
  it('segue as colunas visíveis, na ordem, e respeita o modo compacto', async () => {
    const { exportarColunas } = await import('./exporters')
    const linhas = [
      { nome: 'Dipirona', qtd: 10, lotes: ['A1', 'B2'] },
      { nome: 'Amoxicilina', qtd: 3, lotes: [] },
    ]
    const cols = [
      { rotulo: 'Qtd', essencial: true, valor: (i: number) => linhas[i].qtd },
      { rotulo: 'Nome', essencial: true, valor: (i: number) => linhas[i].nome },
      { rotulo: 'Lotes', valor: (i: number) => linhas[i].lotes },
    ]
    const d = exportarColunas(cols, 2)
    expect(d.cabecalhos).toEqual(['Qtd', 'Nome', 'Lotes'])
    expect(d.linhas[0]).toEqual([10, 'Dipirona', 'A1, B2'])
    expect(exportarColunas(cols, 2, true).cabecalhos).toEqual(['Qtd', 'Nome'])
  })
})

describe('link compacto (v2)', () => {
  it('ida e volta preserva os dados e fica bem menor que o v1', async () => {
    const { empacotar, desempacotar, codificarPayload } = await import('./qr')
    const unidades = ['UBS Centro', 'UBS Norte', 'UBS Sul']
    const d = {
      cabecalhos: ['Código', 'Nome', 'Unidade', 'Qtd'],
      linhas: Array.from({ length: 60 }, (_, i) => [String(1000 + (i % 8)), `Medicamento ${i % 8}`, unidades[i % 3], i * 7]),
    }
    const z = await empacotar(d)
    expect(await desempacotar(z)).toEqual(d)
    expect(z.length).toBeLessThan(codificarPayload(d, 'x').length * 0.7)
  })
  it('recusa dados truncados', async () => {
    const { empacotar, desempacotar } = await import('./qr')
    const z = await empacotar({ cabecalhos: ['a'], linhas: Array.from({ length: 50 }, (_, i) => [`v${i}`]) })
    await expect(desempacotar(z.slice(0, z.length / 2))).rejects.toThrow()
  })
})

describe('link curto criptografado', () => {
  it('cifra, "envia", baixa e decifra sem expor os dados', async () => {
    const { enviar, receber } = await import('./linkCurto')
    const d = { cabecalhos: ['Nome', 'Qtd'], linhas: [['Dipirona', 10], ['Paracetamol', 4]] }
    const guardado = new Map<string, Uint8Array>()
    const original = globalThis.fetch
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        guardado.set('abc.bin', init.body as Uint8Array)
        return new Response(JSON.stringify({ attachment: { url: 'https://ntfy.sh/file/abc.bin', expires: 1 } }))
      }
      const b = guardado.get(String(url).split('/file/')[1])
      return b ? new Response(b) : new Response('', { status: 404 })
    }) as typeof fetch
    try {
      const { id, segredo } = await enviar(d)
      expect(id).toBe('abc.bin')
      // o que foi enviado não contém o texto original
      expect(new TextDecoder().decode(guardado.get(id))).not.toContain('Dipirona')
      expect(await receber(id, segredo)).toEqual(d)
      await expect(receber(id, segredo.replace(/^./, (c) => (c === 'A' ? 'B' : 'A')))).rejects.toThrow()
      await expect(receber('sumiu.bin', segredo)).rejects.toThrow(/expirou/)
    } finally {
      globalThis.fetch = original
    }
  })
})
