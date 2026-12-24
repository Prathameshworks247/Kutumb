import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kutumb",
  description: "Every voice, every language, one family call",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
