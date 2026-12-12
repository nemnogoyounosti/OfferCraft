"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  CURRENCIES,
  PROJECT_TYPES,
  TONES,
  TAX_PRESETS,
  PRESETS,
  getStageColor,
  formatMoney,
  formatDateRu,
  addDays,
  generateProposalNumber,
  normalizeProposal,
  calculateTotals,
  proposalToMarkdown,
} from "@/lib/presets";
import {
  IconLogo,
  IconSpark,
  IconBolt,
  IconHistory,
  IconSun,
  IconMoon,
  IconCopy,
  IconCheck,
  IconPrint,
  IconEdit,
  IconEye,
  IconPlus,
  IconClose,
  IconChevron,
} from "@/components/Icons";

const STORAGE_HISTORY_KEY = "offercraft_history_v1";
const STORAGE_SENDER_KEY = "offercraft_sender_v1";
const STORAGE_THEME_KEY = "offercraft_theme_v1";

/**
 * Плавный Count-up пересчёт чисел (канон awesome-ai-motion: power2/cubic-out, 420ms)
 */
function useAnimatedNumber(target, duration = 420) {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const end = Number(target) || 0;
    const start = Number(currentRef.current) || 0;
    if (start === end) {
      setDisplay(end);
      return;
    }

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      currentRef.current = end;
      setDisplay(end);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = start + (end - start) * eased;
      currentRef.current = val;
      setDisplay(val);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = end;
        setDisplay(end);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  return display;
}

function AutoTextarea({ value, onChange, className = "", placeholder = "", ...props }) {
  const ref = useRef(null);

  const adjustHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  useEffect(() => {
    window.addEventListener("resize", adjustHeight);
    return () => window.removeEventListener("resize", adjustHeight);
  }, [adjustHeight]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`auto-textarea ${className}`.trim()}
      {...props}
    />
  );
}

