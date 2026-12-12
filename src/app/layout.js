import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata = {
  title: "OfferCraft — AI-генератор коммерческих предложений и смет онлайн",
  description:
    "Создавайте профессиональные коммерческие предложения (КП) и сметы на разработку сайтов, ботов и веб-приложений за 10 секунд. Автоматический расчёт часов, стоимости, сроков и экспорт в PDF.",
  keywords: [
    "генератор коммерческих предложений",
    "составить КП онлайн",
    "смета на разработку сайта",
    "AI калькулятор стоимости проекта",
    "коммерческое предложение PDF",
    "OfferCraft",
  ],
  openGraph: {
    title: "OfferCraft — Генератор коммерческих предложений и смет",
    description:
      "Опишите задачу клиента — получите готовую смету с этапами, часами, стоимостью и экспортом в PDF.",
    type: "website",
    locale: "ru_RU",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body className={inter.className}>{children}</body>
    </html>
  );
}
