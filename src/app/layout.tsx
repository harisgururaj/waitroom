import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { Toaster } from "@/components/ui/Toaster";

export const metadata: Metadata = {
  title: {
    default: "WaitRoom — Live Queue & Token OS",
    template: "%s · WaitRoom",
  },
  description:
    "Digital queue and token management for clinics, college offices, canteens, salons and service desks. QR join, live tracking, staff desk and lobby TV.",
  applicationName: "WaitRoom",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

// Applies the saved / system theme before first paint to avoid a flash.
const themeScript = `(function(){try{var t=localStorage.getItem('waitroom-theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh">
        <Script id="theme-script" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <Toaster>{children}</Toaster>
      </body>
    </html>
  );
}
