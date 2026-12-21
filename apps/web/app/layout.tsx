import type { Metadata, Viewport } from "next";
import "@lume/design-tokens/css";
import "@lume/ui/styles.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Lume — light, kept", template: "%s · Lume" },
  description: "A calm place to share photographs and short films. Built for the open web.",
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
          // Sets the token scheme before paint so the first frame matches the OS preference.
          dangerouslySetInnerHTML={{
            __html: `document.documentElement.dataset.theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
