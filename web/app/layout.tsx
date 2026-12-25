import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kutumb",
  description: "Every voice, every language, one family call",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 p-6">
          <h1 className="text-2xl font-semibold">Kutumb</h1>
          {children}
        </main>
      </body>
    </html>
  );
}
