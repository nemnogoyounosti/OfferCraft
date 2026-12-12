import { Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  weight: ["500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F4F3" },
    { media: "(prefers-color-scheme: dark)", color: "#0C0F11" },
  ],
};

export const metadata = {
  title: "OfferCraft — AI-генератор коммерческих предложений и смет онлайн",
  description:
    "Создавайте профессиональные коммерческие предложения (КП) и интерактивные сметы на разработку сайтов, ботов и веб-приложений за 10 секунд. Расчёт часов, опций, налогов и экспорт в PDF.",
  keywords: [
    "генератор коммерческих предложений",
    "составить КП онлайн",
    "смета на разработку сайта",
    "AI калькулятор стоимости проекта",
    "коммерческое предложение PDF",
    "OfferCraft",
  ],
  openGraph: {
    title: "OfferCraft — Интерактивные коммерческие предложения и сметы",
    description:
      "Опишите задачу клиента — получите интерактивную смету с этапами, опциями, шкалой бюджета и экспортом в PDF.",
    type: "website",
    locale: "ru_RU",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru" className={`${manrope.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
