import type { Metadata } from "next";
import { YatraMateProvider } from "@/components/YatraMateProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "YatraMate — Responsive Travel Planner",
  description:
    "Free cross-device travel planner with local demo mode and optional Supabase cloud sync.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900">
        <YatraMateProvider>{children}</YatraMateProvider>
      </body>
    </html>
  );
}
