import { Button } from '@deploycraft/ui';
import { ArrowLeft, Check } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { Brand } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { pipeline } from '@/features/landing';
import { LoginNotice } from './login-notice';
import { GithubIcon, GoogleIcon } from './provider-icons';

export type * from './types';

/** What the product does, beside the form on a wide screen. Dark in both themes. */
function ProductPanel() {
  return (
    <aside className="relative hidden overflow-hidden bg-slate-950 p-12 text-slate-50 lg:flex lg:flex-col lg:justify-between xl:p-16">
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.05)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_top_left,black,transparent_75%)] bg-size-[3rem_3rem]"
      />
      <Brand className="relative text-lg" />

      <div className="stagger relative max-w-xl space-y-10 py-12">
        <div className="space-y-4">
          <p className="text-4xl leading-tight font-semibold tracking-tight text-balance xl:text-5xl">
            Push to GitHub. Your site is live.
          </p>
          <p className="max-w-md text-base text-slate-300">
            Every push is built, checked and put on its own HTTPS address, with the log to prove it.
          </p>
        </div>

        <div className="overflow-hidden rounded-xl bg-slate-900 shadow-2xl ring-1 ring-white/10">
          <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3 text-sm">
            <span className="font-medium">main · production</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-400/20 ring-inset">
              <span className="size-1.5 rounded-full bg-current" aria-hidden />
              Live
            </span>
          </div>
          <ol className="stagger grid grid-cols-2 gap-x-6 gap-y-3 p-5 text-sm text-slate-200">
            {pipeline.map((step) => (
              <li key={step.name} className="flex items-center gap-2.5">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                  <Check className="size-3" aria-hidden />
                </span>
                {step.name}
              </li>
            ))}
          </ol>
          <p className="border-t border-white/10 px-5 py-3 font-mono text-xs text-slate-400">
            https://my-site.your-domain.com
          </p>
        </div>
      </div>

      <p className="relative text-sm text-slate-400">
        Deployments, releases, incidents and analytics in one place.
      </p>
    </aside>
  );
}

export function AuthPage() {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.15fr_1fr]">
      <ProductPanel />

      <main className="flex min-w-0 flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Home
          </Link>
          <ThemeToggle />
        </div>

        <div className="stagger mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 py-12">
          <Brand className="text-lg lg:hidden" />
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
            <p className="text-sm text-muted-foreground">
              New here? Your account is created the first time you sign in.
            </p>
          </div>

          <Suspense>
            <LoginNotice />
          </Suspense>

          <div className="space-y-3">
            <Button
              variant="outline"
              className="h-11 w-full gap-3"
              render={<a href="/api/v1/auth/google" />}
            >
              <GoogleIcon />
              Continue with Google
            </Button>
            <Button
              variant="outline"
              className="h-11 w-full gap-3"
              render={<a href="/api/v1/auth/github" />}
            >
              <GithubIcon />
              Continue with GitHub
            </Button>
          </div>

          <p className="border-t pt-6 text-xs leading-relaxed text-muted-foreground">
            Importing a repository needs a GitHub account. If you sign in with Google, you can
            connect GitHub later in Settings.
          </p>
        </div>
      </main>
    </div>
  );
}
