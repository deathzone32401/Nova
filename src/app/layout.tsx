import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "NOVA AI",
  description: "NOVA AI: tu inteligencia artificial personal, potente, moderna y accesible.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#08080c",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get("nova_theme")?.value === "light" ? "light" : "dark";
  return (
    <html lang="es" className={theme === "light" ? "light" : "dark"}>
      <body className="min-h-dvh bg-bg text-fg antialiased">{children}</body>
    </html>
  );
}
