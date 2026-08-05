import type { Metadata } from "next";
import { Fraunces, Geist } from 'next/font/google'
import "./globals.css";
import SiteHeader from "@/components/layout/site-header";

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' })
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-serif' })

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.SITE_URL ??
      process.env.NEXT_PUBLIC_SITE_URL ??
      "http://localhost:3000",
  ),
  title: "English-Portuguese Dictionary",
  description: "Search English and Portuguese words, lemmas, and translations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`bg-background ${geist.variable} ${fraunces.variable}`}>
      <body className="font-sans antialiased">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
