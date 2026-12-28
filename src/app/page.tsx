import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Shared task management",
  description: "Assign tasks, track progress and plan a roadmap with your team.",
};

/**
 * Public landing page. Signed-in users go straight to their teams.
 * The example list is a static picture of the product, so its rows are illustrative.
 */
export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect("/teams");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <span className="font-display text-xl text-ink">To-Do</span>
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link href="/login" className="rounded-sm px-3 py-2 text-sm font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent">
            Log in
          </Link>
          <Link href="/signup" className={btnPrimary}>
            Sign up
          </Link>
        </nav>
      </header>

      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-5 sm:px-8">
        <section className="grid items-center gap-12 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
          <div>
            <h1 className="reveal font-display text-5xl leading-[1.05] tracking-tight text-ink sm:text-6xl">
              One place for your team&apos;s work.
            </h1>
            <p className="reveal mt-6 max-w-md text-lg leading-relaxed text-muted" style={{ animationDelay: "120ms" }}>
              Invite teammates, assign work and see what&apos;s due. Follow progress together from the first milestone to the final handoff.
            </p>
            <div className="reveal mt-8 flex flex-wrap items-center gap-3" style={{ animationDelay: "220ms" }}>
              <Link href="/signup" className={btnPrimary}>
                Create a free account
              </Link>
              <Link href="/login" className={btnSecondary}>
                I already have one
              </Link>
            </div>
          </div>

          <figure
            aria-label="Example of the task list"
            className="reveal rounded-sm border border-rule bg-surface px-6 pb-2 pt-5"
            style={{ animationDelay: "260ms" }}
          >
            <figcaption className="font-display text-2xl text-ink">Launch team</figcaption>
            <ul className="mt-3 divide-y divide-rule tabular-nums" aria-hidden="true">
              <li className="flex items-center gap-3 py-3.5">
                <span className="h-[18px] w-[18px] shrink-0 rounded-full border-2 border-edge" />
                <span className="flex-1 text-sm text-ink">Review release notes</span>
                <span className="text-xs text-muted">Priya at 5 PM</span>
              </li>
              <li className="flex items-center gap-3 py-3.5">
                <span className="h-[18px] w-[18px] shrink-0 rounded-full border-2 border-edge" />
                <span className="flex-1">
                  <span className="block text-sm text-ink">Write the project report</span>
                  <span className="mt-2 block h-[3px] bg-rule">
                    <span className="block h-full w-[40%] bg-accent" />
                  </span>
                </span>
                <span className="text-xs text-muted">40% done</span>
              </li>
              <li className="flex items-center gap-3 py-3.5">
                <span className="h-[18px] w-[18px] shrink-0 rounded-full border-2 border-edge" />
                <span className="flex-1 text-sm text-ink">Approve artwork</span>
                <span className="text-xs font-medium text-danger">Overdue by 2 days</span>
              </li>
            </ul>
          </figure>
        </section>

        <section aria-labelledby="features" className="grid gap-10 border-t border-rule py-14 sm:grid-cols-3">
          <h2 id="features" className="sr-only">What you get</h2>
          <div>
            <h3 className="text-base font-semibold text-ink">Share the work</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Invite teammates by email. Assign a clear owner to each task and follow their progress.
            </p>
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink">Plan milestones</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Organize work into phases with target dates and a roadmap everyone can see.
            </p>
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink">Stay in sync</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              See changes to team tasks and milestones as you work. Each assignee controls their own progress.
            </p>
          </div>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-5 py-8 text-sm text-muted sm:px-8">
        Team tasks are shared with members. Your private lists stay with your account.
      </footer>
    </div>
  );
}
