import type { ReactNode } from 'react'
import { Sheet } from 'lucide-react'

/** Moldura das páginas abertas no celular (#/export e #/receber). */
export function PaginaMovel({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-2.5 px-4">
          <a href="#/" className="flex items-center gap-2.5">
            <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
              <Sheet className="size-4" />
            </span>
            <span className="font-semibold">quickTable</span>
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-4 px-4 py-5">{children}</main>
    </div>
  )
}
