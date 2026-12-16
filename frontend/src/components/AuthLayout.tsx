import { LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'
import '@/pages/login.css'

type AuthLayoutProps = {
  title: string
  subtitle?: string
  children: ReactNode
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <main className="login-layout">
      <section className="auth-panel">
        <img src="/shelfmerch.png" alt="ShelfMerch" width="180" />
        <div className="auth-content">
          <header>
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </header>
          {children}
        </div>
        <footer className="text-center text-[13px] leading-5 text-slate-700">
          <p>&copy; {new Date().getFullYear()} ShelfMerch. All rights reserved.</p>
          <div className="mt-1 flex justify-center gap-3">
            <span>Terms of Service</span>
            <span aria-hidden="true">&middot;</span>
            <span>Privacy Policy</span>
          </div>
        </footer>
      </section>
      <aside className="login-art">
        <div className="directory-intro">
          <h2>
            All your suppliers.
            <span>One workspace.</span>
          </h2>
          <p>Find suppliers, access catalogs, and manage documents in one place.</p>
          <span className="directory-access">
            <LockKeyhole size={18} aria-hidden="true" />
            Internal Tool &bull; ShelfMerch Team Only
          </span>
        </div>
      </aside>
    </main>
  )
}
