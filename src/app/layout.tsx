import type { Metadata, Viewport } from "next";
import "./globals.css";
import { currentUser } from "@/lib/session";
import ServiceWorker from "@/components/ServiceWorker";

const NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "musica";

export const metadata: Metadata = {
  title: { default: NAME, template: `%s · ${NAME}` },
  description: "El club privado de escucha semanal: un álbum, cuatro perspectivas.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: NAME, statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, minimumScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0c0d10" }, { media: "(prefers-color-scheme: light)", color: "#f4f5f7" }] };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="es" data-theme={user?.theme ?? "dark"}>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
