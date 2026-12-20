import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HamroCheckout",
  description: "A simple social commerce checkout for Nepal",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
