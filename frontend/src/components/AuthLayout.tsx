import { LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'
import '@/pages/login.css'

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="login-layout">
      <section className="grid grid-rows-[auto_1fr] px-6 pt-6 pb-10 sm:pt-8">
        <img
          src="/shelfmerch.png"
          alt="ShelfMerch"
          width="146"
          className="mb-8 justify-self-start sm:mb-10"
        />
        <div className="grid place-items-center">
          <div className="w-full max-w-[380px]">
            <h1 className="mb-8 text-center text-3xl font-semibold tracking-[-0.04em] sm:text-[32px]">
              {title}
            </h1>
            {children}
            <footer className="mt-10 text-center text-xs leading-5 text-neutral-500">
              <p>&copy; {new Date().getFullYear()} ShelfMerch. All rights reserved.</p>
              <div className="mt-1 flex justify-center gap-3 underline-offset-2">
                <a
                  className="underline hover:text-black"
                  href="https://shelfmerch.com/terms-of-conditions"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Terms of Service
                </a>
                <span aria-hidden="true">&middot;</span>
                <a
                  className="underline hover:text-black"
                  href="https://shelfmerch.com/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Privacy Policy
                </a>
              </div>
            </footer>
          </div>
        </div>
      </section>
      <aside className="login-art">
        <div className="directory-intro">
          <h2>
            All your suppliers, <br />
            in one place
          </h2>
          <p>Search the ShelfMerch directory by supplier name, category or location.</p>
          <p>Open a supplier profile to find a contact person, phone number and email address.</p>
          <span className="directory-access">
            <LockKeyhole size={14} aria-hidden="true" />
            Internal Tool &bull; ShelfMerch Team Only
          </span>
        </div>
      </aside>
    </main>
  )
}
