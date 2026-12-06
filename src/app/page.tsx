import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "To-Do: write your day down",
  description: "A fast, minimal task manager. Type a task the way you'd say it, and see today at a glance.",
};

/** Public landing page. Signed-in users go straight to their home dashboard. */
export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect("/home");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <span className="font-display text-xl text-ink">To-Do</span>
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link href="/login" className="rounded-md px-3 py-2 text-sm font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent">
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
              Write your day down, then get on with it.
            </h1>
            <p className="reveal mt-6 max-w-md text-lg leading-relaxed text-muted" style={{ animationDelay: "120ms" }}>
              Type a task the way you&apos;d say it: &ldquo;Pay rent tomorrow 5pm !high&rdquo;.
              To-Do understands the date, the time and the priority, and shows you what&apos;s due today.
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

          <figure aria-label="Example of the task list" className="reveal rounded-xl border border-rule bg-surface p-6" style={{ animationDelay: "260ms" }}>
            <figcaption className="mb-4 text-sm text-muted">Wednesday, December 2</figcaption>
            <ul className="divide-y divide-rule" aria-hidden="true">
              <li className="flex items-center gap-3 py-3">
                <span className="h-[18px] w-[18px] rounded-full border-2 border-rule" />
                <span className="flex-1 text-sm text-ink">Pay rent</span>
                <span className="text-xs font-medium text-accent">Today 5:00 PM</span>
              </li>
              <li className="flex items-center gap-3 py-3">
                <span className="h-[18px] w-[18px] rounded-full border-2 border-rule" />
                <span className="flex-1 text-sm text-ink">Water plants</span>
                <span className="text-xs font-medium text-danger">Overdue · Feb 28</span>
              </li>
              <li className="flex items-center gap-3 py-3">
                <span className="h-[18px] w-[18px] rounded-full border-2 border-rule" />
                <span className="flex-1 text-sm text-ink">Call mum</span>
                <span className="text-xs text-muted">Tomorrow 9:00 AM</span>
              </li>
            </ul>
          </figure>
        </section>

        <section aria-labelledby="features" className="grid gap-10 border-t border-rule py-14 sm:grid-cols-3">
          <h2 id="features" className="sr-only">What you get</h2>
          <div>
            <h3 className="text-base font-semibold text-ink">Quick add</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Press Q and type. Dates, times, priorities, tags and lists are read from the words you use.
            </p>
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink">Today, upcoming, overdue</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              See what needs you today, what&apos;s coming up, and what slipped. Lists keep the rest in order.
            </p>
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink">Repeats and reminders</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Set tasks to repeat on a schedule. Get a reminder when a task is due. Undo any change you didn&apos;t mean.
            </p>
          </div>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-5 py-8 text-sm text-muted sm:px-8">
        Your tasks belong to your account and nobody else&apos;s.
      </footer>
    </div>
  );
}
