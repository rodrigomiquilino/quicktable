import { describe, expect, it } from 'vitest'
import { Receptor, gerarQuadros, lerQuadro, comprimir, descomprimir } from './transfer'

const grande = {
  cabecalhos: ['Código', 'Nome', 'Quantidade', 'Unidade'],
  linhas: Array.from({ length: 3000 }, (_, i) => [String(10000 + (i % 97)), `MEDICAMENTO ${i % 53} 500MG`, (i * 7) % 300, `Unidade ${i % 9}`]) as (string | number)[][],
}

describe('QR animado', () => {
  it('comprime e descomprime (deflate)', async () => {
    const { c, texto } = await comprimir('{"a":"ção ✓"}')
    expect(c).toBe('d')
    expect(await descomprimir(c, texto)).toBe('{"a":"ção ✓"}')
  })

  it('fatia dados grandes e remonta mesmo fora de ordem e com repetições', async () => {
    const quadros = await gerarQuadros(grande, 'teste', 700)
    expect(quadros.length).toBeGreaterThan(1)
    expect(quadros.every((q) => q.length <= 760)).toBe(true)
    const r = new Receptor()
    const embaralhados = [...quadros].reverse().concat(quadros.slice(0, 3))
    for (const q of embaralhados) r.adicionar(lerQuadro(q)!)
    expect(r.completo).toBe(true)
    const p = await r.montar()
    expect(p.n).toBe('teste')
    expect(p.l).toEqual(grande.linhas)
  })

  it('detecta corrupção', async () => {
    const quadros = await gerarQuadros(grande, 'x', 700)
    const r = new Receptor()
    quadros.forEach((q, i) => r.adicionar(lerQuadro(i === 1 ? q.slice(0, -3) + 'AAA' : q)!))
    await expect(r.montar()).rejects.toThrow(/corrompidos/)
  })

  it('ignora textos que não são quadros e reinicia em outra transmissão', async () => {
    expect(lerQuadro('https://exemplo.com')).toBeNull()
    expect(lerQuadro('QT1|ab|5|3|d|h|x')).toBeNull()
    const a = await gerarQuadros(grande, 'a', 700)
    const b = await gerarQuadros(grande, 'b', 700)
    const r = new Receptor()
    r.adicionar(lerQuadro(a[0])!)
    r.adicionar(lerQuadro(b[0])!)
    expect(r.recebidos).toBe(1)
    expect(r.id).toBe(lerQuadro(b[0])!.id)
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
