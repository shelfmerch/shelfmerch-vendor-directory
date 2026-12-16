import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-5 text-foreground">
      <div className="max-w-md text-center">
        <p className="text-sm text-muted-foreground">404</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          This address is not part of the supplier directory.
        </p>
        <Button className="mt-6" variant="outline" asChild>
          <Link to="/">Back to directory</Link>
        </Button>
      </div>
    </main>
  )
}