export default function OfferCraftApp() {
  // Настройки формы брифа
  const [task, setTask] = useState("");
  const [clientName, setClientName] = useState("");
  const [projectType, setProjectType] = useState(PROJECT_TYPES[0]);
  const [currency, setCurrency] = useState("RUB");
  const [hourlyRate, setHourlyRate] = useState(2500);
  const [tone, setTone] = useState("business");
  const [senderName, setSenderName] = useState("");

  // Состояние документа и режимов
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState(null);
  const [briefCollapsed, setBriefCollapsed] = useState(false);
  const [viewMode, setViewMode] = useState("edit"); // "edit" | "client"
  const [hoveredStageId, setHoveredStageId] = useState(null);

  // История, подтверждение удаления, тема, тосты и статус копирования
  const [history, setHistory] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [theme, setTheme] = useState("light");
  const [toast, setToast] = useState("");
  const [copiedTarget, setCopiedTarget] = useState(""); // "md" | "msg" | ""

  const taskInputRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? "" : prev));
    }, 2600);
  }, []);

  // Загрузка и миграция данных из localStorage
  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) {
          const migrated = parsed.map(normalizeProposal).filter(Boolean);
          setHistory(migrated);
          if (migrated.length > 0) {
            setProposal(migrated[0]);
            setBriefCollapsed(true);
          }
        }
      }
      const savedSender = localStorage.getItem(STORAGE_SENDER_KEY);
      if (savedSender) setSenderName(savedSender);

      const savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      }
    } catch {
      // Игнорируем повреждённый localStorage
    }
  }, []);

  // Закрытие ящика истории по Escape
  useEffect(() => {
    if (!historyOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setHistoryOpen(false);
        setConfirmClear(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historyOpen]);

  const persistHistory = useCallback((nextHistory) => {
    setHistory(nextHistory);
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(nextHistory.slice(0, 25)));
    } catch {}
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, next);
    } catch {}
  };

  const handleSenderChange = (val) => {
    setSenderName(val);
    try {
      localStorage.setItem(STORAGE_SENDER_KEY, val);
    } catch {}
  };

  const handleCurrencyChange = (nextCode) => {
    setCurrency(nextCode);
    const found = CURRENCIES.find((c) => c.code === nextCode);
    if (found) setHourlyRate(found.defaultRate);
  };

  const applyPreset = (preset) => {
    setTask(preset.task);
    setClientName(preset.clientName || "");
    setProjectType(preset.projectType);
    setCurrency(preset.currency);
    setHourlyRate(preset.hourlyRate);
    setTone(preset.tone);
    setBriefCollapsed(false);
    setViewMode("edit");
    setError("");
    showToast(`Подставлен пример: ${preset.label}`);
  };

  const updateActiveProposal = (updater) => {
    setProposal((prev) => {
      if (!prev) return prev;
      const updated = typeof updater === "function" ? updater(prev) : updater;
      const nextHistory = history.map((item) => (item.id === updated.id ? updated : item));
      persistHistory(nextHistory);
      return updated;
    });
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError("");

    const trimmed = task.trim();
    if (trimmed.length < 15) {
      setError("Опишите задачу чуть подробнее (минимум 15 символов) или выберите готовый пример выше.");
      taskInputRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: trimmed,
          clientName: clientName.trim(),
          projectType,
          currency,
          hourlyRate: Number(hourlyRate) || 2500,
          tone,
          senderName: senderName.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Не удалось сформировать КП. Попробуйте ещё раз.");
        return;
      }

      const now = new Date();
      const newProposal = normalizeProposal({
        ...data,
        id: `kp-${Date.now()}`,
        proposalNumber: generateProposalNumber(history.length),
        createdAt: now.toISOString(),
        createdDate: formatDateRu(now),
        validUntil: formatDateRu(addDays(now, 14)),
      });

      setProposal(newProposal);
      setBriefCollapsed(true);
      setViewMode("edit");
      persistHistory([newProposal, ...history]);
      showToast("Коммерческое предложение собрано");
    } catch {
      setError("Сетевая ошибка. Проверьте подключение к интернету и повторите попытку.");
    } finally {
      setLoading(false);
    }
  };

  // Операции со строками сметы
  const handleStageChange = (stageId, field, value) => {
    updateActiveProposal((prev) => {
      const rate = Number(prev.hourlyRate) || 2500;
      const nextStages = prev.stages.map((s) => {
        if (s.id !== stageId) return s;
        if (field === "hours") {
          const numHours = Math.max(0, Number(value) || 0);
          return {
            ...s,
            hours: numHours,
            price: Math.round(numHours * rate),
          };
        }
        if (field === "price") {
          const numPrice = Math.max(0, Number(value) || 0);
          return { ...s, price: numPrice };
        }
        return { ...s, [field]: value };
      });
      return { ...prev, stages: nextStages };
    });
  };

  const handleToggleStageIncluded = (stageId) => {
    updateActiveProposal((prev) => ({
      ...prev,
      stages: prev.stages.map((s) =>
        s.id === stageId ? { ...s, included: s.included === false } : s
      ),
    }));
  };

  const handleAddStage = () => {
    updateActiveProposal((prev) => {
      const rate = Number(prev.hourlyRate) || 2500;
      const newStage = {
        id: `stage-${Date.now()}`,
        title: "Дополнительный этап",
        description: "Описание состава работ и результата для клиента",
        hours: 4,
        price: Math.round(4 * rate),
        included: true,
      };
      return { ...prev, stages: [...prev.stages, newStage] };
    });
  };

  const handleDeleteStage = (stageId) => {
    updateActiveProposal((prev) => ({
      ...prev,
      stages: prev.stages.filter((s) => s.id !== stageId),
    }));
  };

  // История
  const handleDeleteHistoryItem = (id) => {
    const next = history.filter((item) => item.id !== id);
    persistHistory(next);
    if (proposal?.id === id) {
      setProposal(next[0] || null);
      if (next.length === 0) setBriefCollapsed(false);
    }
  };

  const handleClearHistory = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3500);
      return;
    }
    persistHistory([]);
    setProposal(null);
    setBriefCollapsed(false);
    setConfirmClear(false);
    setHistoryOpen(false);
    showToast("История предложений очищена");
  };

  // Копирование и PDF
  const markCopied = (key) => {
    setCopiedTarget(key);
    setTimeout(() => {
      setCopiedTarget((prev) => (prev === key ? "" : prev));
    }, 2000);
  };

  const handleCopyMarkdown = async () => {
    if (!proposal) return;
    try {
      await navigator.clipboard.writeText(proposalToMarkdown(proposal));
      markCopied("md");
      showToast("КП скопировано в Markdown");
    } catch {
      showToast("Не удалось скопировать текст");
    }
  };

  const handleCopyClientMessage = async () => {
    if (!proposal?.clientMessage) return;
    try {
      await navigator.clipboard.writeText(proposal.clientMessage);
      markCopied("msg");
      showToast("Сообщение для клиента скопировано");
    } catch {
      showToast("Не удалось скопировать сообщение");
    }
  };

  const handleExportPdf = () => {
    window.print();
  };

  const totals = proposal
    ? calculateTotals(proposal.stages, {
        discountPercent: proposal.discountPercent,
        taxPercent: proposal.taxPercent,
      })
    : null;

  const animatedPrice = useAnimatedNumber(totals ? totals.totalPrice : 0);
  const animatedHours = useAnimatedNumber(totals ? totals.totalHours : 0);
  const animatedDays = useAnimatedNumber(totals ? totals.workingDays : 0);

  const isClientView = viewMode === "client";

  // Данные для интерактивной шкалы структуры бюджета (уникальный цвет на каждый этап)
  const activeStagesWithColor = proposal
    ? proposal.stages
        .map((s, idx) => ({
          ...s,
          color: getStageColor(idx),
        }))
        .filter((s) => s.included !== false && Number(s.price) > 0)
    : [];

  return (
    <>
      <header className="app-header no-print">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-logo">
              <IconLogo size={20} />
            </div>
            <div>
              <h1 className="brand-title" translate="no">
                OfferCraft
              </h1>
              <p className="brand-sub">Коммерческие предложения и сметы</p>
            </div>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setConfirmClear(false);
                setHistoryOpen(true);
              }}
              aria-label="Открыть историю предложений"
            >
              <IconHistory size={16} />
              <span>История</span>
              <span className="count-pill">{history.length}</span>
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Включить тёмную тему" : "Включить светлую тему"}
            >
              {theme === "light" ? <IconMoon size={16} /> : <IconSun size={16} />}
              <span className="hide-xs">{theme === "light" ? "Тёмная" : "Светлая"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="studio-flow">
        {/* Блок 1: Бриф проекта (скрывается в режиме «Превью клиента») */}
        {!isClientView && (
          <section className="card brief-card no-print">
            <div className="brief-head">
              <div>
                <h2 className="section-heading">
                  {briefCollapsed && proposal ? "Бриф проекта" : "Вводные по проекту клиента"}
                </h2>
                {briefCollapsed && proposal && (
                  <p className="empty-muted">
                    Разверните бриф, чтобы пересчитать смету под новые условия или выбрать пример
                  </p>
                )}
              </div>

              {proposal && (
                <button
                  type="button"
                  className="btn-secondary btn-left"
                  onClick={() => setBriefCollapsed((v) => !v)}
                  aria-expanded={!briefCollapsed}
                >
                  <IconChevron up={!briefCollapsed} size={15} />
                  <span>{briefCollapsed ? "Новый расчёт" : "Свернуть бриф"}</span>
                </button>
              )}
            </div>

            <div
              className={`brief-collapse ${briefCollapsed ? "collapsed" : "expanded"}`}
              inert={briefCollapsed || undefined}
            >
              <div className="brief-collapse-inner">
                <div className="brief-body">
                  <div className="presets-row" role="group" aria-label="Готовые примеры задач">
                    {PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="preset-chip"
                        onClick={() => applyPreset(p)}
                      >
                        <IconBolt size={13} />
                        <span>{p.label}</span>
                      </button>
                    ))}
                  </div>

                  <form className="form-stack" onSubmit={handleGenerate} noValidate>
                    <div className="field">
                      <div className="field-label-row">
                        <label htmlFor="task-input">Описание задачи</label>
                        <span className="char-counter mono">{task.length} / 4000</span>
                      </div>
                      <textarea
                        ref={taskInputRef}
                        id="task-input"
                        name="task"
                        className="textarea"
                        placeholder="Опишите задачу клиента: разделы, функционал, интеграции, желаемые сроки…"
                        value={task}
                        onChange={(e) => setTask(e.target.value)}
                        maxLength={4000}
                      />
                    </div>

                    <div className="brief-params-grid">
                      <div className="field">
                        <label htmlFor="client-input">Заказчик / компания</label>
                        <input
                          id="client-input"
                          name="clientName"
                          type="text"
                          autoComplete="off"
                          className="input"
                          placeholder="Например: Бюро Forma…"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          maxLength={80}
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="type-select">Тип проекта</label>
                        <select
                          id="type-select"
                          name="projectType"
                          className="select"
                          value={projectType}
                          onChange={(e) => setProjectType(e.target.value)}
                        >
                          {PROJECT_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label htmlFor="tone-select">Тон подачи</label>
                        <select
                          id="tone-select"
                          name="tone"
                          className="select"
                          value={tone}
                          onChange={(e) => setTone(e.target.value)}
                        >
                          {TONES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label htmlFor="currency-select">Валюта сметы</label>
                        <select
                          id="currency-select"
                          name="currency"
                          className="select"
                          value={currency}
                          onChange={(e) => handleCurrencyChange(e.target.value)}
                        >
                          {CURRENCIES.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label htmlFor="rate-input">Ставка в час</label>
                        <input
                          id="rate-input"
                          name="hourlyRate"
                          type="number"
                          inputMode="numeric"
                          min="1"
                          max="1000000"
                          className="input mono"
                          value={hourlyRate}
                          onChange={(e) => setHourlyRate(e.target.value)}
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="sender-input">Исполнитель / бренд</label>
                        <input
                          id="sender-input"
                          name="senderName"
                          type="text"
                          autoComplete="off"
                          className="input"
                          placeholder="Например: Евгений · Web Studio…"
                          value={senderName}
                          onChange={(e) => handleSenderChange(e.target.value)}
                          maxLength={80}
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="alert-error" role="alert" aria-live="polite">
                        {error}
                      </div>
                    )}

                    <div className="brief-submit-row">
                      <button type="submit" className="btn-primary" disabled={loading}>
                        {loading ? (
                          <>
                            <span className="spinner" aria-hidden="true" />
                            <span>Собираем смету…</span>
                          </>
                        ) : (
                          <>
                            <IconSpark size={16} />
                            <span>Собрать КП и смету</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Блок 2: Живой скелетон во время генерации */}
        {loading && (
          <section className="doc-sheet skeleton-sheet reveal-up" aria-busy="true" aria-live="polite">
            <div className="skeleton-line w-40" />
            <div className="skeleton-line w-75 h-lg" />
            <div className="kpi-grid" style={{ marginTop: 20 }}>
              <div className="skeleton-box" />
              <div className="skeleton-box" />
              <div className="skeleton-box" />
            </div>
            <div className="skeleton-line w-100 h-md" />
            <div className="skeleton-line w-85 h-md" />
            <div className="skeleton-line w-60 h-md" />
          </section>
        )}

        {/* Блок 3: Пустое состояние */}
        {!loading && !proposal && (
          <section className="empty-state reveal-up">
            <div className="empty-icon">
              <IconLogo size={26} />
            </div>
            <h2>Интерактивное коммерческое предложение за 10 секунд</h2>
            <p>
              Выберите пример выше или вставьте заметки со звонка с клиентом. Приложение разложит
              проект на этапы с опциями, построит структуру бюджета и подготовит чистый лист для
              отправки или сохранения в PDF.
            </p>
            <div className="steps-mini">
              <span className="step-pill">1. Вводные или готовый пресет</span>
              <span className="step-pill">2. Настройка этапов, опций и скидки</span>
              <span className="step-pill">3. Режим клиента и печать в PDF</span>
            </div>
          </section>
        )}

        {/* Блок 4: Документ КП */}
        {!loading && proposal && (
          <section className="preview-panel reveal-up">
            <div className="doc-toolbar no-print">
              {/* Скользящий переключатель Редактор / Глазами клиента */}
              <div className="segmented-control" role="tablist" aria-label="Режим просмотра документа">
                <span
                  className="segmented-thumb"
                  style={{
                    transform: isClientView ? "translateX(100%)" : "translateX(0%)",
                  }}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isClientView}
                  className={`segmented-btn ${!isClientView ? "active" : ""}`}
                  onClick={() => setViewMode("edit")}
                >
                  <IconEdit size={14} />
                  <span>Редактор</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isClientView}
                  className={`segmented-btn ${isClientView ? "active" : ""}`}
                  onClick={() => setViewMode("client")}
                >
                  <IconEye size={14} />
                  <span>Глазами клиента</span>
                </button>
              </div>

              <div className="doc-toolbar-group">
                <button type="button" className="btn-secondary btn-left" onClick={handleCopyMarkdown}>
                  {copiedTarget === "md" ? <IconCheck size={15} /> : <IconCopy size={15} />}
                  <span>{copiedTarget === "md" ? "Скопировано" : "В Markdown"}</span>
                </button>
                <button type="button" className="btn-accent-sm btn-left" onClick={handleExportPdf}>
                  <IconPrint size={15} />
                  <span>Сохранить PDF</span>
                </button>
              </div>
            </div>

            <article className={`doc-sheet ${isClientView ? "client-mode" : ""}`}>
              {/* Редакционная шапка документа (Swiss Contract Grid) */}
              <header className="doc-header">
                <div className="doc-passport-row">
                  <div className="doc-eyebrow">
                    <span>Коммерческое предложение</span>
                    <span className="doc-number mono">№&nbsp;{proposal.proposalNumber}</span>
                  </div>
                  <div className="doc-dates mono">
                    <span>Дата: {proposal.createdDate}</span>
                    <span className="doc-dates-sep" aria-hidden="true">/</span>
                    <span>Действует до: {proposal.validUntil}</span>
                  </div>
                </div>

                {isClientView ? (
                  <h2 className="doc-title-static">{proposal.title}</h2>
                ) : (
                  <AutoTextarea
                    className="doc-title-input"
                    value={proposal.title}
                    onChange={(e) =>
                      updateActiveProposal((prev) => ({ ...prev, title: e.target.value }))
                    }
                    aria-label="Заголовок коммерческого предложения"
                  />
                )}

                {/* Паспортная сетка сторон Заказчик / Исполнитель */}
                {(!isClientView || proposal.clientName || proposal.senderName) && (
                  <div className="parties-grid">
                    {(!isClientView || proposal.clientName) && (
                      <div className="party-cell">
                        <span className="party-label">Заказчик</span>
                        {isClientView ? (
                          <strong className="party-static">{proposal.clientName}</strong>
                        ) : (
                          <input
                            type="text"
                            className="party-input"
                            placeholder="Указать компанию или имя…"
                            value={proposal.clientName || ""}
                            onChange={(e) =>
                              updateActiveProposal((prev) => ({
                                ...prev,
                                clientName: e.target.value,
                              }))
                            }
                            aria-label="Заказчик"
                          />
                        )}
                      </div>
                    )}

                    {(!isClientView || proposal.senderName) && (
                      <div className="party-cell">
                        <span className="party-label">Исполнитель</span>
                        {isClientView ? (
                          <strong className="party-static">{proposal.senderName}</strong>
                        ) : (
                          <input
                            type="text"
                            className="party-input"
                            placeholder="Указать студию или автора…"
                            value={proposal.senderName || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              handleSenderChange(val);
                              updateActiveProposal((prev) => ({ ...prev, senderName: val }));
                            }}
                            aria-label="Исполнитель"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </header>

              {/* Открытая архитектурная линейка цифр (без шаблонных карточек) */}
              <div className="kpi-strip">
                <div className="kpi-cell lead">
                  <div className="kpi-label">Итоговый бюджет проекта</div>
                  <div className="kpi-value accent mono">
                    {formatMoney(animatedPrice, proposal.currency)}
                  </div>
                  {totals.optionalCount > 0 && (
                    <div className="kpi-sub">
                      доступно опций ещё на{" "}
                      <span className="mono">
                        {formatMoney(totals.optionalPrice, proposal.currency)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="kpi-cell">
                  <div className="kpi-label">Трудозатраты</div>
                  <div className="kpi-value mono">{Math.round(animatedHours * 10) / 10}&nbsp;ч</div>
                  <div className="kpi-sub">
                    базовая ставка{" "}
                    <span className="mono">
                      {formatMoney(proposal.hourlyRate, proposal.currency)}/ч
                    </span>
                  </div>
                </div>

                <div className="kpi-cell">
                  <div className="kpi-label">Срок реализации</div>
                  <div className="kpi-value mono">~{Math.round(animatedDays)}&nbsp;раб.&nbsp;дн.</div>
                  <div className="kpi-sub">темп 6 продуктовых часов в день</div>
                </div>
              </div>

              {/* Суть решения */}
              <div className="doc-section">
                <div className="doc-section-head">
                  <h3>Понимание задачи и решение</h3>
                </div>
                {isClientView ? (
                  <p className="static-prose">{proposal.summary}</p>
                ) : (
                  <AutoTextarea
                    className="editable-textarea"
                    value={proposal.summary}
                    onChange={(e) =>
                      updateActiveProposal((prev) => ({ ...prev, summary: e.target.value }))
                    }
                    aria-label="Понимание задачи и решение"
                  />
                )}
              </div>

              {/* Главный визуальный акцент: Структура бюджета (Bar-grow) + Интерактивная смета */}
              <div className="doc-section">
                <div className="doc-section-head">
                  <div>
                    <h3>Структура бюджета и этапы работ</h3>
                    <p className="section-hint no-print">
                      Переключайте этапы тумблером — итоговая стоимость и сроки пересчитаются мгновенно
                    </p>
                  </div>
                  {!isClientView && (
                    <button
                      type="button"
                      className="btn-secondary btn-left no-print"
                      onClick={handleAddStage}
                    >
                      <IconPlus size={14} />
                      <span>Добавить этап</span>
                    </button>
                  )}
                </div>

                {/* Визуальная шкала распределения бюджета */}
                {activeStagesWithColor.length > 0 && totals.subtotalPrice > 0 && (
                  <div className="budget-visual">
                    <div className="budget-bar" role="img" aria-label="Распределение бюджета по этапам">
                      {activeStagesWithColor.map((s) => {
                        const pct = Math.max(
                          2,
                          Math.round((Number(s.price) / totals.subtotalPrice) * 100)
                        );
                        const isDimmed = hoveredStageId && hoveredStageId !== s.id;
                        const isHighlighted = hoveredStageId === s.id;
                        return (
                          <div
                            key={s.id}
                            className={`budget-segment ${isDimmed ? "dimmed" : ""} ${
                              isHighlighted ? "highlighted" : ""
                            }`}
                            style={{
                              flexGrow: Number(s.price),
                              backgroundColor: s.color,
                            }}
                            title={`${s.title}: ${pct}% (${formatMoney(s.price, proposal.currency)})`}
                            onMouseEnter={() => setHoveredStageId(s.id)}
                            onMouseLeave={() => setHoveredStageId(null)}
                          />
                        );
                      })}
                    </div>

                    <div className="budget-legend">
                      {activeStagesWithColor.map((s) => {
                        const pct = Math.round((Number(s.price) / totals.subtotalPrice) * 100);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            className={`legend-chip ${hoveredStageId === s.id ? "active" : ""}`}
                            onMouseEnter={() => setHoveredStageId(s.id)}
                            onMouseLeave={() => setHoveredStageId(null)}
                            onClick={() => handleToggleStageIncluded(s.id)}
                          >
                            <span
                              className="legend-dot"
                              style={{ backgroundColor: s.color }}
                              aria-hidden="true"
                            />
                            <span className="legend-name">{s.title}</span>
                            <span className="legend-pct mono">{pct}%</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Смета этапов (десктопная таблица / мобильные карточки через CSS) */}
                <div className="stages-container">
                  <div className="stages-head">
                    <div className="sh-toggle">В смете</div>
                    <div className="sh-main">Этап и результат</div>
                    <div className="sh-hours">Часы</div>
                    <div className="sh-price">Стоимость</div>
                    {!isClientView && <div className="sh-del no-print" />}
                  </div>

                  <div className="stages-body">
                    {proposal.stages.map((stage, idx) => {
                      const included = stage.included !== false;
                      const stageColor = getStageColor(idx);
                      const isRowHovered = hoveredStageId === stage.id;

                      return (
                        <div
                          key={stage.id}
                          className={`stage-item stagger-item ${!included ? "is-optional" : ""} ${
                            isRowHovered ? "is-highlighted" : ""
                          }`}
                          style={{
                            "--stagger-delay": `${Math.min(idx * 45, 320)}ms`,
                            "--stage-color": stageColor,
                          }}
                          onMouseEnter={() => setHoveredStageId(stage.id)}
                          onMouseLeave={() => setHoveredStageId(null)}
                        >
                          <div className="sc-toggle">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={included}
                              aria-label={
                                included
                                  ? `Исключить этап «${stage.title}» в опции`
                                  : `Включить опцию «${stage.title}» в смету`
                              }
                              className={`stage-switch ${included ? "on" : "off"}`}
                              onClick={() => handleToggleStageIncluded(stage.id)}
                            >
                              <span className="stage-switch-knob" />
                            </button>
                            <span className="stage-num mono">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                          </div>

                          <div className="sc-main">
                            <div className="stage-title-wrap">
                              {isClientView ? (
                                <div className="stage-static-title">{stage.title}</div>
                              ) : (
                                <AutoTextarea
                                  className="cell-input bold"
                                  value={stage.title}
                                  onChange={(e) =>
                                    handleStageChange(stage.id, "title", e.target.value)
                                  }
                                  aria-label={`Название этапа ${idx + 1}`}
                                />
                              )}
                              {!included && <span className="optional-badge">Опция</span>}
                            </div>

                            {isClientView ? (
                              <div className="stage-static-desc">{stage.description}</div>
                            ) : (
                              <AutoTextarea
                                className="cell-input muted"
                                value={stage.description}
                                onChange={(e) =>
                                  handleStageChange(stage.id, "description", e.target.value)
                                }
                                aria-label={`Описание этапа ${idx + 1}`}
                              />
                            )}
                          </div>

                          <div className="sc-hours">
                            <span className="mobile-field-label">Часы</span>
                            {isClientView ? (
                              <span className="stage-static-num mono">{stage.hours}&nbsp;ч</span>
                            ) : (
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                step="1"
                                className="cell-input num mono"
                                value={stage.hours}
                                onChange={(e) =>
                                  handleStageChange(stage.id, "hours", e.target.value)
                                }
                                aria-label={`Часы этапа ${idx + 1}`}
                              />
                            )}
                          </div>

                          <div className="sc-price">
                            <span className="mobile-field-label">Стоимость</span>
                            {isClientView ? (
                              <span className="stage-static-num mono">
                                {formatMoney(stage.price, proposal.currency)}
                              </span>
                            ) : (
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                step="100"
                                className="cell-input num mono"
                                value={stage.price}
                                onChange={(e) =>
                                  handleStageChange(stage.id, "price", e.target.value)
                                }
                                aria-label={`Стоимость этапа ${idx + 1}`}
                              />
                            )}
                          </div>

                          {!isClientView && (
                            <div className="sc-del no-print">
                              <button
                                type="button"
                                className="btn-del-row"
                                aria-label={`Удалить этап «${stage.title}»`}
                                onClick={() => handleDeleteStage(stage.id)}
                              >
                                <IconClose size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Финансовый подвал: Скидка, Налог и Итог */}
                  <div className="stages-footer">
                    {!isClientView && (
                      <div className="adjustments-bar no-print">
                        <div className="adj-group">
                          <label htmlFor="discount-input">Скидка, %</label>
                          <input
                            id="discount-input"
                            type="number"
                            inputMode="numeric"
                            min="0"
                            max="100"
                            className="adj-input mono"
                            value={proposal.discountPercent || 0}
                            onChange={(e) =>
                              updateActiveProposal((prev) => ({
                                ...prev,
                                discountPercent: Math.min(
                                  100,
                                  Math.max(0, Number(e.target.value) || 0)
                                ),
                              }))
                            }
                          />
                        </div>

                        <div className="adj-group">
                          <label htmlFor="tax-custom-input" className="adj-label">
                            Налог, %:
                          </label>
                          <div className="tax-pills" role="group" aria-label="Ставка налога РФ">
                            {TAX_PRESETS.map((tp) => (
                              <button
                                key={tp.value}
                                type="button"
                                className={`tax-pill ${
                                  Number(proposal.taxPercent || 0) === tp.value ? "active" : ""
                                }`}
                                onClick={() =>
                                  updateActiveProposal((prev) => ({
                                    ...prev,
                                    taxPercent: tp.value,
                                  }))
                                }
                              >
                                {tp.label}
                              </button>
                            ))}
                          </div>
                          <input
                            id="tax-custom-input"
                            type="number"
                            inputMode="numeric"
                            min="0"
                            max="100"
                            className="adj-input mono"
                            aria-label="Своя ставка налога в процентах"
                            value={proposal.taxPercent || 0}
                            onChange={(e) =>
                              updateActiveProposal((prev) => ({
                                ...prev,
                                taxPercent: Math.min(
                                  100,
                                  Math.max(0, Number(e.target.value) || 0)
                                ),
                              }))
                            }
                          />
                        </div>
                      </div>
                    )}

                    <div className="totals-breakdown">
                      {(totals.discountAmount > 0 || totals.taxAmount > 0) && (
                        <>
                          <div className="totals-line muted">
                            <span>Сумма выбранных этапов</span>
                            <span className="mono">
                              {formatMoney(totals.subtotalPrice, proposal.currency)}
                            </span>
                          </div>
                          {totals.discountAmount > 0 && (
                            <div className="totals-line discount">
                              <span>Скидка ({totals.discountPercent}%)</span>
                              <span className="mono">
                                −{formatMoney(totals.discountAmount, proposal.currency)}
                              </span>
                            </div>
                          )}
                          {totals.taxAmount > 0 && (
                            <div className="totals-line muted">
                              <span>Налог (+{totals.taxPercent}%)</span>
                              <span className="mono">
                                +{formatMoney(totals.taxAmount, proposal.currency)}
                              </span>
                            </div>
                          )}
                        </>
                      )}

                      <div className="totals-line grand">
                        <span>Итого по смете ({totals.totalHours}&nbsp;ч)</span>
                        <span className="mono">
                          {formatMoney(animatedPrice, proposal.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Технологический стек */}
              {proposal.techStack?.length > 0 && (
                <div className="doc-section">
                  <div className="doc-section-head">
                    <h3>Рекомендуемый технологический стек</h3>
                  </div>
                  <div className="tags-list">
                    {proposal.techStack.map((tech, i) => (
                      <span
                        key={`${tech}-${i}`}
                        className="tech-tag stagger-item"
                        style={{ "--stagger-delay": `${Math.min(i * 35, 240)}ms` }}
                        translate="no"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Условия и гарантии */}
              <div className="doc-section">
                <div className="terms-grid">
                  <div className="term-box">
                    <h4>Порядок оплаты</h4>
                    {isClientView ? (
                      <p className="static-prose">{proposal.paymentTerms}</p>
                    ) : (
                      <AutoTextarea
                        className="editable-textarea"
                        value={proposal.paymentTerms}
                        onChange={(e) =>
                          updateActiveProposal((prev) => ({
                            ...prev,
                            paymentTerms: e.target.value,
                          }))
                        }
                        aria-label="Порядок оплаты"
                      />
                    )}
                  </div>

                  <div className="term-box">
                    <h4>Гарантии и передача</h4>
                    {isClientView ? (
                      <p className="static-prose">{proposal.guarantees}</p>
                    ) : (
                      <AutoTextarea
                        className="editable-textarea"
                        value={proposal.guarantees}
                        onChange={(e) =>
                          updateActiveProposal((prev) => ({
                            ...prev,
                            guarantees: e.target.value,
                          }))
                        }
                        aria-label="Гарантии и передача"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Сопроводительное сообщение (только в режиме редактора) */}
              {!isClientView && (
                <div className="doc-section no-print" style={{ marginBottom: 0 }}>
                  <div className="message-box">
                    <div className="doc-section-head">
                      <h3>Сопроводительное сообщение для мессенджера</h3>
                      <button
                        type="button"
                        className="btn-secondary btn-left"
                        onClick={handleCopyClientMessage}
                      >
                        {copiedTarget === "msg" ? <IconCheck size={15} /> : <IconCopy size={15} />}
                        <span>
                          {copiedTarget === "msg" ? "Скопировано" : "Скопировать сообщение"}
                        </span>
                      </button>
                    </div>
                    <AutoTextarea
                      className="editable-textarea"
                      value={proposal.clientMessage}
                      onChange={(e) =>
                        updateActiveProposal((prev) => ({
                          ...prev,
                          clientMessage: e.target.value,
                        }))
                      }
                      aria-label="Сопроводительное сообщение для клиента"
                    />
                  </div>
                </div>
              )}
            </article>
          </section>
        )}
      </main>

      {/* Выдвижной ящик истории */}
      {historyOpen && (
        <div
          className="drawer-backdrop no-print"
          onClick={() => {
            setHistoryOpen(false);
            setConfirmClear(false);
          }}
        >
          <aside
            className="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="История коммерческих предложений"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <h3>История КП ({history.length})</h3>
              <div className="doc-toolbar-group">
                {history.length > 0 && (
                  <button type="button" className="btn-text-danger" onClick={handleClearHistory}>
                    {confirmClear ? "Точно очистить?" : "Очистить всё"}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-del-row"
                  aria-label="Закрыть историю"
                  onClick={() => {
                    setHistoryOpen(false);
                    setConfirmClear(false);
                  }}
                >
                  <IconClose size={16} />
                </button>
              </div>
            </div>

            {history.length === 0 ? (
              <p className="empty-muted">
                Сгенерированные предложения автоматически сохраняются здесь в вашем браузере.
              </p>
            ) : (
              <div className="history-list">
                {history.map((item) => {
                  const itemTotals = calculateTotals(item.stages, {
                    discountPercent: item.discountPercent,
                    taxPercent: item.taxPercent,
                  });
                  const isActive = proposal?.id === item.id;
                  return (
                    <div key={item.id} className={`history-item ${isActive ? "active" : ""}`}>
                      <button
                        type="button"
                        className="history-select-btn"
                        onClick={() => {
                          setProposal(item);
                          setBriefCollapsed(true);
                          setHistoryOpen(false);
                        }}
                      >
                        <div className="history-title">{item.title}</div>
                        <div className="history-meta mono">
                          {item.createdDate} · {formatMoney(itemTotals.totalPrice, item.currency)} ·{" "}
                          {itemTotals.totalHours}&nbsp;ч
                        </div>
                      </button>
                      <button
                        type="button"
                        className="btn-del-row"
                        aria-label={`Удалить «${item.title}» из истории`}
                        onClick={() => handleDeleteHistoryItem(item.id)}
                      >
                        <IconClose size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}

      <div aria-live="polite" aria-atomic="true">
        {toast && <div className="toast">{toast}</div>}
      </div>
    </>
  );
}
