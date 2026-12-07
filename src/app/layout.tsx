import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, Newsreader } from "next/font/google";

import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

// Two families with clearly different jobs: Newsreader sets titles and dates like a printed daybook;
// IBM Plex Sans runs the interface, with tabular figures for times, counts and progress.
const display = Newsreader({ subsets: ["latin"], variable: "--next-display", display: "swap" });
const body = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--next-body", display: "swap" });

export const metadata: Metadata = {
  title: { default: "To-Do", template: "%s | To-Do" },
  description: "A daybook for your tasks: type what you need to do, and see what is due.",
};

// Must match the --paper token in globals.css for each mode.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf0f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0e131a" },
  ],
};

// Runs before first paint so dark mode never flashes.
const themeScript = `(function(){try{var t=localStorage.getItem('todo-theme');var d=t==='dark'||((t===null||t==='system')&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${body.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
