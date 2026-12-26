import type { Metadata } from "next";
import Link from "next/link";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kutumb",
  description: "Every voice, every language, one family call",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <div aria-hidden className="glow chrome" />
        <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 p-5 pb-16 sm:p-8">
          <h1 className="chrome self-center font-display text-3xl tracking-tight"><Link href="/">Kutumb</Link></h1>
          {children}
        </main>
      </body>
    </html>
  );
}
