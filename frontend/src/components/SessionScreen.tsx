import { LoaderCircle } from 'lucide-react'
export function SessionScreen() {
  return (
    <main className="flex min-h-svh flex-col gap-5 items-center justify-center bg-background text-foreground">
      <img src="/shelfmerch.png" alt="ShelfMerch" width="146" className="mix-blend-multiply" />
      <LoaderCircle
        role="status"
        aria-label="Loading session"
        className="size-5 motion-safe:animate-spin"
      />
    </main>
  )
}
