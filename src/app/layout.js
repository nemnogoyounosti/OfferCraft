import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata = {
  title: "OfferCraft AI — Генератор коммерческих предложений и смет",
  description:
    "Веб-приложение с AI для веб-разработчиков, дизайнеров и студий: мгновенный расчёт сметы, этапов, сроков и экспорт КП в PDF.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body className={inter.className}>{children}</body>
    </html>
  );
}
