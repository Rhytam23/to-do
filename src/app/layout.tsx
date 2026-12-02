import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";

import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

// Two families with clearly different jobs: Newsreader for titles and dates, Instrument Sans for the interface.
const display = Newsreader({ subsets: ["latin"], variable: "--next-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--next-body", display: "swap" });

export const metadata: Metadata = {
  title: { default: "To-Do", template: "%s · To-Do" },
  description: "A fast, minimal task manager.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1311" },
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
