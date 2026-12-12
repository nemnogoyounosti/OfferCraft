export const CURRENCIES = [
  { code: "RUB", symbol: "₽", label: "₽ RUB", defaultRate: 2500 },
  { code: "USD", symbol: "$", label: "$ USD", defaultRate: 35 },
  { code: "EUR", symbol: "€", label: "€ EUR", defaultRate: 32 },
];

export const PROJECT_TYPES = [
  "Лендинг / промо-сайт",
  "Корпоративный сайт",
  "Интернет-магазин",
  "Веб-приложение / сервис",
  "Telegram-бот / AI-автоматизация",
  "Вёрстка по макету Figma",
];

export const TONES = [
  { value: "business", label: "Деловой и чёткий" },
  { value: "friendly", label: "Дружелюбный и живой" },
  { value: "premium", label: "Премиальный / агентский" },
];

export const PRESETS = [
  {
    id: "landing",
    label: "Лендинг для студии",
    projectType: "Лендинг / промо-сайт",
    currency: "RUB",
    hourlyRate: 2500,
    tone: "premium",
    task: "Нужен современный адаптивный лендинг для архитектурной студии в Москве. 7-8 экранов: главный экран с квизом расчёта стоимости, портфолио с фильтрами по типам объектов, этапы работы, отзывы клиентов, блок команды и форма заявки с отправкой в Telegram. Дизайн нужен с нуля, важна быстрая загрузка (90+ PageSpeed) и базовая SEO-оптимизация. Срок — до 3 недель.",
  },
  {
    id: "shop",
    label: "Интернет-магазин",
    projectType: "Интернет-магазин",
    currency: "RUB",
    hourlyRate: 3000,
    tone: "business",
    task: "Требуется интернет-магазин авторской керамики на ~300 товаров. Нужны каталог с фильтрами (цвет, размер, цена), карточка товара с галереей, корзина, оформление заказа с онлайн-оплатой и расчётом доставки СДЭК, а также удобная админ-панель для менеджера. Мобильная версия в приоритете — 80% трафика идёт из соцсетей.",
  },
  {
    id: "ai-bot",
    label: "AI-бот + автоматизация",
    projectType: "Telegram-бот / AI-автоматизация",
    currency: "USD",
    hourlyRate: 40,
    tone: "friendly",
    task: "Для онлайн-школы нужен Telegram-бот с AI-консультантом на базе FAQ и программ курсов. Бот должен отвечать на вопросы учеников 24/7, собирать контакты заинтересованных лидов, определять подходящий тариф и автоматически сохранять заявку в Google Sheets + отправлять уведомление менеджеру в рабочий чат.",
  },
];

export function getCurrencySymbol(code) {
  const found = CURRENCIES.find((c) => c.code === code);
  return found ? found.symbol : "₽";
}

export function formatMoney(amount, currencyCode = "RUB") {
  const safeAmount = Number.isFinite(Number(amount)) ? Math.max(0, Math.round(Number(amount))) : 0;
  const formatted = safeAmount.toLocaleString("ru-RU");
  const symbol = getCurrencySymbol(currencyCode);
  return currencyCode === "RUB" ? `${formatted} ${symbol}` : `${symbol}${formatted}`;
}

export function formatDateRu(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function addDays(dateInput, days) {
  const d = new Date(dateInput);
  d.setDate(d.getDate() + days);
  return d;
}

export function generateProposalNumber(existingCount = 0) {
  const now = new Date();
  const year = now.getFullYear();
  const seq = String(existingCount + 1).padStart(3, "0");
  return `КП-${year}-${seq}`;
}

export function calculateTotals(stages = []) {
  let totalHours = 0;
  let totalPrice = 0;

  for (const stage of stages) {
    const h = Number(stage.hours);
    const p = Number(stage.price);
    if (Number.isFinite(h) && h > 0) totalHours += h;
    if (Number.isFinite(p) && p > 0) totalPrice += p;
  }

  // Рабочий день = 6 эффективных продуктовых часов (учёт коммуникаций и ревью)
  const workingDays = Math.max(1, Math.ceil(totalHours / 6));

  return {
    totalHours: Math.round(totalHours * 10) / 10,
    totalPrice: Math.round(totalPrice),
    workingDays,
  };
}

export function proposalToMarkdown(proposal) {
  const { totalHours, totalPrice, workingDays } = calculateTotals(proposal.stages);
  const currency = proposal.currency || "RUB";

  const stagesMd = (proposal.stages || [])
    .map(
      (s, i) =>
        `${i + 1}. **${s.title}** — ${s.hours} ч · ${formatMoney(s.price, currency)}\n   ${s.description}`
    )
    .join("\n\n");

  const stackMd = (proposal.techStack || []).join(", ");

  return [
    `# ${proposal.title}`,
    `**Номер:** ${proposal.proposalNumber} | **Дата:** ${proposal.createdDate} | **Действительно до:** ${proposal.validUntil}`,
    proposal.senderName ? `**Исполнитель:** ${proposal.senderName}` : null,
    "",
    `## Понимание задачи и решение`,
    proposal.summary,
    "",
    `## Этапы работ и смета`,
    stagesMd,
    "",
    `**Итого:** ${formatMoney(totalPrice, currency)} · ${totalHours} ч · ориентировочно ${workingDays} раб. дн.`,
    "",
    stackMd ? `## Рекомендуемый стек\n${stackMd}\n` : null,
    `## Условия оплаты и гарантии`,
    `- **Оплата:** ${proposal.paymentTerms}`,
    `- **Гарантии и поддержка:** ${proposal.guarantees}`,
    "",
    `## Сообщение для клиента`,
    proposal.clientMessage,
  ]
    .filter((line) => line !== null)
    .join("\n");
}
