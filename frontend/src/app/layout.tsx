import { AnimateUIProvider } from "@animate-ui/react/provider";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import { ParallaxBackground } from "@/components/parallax-background";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hermit Badges",
  description: "Generate framed badges from templates",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-neutral-950 text-neutral-100 antialiased">
        <RootProvider
          theme={{ enabled: false }}
          search={{
            options: { api: "/next-api/search" },
          }}
        >
          <ParallaxBackground />
          <AnimateUIProvider>{children}</AnimateUIProvider>
        </RootProvider>
      </body>
    </html>
  );
}
