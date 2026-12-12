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

export const TAX_PRESETS = [
  { value: 0, label: "Без налога (0%)" },
  { value: 5, label: "УСН НДС (+5%)" },
  { value: 6, label: "ИП / СМЗ (+6%)" },
  { value: 22, label: "НДС РФ (+22%)" },
];

/**
 * Генератор уникальных гармоничных цветов по золотому углу (137.508°) —
 * цвета не повторяются даже при десятках добавленных этапов.
 */
export function getStageColor(index = 0) {
  const idx = Math.max(0, Number(index) || 0);
  const hue = Math.round(((218 + idx * 137.508) % 360) * 10) / 10;
  const sat = 62 + (idx % 3) * 5;
  const light = 44 + (idx % 2) * 8;
  return `hsl(${hue} ${sat}% ${light}%)`;
}

export const PRESETS = [
  {
    id: "landing",
    label: "Лендинг для архбюро",
    clientName: "Архитектурное бюро Forma",
    projectType: "Лендинг / промо-сайт",
    currency: "RUB",
    hourlyRate: 2500,
    tone: "premium",
    task: "Нужен современный адаптивный лендинг для архитектурной студии в Москве. 7-8 экранов: главный экран с квизом расчёта стоимости, портфолио с фильтрами по типам объектов, этапы работы, отзывы клиентов, блок команды и форма заявки с отправкой в Telegram. Дизайн нужен с нуля, важна быстрая загрузка (90+ PageSpeed) и базовая SEO-оптимизация. Срок — до 3 недель.",
  },
  {
    id: "shop",
    label: "Магазин керамики",
    clientName: "Мастерская Clay & Home",
    projectType: "Интернет-магазин",
    currency: "RUB",
    hourlyRate: 3000,
    tone: "business",
    task: "Требуется интернет-магазин авторской керамики на ~300 товаров. Нужны каталог с фильтрами (цвет, размер, цена), карточка товара с галереей, корзина, оформление заказа с онлайн-оплатой и расчётом доставки СДЭК, а также удобная админ-панель для менеджера. Мобильная версия в приоритете — 80% трафика идёт из соцсетей.",
  },
  {
    id: "ai-bot",
    label: "AI-бот для школы",
    clientName: "Онлайн-школа EdSpark",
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
  const formatted = new Intl.NumberFormat("ru-RU").format(safeAmount);
  const symbol = getCurrencySymbol(currencyCode);
  return currencyCode === "RUB" ? `${formatted}\u00A0${symbol}` : `${symbol}${formatted}`;
}

export function formatDateRu(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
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

/**
 * Мягкая миграция старых КП из localStorage к формату v2
 */
export function normalizeProposal(raw) {
  if (!raw || typeof raw !== "object") return null;
  const stages = Array.isArray(raw.stages)
    ? raw.stages.map((s, idx) => ({
        id: s?.id || `stage-migrated-${idx}`,
        title: String(s?.title || `Этап ${idx + 1}`),
        description: String(s?.description || ""),
        hours: Math.max(0, Number(s?.hours) || 0),
        price: Math.max(0, Math.round(Number(s?.price) || 0)),
        included: s?.included !== false,
      }))
    : [];

  return {
    ...raw,
    clientName: String(raw.clientName || ""),
    senderName: String(raw.senderName || ""),
    discountPercent: Math.min(100, Math.max(0, Number(raw.discountPercent) || 0)),
    taxPercent: Math.min(100, Math.max(0, Number(raw.taxPercent) || 0)),
    stages,
  };
}

export function calculateTotals(stages = [], options = {}) {
  const discountPercent = Math.min(100, Math.max(0, Number(options.discountPercent) || 0));
  const taxPercent = Math.min(100, Math.max(0, Number(options.taxPercent) || 0));

  let totalHours = 0;
  let subtotalPrice = 0;
  let optionalPrice = 0;
  let optionalCount = 0;

  for (const stage of stages) {
    const h = Number(stage?.hours);
    const p = Number(stage?.price);
    const safeH = Number.isFinite(h) && h > 0 ? h : 0;
    const safeP = Number.isFinite(p) && p > 0 ? p : 0;

    if (stage?.included === false) {
      optionalCount += 1;
      optionalPrice += safeP;
    } else {
      totalHours += safeH;
      subtotalPrice += safeP;
    }
  }

  const roundedSubtotal = Math.round(subtotalPrice);
  const discountAmount = Math.round(roundedSubtotal * (discountPercent / 100));
  const afterDiscount = Math.max(0, roundedSubtotal - discountAmount);
  const taxAmount = Math.round(afterDiscount * (taxPercent / 100));
  const totalPrice = afterDiscount + taxAmount;

  // Рабочий день = 6 продуктовых часов (если выбрано хотя бы > 0 часов)
  const workingDays = totalHours > 0 ? Math.max(1, Math.ceil(totalHours / 6)) : 0;

  return {
    totalHours: Math.round(totalHours * 10) / 10,
    subtotalPrice: roundedSubtotal,
    discountPercent,
    discountAmount,
    taxPercent,
    taxAmount,
    totalPrice,
    workingDays,
    optionalCount,
    optionalPrice: Math.round(optionalPrice),
  };
}

export function proposalToMarkdown(proposal) {
  const totals = calculateTotals(proposal.stages, {
    discountPercent: proposal.discountPercent,
    taxPercent: proposal.taxPercent,
  });
  const currency = proposal.currency || "RUB";

  const activeStages = (proposal.stages || []).filter((s) => s.included !== false);
  const optionalStages = (proposal.stages || []).filter((s) => s.included === false);

  const stagesMd = activeStages
    .map(
      (s, i) =>
        `${i + 1}. **${s.title}** — ${s.hours} ч · ${formatMoney(s.price, currency)}\n   ${s.description}`
    )
    .join("\n\n");

  const optionalMd =
    optionalStages.length > 0
      ? "\n### Дополнительные опции (по желанию)\n" +
        optionalStages
          .map((s) => `- **${s.title}** — ${s.hours} ч · ${formatMoney(s.price, currency)} (${s.description})`)
          .join("\n") +
        "\n"
      : null;

  const stackMd = (proposal.techStack || []).join(", ");

  const financeLines = [];
  if (totals.discountAmount > 0 || totals.taxAmount > 0) {
    financeLines.push(`- Подытог: ${formatMoney(totals.subtotalPrice, currency)}`);
    if (totals.discountAmount > 0) {
      financeLines.push(`- Скидка (${totals.discountPercent}%): −${formatMoney(totals.discountAmount, currency)}`);
    }
    if (totals.taxAmount > 0) {
      financeLines.push(`- Налог (+${totals.taxPercent}%): +${formatMoney(totals.taxAmount, currency)}`);
    }
  }
  financeLines.push(
    `**Итого к оплате:** ${formatMoney(totals.totalPrice, currency)} · ${totals.totalHours} ч · ~${totals.workingDays} раб. дн.`
  );

  return [
    `# ${proposal.title}`,
    `**Номер:** ${proposal.proposalNumber} | **Дата:** ${proposal.createdDate} | **Действительно до:** ${proposal.validUntil}`,
    proposal.clientName ? `**Заказчик:** ${proposal.clientName}` : null,
    proposal.senderName ? `**Исполнитель:** ${proposal.senderName}` : null,
    "",
    `## Понимание задачи и решение`,
    proposal.summary,
    "",
    `## Этапы работ и смета`,
    stagesMd,
    optionalMd,
    "",
    ...financeLines,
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
