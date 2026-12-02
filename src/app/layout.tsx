import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Atrito, revista pessoal",
  description: "Uma revista matinal pessoal de jornalismo, cultura e pensamento.",
  applicationName: "Atrito",
  manifest: "/manifest.webmanifest"
};
export const viewport: Viewport = { themeColor: "#f3eee5", width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
