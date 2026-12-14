import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "DealSense — Don't just compare prices. Discover what you'll actually pay.",
  description:
    "AI-powered live gadget price comparison across Amazon, Flipkart, Croma, and Reliance Digital with verified bank-offer eligibility and transparent effective invoice pricing.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-[#F8F9FC] text-[#172033]">
        <Navbar />
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
