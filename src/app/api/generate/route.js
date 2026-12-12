import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: "Короткий убедительный заголовок коммерческого предложения (до 80 символов)",
    },
    summary: {
      type: Type.STRING,
      description: "2-3 предложения: чёткое понимание бизнес-задачи клиента и предлагаемое решение",
    },
    stages: {
      type: Type.ARRAY,
      description: "От 4 до 7 логичных этапов реализации проекта (последний 1 этап можно сделать рекомендуемой дополнительной опцией)",
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: "Название этапа" },
          description: { type: Type.STRING, description: "Что конкретно получает клиент на этом этапе (1-2 предложения)" },
          hours: { type: Type.NUMBER, description: "Оценка трудозатрат в часах (целое положительное число)" },
          isOptional: {
            type: Type.BOOLEAN,
            description: "false для обязательных этапов базовой сметы, true только для 1 необязательного доп. этапа (например, расширенное SEO, развитие или аналитика)",
          },
        },
        required: ["title", "description", "hours", "isOptional"],
      },
    },
    techStack: {
      type: Type.ARRAY,
      description: "4-7 конкретных технологий/инструментов для реализации",
      items: { type: Type.STRING },
    },
    paymentTerms: {
      type: Type.STRING,
      description: "Условия оплаты (например, 50% предоплата, 50% после сдачи и тестирования)",
    },
    guarantees: {
      type: Type.STRING,
      description: "Гарантии, сроки бесплатной поддержки после запуска, передача исходников",
    },
    clientMessage: {
      type: Type.STRING,
      description: "Готовое короткое сопроводительное сообщение для отправки клиенту в Telegram или на почту (3-5 предложений)",
    },
  },
  required: ["title", "summary", "stages", "techStack", "paymentTerms", "guarantees", "clientMessage"],
};

const TONE_MAP = {
  business: "деловой, структурный, конкретный, без воды и клише",
  friendly: "дружелюбный, живой, партнёрский, с фокусом на пользу для клиента",
  premium: "премиальный, уверенный, уровня сильной digital-студии",
};

function buildPrompt({ task, projectType, currency, hourlyRate, tone, senderName, clientName }) {
  const toneDesc = TONE_MAP[tone] || TONE_MAP.business;
  return `Ты — опытный руководитель digital-проектов и веб-разработчик.
Составь профессиональное, реалистичное коммерческое предложение (КП) и смету на русском языке.

Входные данные:
- Тип проекта: ${projectType}
- Задача клиента: ${task}
- Валюта расчёта: ${currency}
- Базовая часовая ставка исполнителя: ${hourlyRate} ${currency}/час
- Тон общения: ${toneDesc}
${clientName ? `- Заказчик (компания или имя клиента): ${clientName}` : ""}
${senderName ? `- Исполнитель / студия: ${senderName}` : ""}

Требования:
1. Разбей работу на 5–7 понятных клиенту этапов (аналитика/прототип, дизайн, вёрстка и фронтенд, бэкенд/интеграции, тестирование и запуск).
2. Основные этапы пометь isOptional: false. Ровно 1 последний этап сделай полезным дополнительным расширением (isOptional: true), которое клиент может включить по желанию.
3. Оценка в часах должна быть реалистичной для описанной задачи (целые числа >= 1).
4. В clientMessage напиши готовый текст для отправки клиенту в мессенджер (без квадратных скобок и плейсхолдеров, сразу готово к копированию).
5. Верни строго валидный JSON по заданной схеме.`;
}

async function generateWithFallback(ai, preferredModel, prompt) {
  const candidates = [
    preferredModel,
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
  ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

  let lastError = null;

  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.5,
        },
      });

      if (response?.text) {
        return { text: response.text, modelUsed: model };
      }
    } catch (err) {
      lastError = err;
      const status = err?.status || err?.code;
      if (status === 404 || status === 503 || String(err?.message || "").includes("not found")) {
        continue;
      }
      throw err;
    }
  }

  throw lastError || new Error("Не удалось получить ответ от Gemini API");
}

