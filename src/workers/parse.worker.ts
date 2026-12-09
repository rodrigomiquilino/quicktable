/// <reference lib="webworker" />
import { lerPlanilha } from '@/lib/parse'

self.onmessage = (e: MessageEvent<{ buf: ArrayBuffer; nome: string }>) => {
  try {
    const planilhas = lerPlanilha(e.data.buf, e.data.nome)
    self.postMessage({ ok: true, planilhas })
  } catch (err) {
    self.postMessage({ ok: false, erro: err instanceof Error ? err.message : String(err) })
  }
}
