import type { Metadata } from "next";
import Link from "next/link";
import { btnPrimary } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Page not found" };

/** Rendered for unknown URLs. Inside the root layout, so the toast provider and fonts are available. */
export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-5 py-12 text-center">
      <div className="not-found-card max-w-sm">
        <p aria-hidden="true" className="not-found-code font-display text-7xl tracking-tight text-accent sm:text-8xl">
          404
        </p>
        <h1 className="mt-4 font-display text-3xl tracking-tight text-ink">This page isn&apos;t here.</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          The link may be old, or the page may have moved. Your tasks are still where you left them.
        </p>
        <div className="mt-7">
          <Link href="/" className={btnPrimary}>
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