export async function POST(request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Не настроен GEMINI_API_KEY на сервере. Добавьте ключ в .env.local или переменные Vercel." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const task = String(body?.task || "").trim();
    const projectType = String(body?.projectType || "Веб-проект").trim();
    const currency = ["RUB", "USD", "EUR"].includes(body?.currency) ? body.currency : "RUB";
    const hourlyRate = Number(body?.hourlyRate);
    const safeRate = Number.isFinite(hourlyRate) && hourlyRate > 0 ? Math.min(hourlyRate, 1000000) : 2500;
    const tone = String(body?.tone || "business");
    const senderName = String(body?.senderName || "").trim().slice(0, 80);
    const clientName = String(body?.clientName || "").trim().slice(0, 80);

    if (task.length < 15) {
      return NextResponse.json(
        { error: "Опишите задачу чуть подробнее (минимум 15 символов), чтобы рассчитать точную смету." },
        { status: 400 }
      );
    }

    if (task.length > 4000) {
      return NextResponse.json(
        { error: "Описание задачи слишком длинное (максимум 4000 символов)." },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const prompt = buildPrompt({
      task,
      projectType,
      currency,
      hourlyRate: safeRate,
      tone,
      senderName,
      clientName,
    });
    const preferredModel = process.env.GEMINI_MODEL || "gemini-3.8-flash";

    const { text, modelUsed } = await generateWithFallback(ai, preferredModel, prompt);

    const parsed = JSON.parse(text);
    const rawStages = Array.isArray(parsed.stages) ? parsed.stages : [];

    const stages = rawStages.map((stage, idx) => {
      const hours = Math.max(1, Math.round(Number(stage?.hours) || 4));
      // Гарантируем, что минимум первый этап всегда включён
      const isOptional = idx > 0 && Boolean(stage?.isOptional);
      return {
        id: `stage-${Date.now()}-${idx}`,
        title: String(stage?.title || `Этап ${idx + 1}`).trim(),
        description: String(stage?.description || "").trim(),
        hours,
        price: Math.round(hours * safeRate),
        included: !isOptional,
      };
    });

    if (stages.length === 0) {
      return NextResponse.json(
        { error: "Не удалось сформировать этапы сметы. Уточните описание задачи и попробуйте снова." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      title: String(parsed.title || `Коммерческое предложение: ${projectType}`).trim(),
      summary: String(parsed.summary || "").trim(),
      stages,
      techStack: Array.isArray(parsed.techStack)
        ? parsed.techStack.map((t) => String(t).trim()).filter(Boolean).slice(0, 10)
        : [],
      paymentTerms: String(parsed.paymentTerms || "50% предоплата до старта, 50% после приёмки работ.").trim(),
      guarantees: String(
        parsed.guarantees || "14 дней бесплатной технической поддержки после запуска и передача всех исходников."
      ).trim(),
      clientMessage: String(parsed.clientMessage || "").trim(),
      currency,
      hourlyRate: safeRate,
      projectType,
      senderName,
      clientName,
      discountPercent: 0,
      taxPercent: 0,
      modelUsed,
    });
  } catch (err) {
    console.error("[/api/generate] error:", err);
    const msg = String(err?.message || "");
    const status = err?.status || err?.code;

    if (status === 429 || msg.includes("429") || msg.toLowerCase().includes("quota")) {
      return NextResponse.json(
        { error: "Превышен лимит запросов к Gemini API. Подождите 30–60 секунд и повторите попытку." },
        { status: 429 }
      );
    }

    if (status === 401 || status === 403 || msg.includes("API key")) {
      return NextResponse.json(
        { error: "Ошибка авторизации Gemini API. Проверьте ключ GEMINI_API_KEY в .env.local." },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { error: "Не удалось собрать КП. Проверьте соединение и попробуйте ещё раз через пару секунд." },
      { status: 500 }
    );
  }
}
