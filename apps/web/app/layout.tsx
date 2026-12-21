import type { Metadata, Viewport } from "next";
import "@lume/design-tokens/css";
import "@lume/ui/styles.css";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Lume — light, kept", template: "%s · Lume" },
  description: "A calm place to share photographs and short films. Built for the open web.",
  applicationName: "Lume",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Lume", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0C0B" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          // Restores the chosen scheme before paint; falls back to the OS preference.
          dangerouslySetInnerHTML={{
            __html: `try{var saved=localStorage.getItem("lume-theme");document.documentElement.dataset.theme=saved==="light"||saved==="dark"?saved:(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch(e){document.documentElement.dataset.theme=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}`,
          }}
        />
      </head>
      <body>
        <PwaRegister />
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
