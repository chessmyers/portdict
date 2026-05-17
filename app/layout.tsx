import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "English-Portuguese Dictionary",
  description: "Search English and Portuguese words, lemmas, and translations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
