import type { Metadata } from "next";
import "./globals.css";
import Script from "next/script";

export const metadata: Metadata = {
  title: "Breathing Session",
  description: "Un timer personnel de respiration et de rétention.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body>
        <Script id="theme-init" strategy="beforeInteractive">
          {`
            try {
              const theme = localStorage.getItem("breathing-session:theme");
              document.documentElement.dataset.theme =
                theme === "dark" ? "dark" : "light";
            } catch (error) {}
          `}
        </Script>
        {children}
      </body>
    </html>
  );
}
