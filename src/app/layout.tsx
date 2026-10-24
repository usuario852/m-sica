import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./rx.css";
import { GeistSans } from "geist/font/sans";
import { currentUser } from "@/lib/session";
import ServiceWorker from "@/components/ServiceWorker";

const NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "musica";

export const metadata: Metadata = {
  title: { default: NAME, template: `%s · ${NAME}` },
  description: "Tus clubes privados de música: un álbum, todas las perspectivas.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: NAME, statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg?v=2", apple: "/apple-touch-icon.png?v=2" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, minimumScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0c0d10" }, { media: "(prefers-color-scheme: light)", color: "#f4f5f7" }] };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="es" data-theme={user?.theme ?? "system"} className={GeistSans.variable}>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
