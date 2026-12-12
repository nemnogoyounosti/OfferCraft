"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  CURRENCIES,
  PROJECT_TYPES,
  TONES,
  PRESETS,
  formatMoney,
  formatDateRu,
  addDays,
  generateProposalNumber,
  calculateTotals,
  proposalToMarkdown,
} from "@/lib/presets";

const STORAGE_HISTORY_KEY = "offercraft_history_v1";
const STORAGE_SENDER_KEY = "offercraft_sender_v1";
const STORAGE_THEME_KEY = "offercraft_theme_v1";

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
  // Настройки формы
  const [task, setTask] = useState("");
  const [projectType, setProjectType] = useState(PROJECT_TYPES[0]);
  const [currency, setCurrency] = useState("RUB");
  const [hourlyRate, setHourlyRate] = useState(2500);
  const [tone, setTone] = useState("business");
  const [senderName, setSenderName] = useState("");

  // Состояние генерации и активного КП
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState(null);
  const [briefCollapsed, setBriefCollapsed] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // История, тема, уведомления
  const [history, setHistory] = useState([]);
  const [theme, setTheme] = useState("light");
  const [toast, setToast] = useState("");

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? "" : prev));
    }, 2600);
  }, []);

  // Восстановление истории, имени исполнителя и темы при загрузке
  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) {
          setHistory(parsed);
          if (parsed.length > 0) {
            setProposal(parsed[0]);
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

  const persistHistory = useCallback((nextHistory) => {
    setHistory(nextHistory);
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(nextHistory.slice(0, 25)));
    } catch {
      // Игнорируем переполнение квоты localStorage
    }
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
    if (found) {
      setHourlyRate(found.defaultRate);
    }
  };

  const applyPreset = (preset) => {
    setTask(preset.task);
    setProjectType(preset.projectType);
    setCurrency(preset.currency);
    setHourlyRate(preset.hourlyRate);
    setTone(preset.tone);
    setBriefCollapsed(false);
    setError("");
    showToast(`Загружен пример: ${preset.label}`);
  };

  // Синхронизация правок в текущем КП с историей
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
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: trimmed,
          projectType,
          currency,
          hourlyRate: Number(hourlyRate) || 2500,
          tone,
          senderName: senderName.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Ошибка при генерации КП.");
        return;
      }

      const now = new Date();
      const newProposal = {
        ...data,
        id: `kp-${Date.now()}`,
        proposalNumber: generateProposalNumber(history.length),
        createdAt: now.toISOString(),
        createdDate: formatDateRu(now),
        validUntil: formatDateRu(addDays(now, 14)),
      };

      setProposal(newProposal);
      setBriefCollapsed(true);
      persistHistory([newProposal, ...history]);
      showToast("Коммерческое предложение готово!");
    } catch {
      setError("Сетевая ошибка. Проверьте подключение к интернету и попробуйте снова.");
    } finally {
      setLoading(false);
    }
  };

  // Редактирование этапов сметы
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

  const handleAddStage = () => {
    updateActiveProposal((prev) => {
      const rate = Number(prev.hourlyRate) || 2500;
      const newStage = {
        id: `stage-${Date.now()}`,
        title: "Дополнительный этап",
        description: "Описание работ и результата этапа",
        hours: 4,
        price: Math.round(4 * rate),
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
  const handleDeleteHistoryItem = (e, id) => {
    e.stopPropagation();
    const next = history.filter((item) => item.id !== id);
    persistHistory(next);
    if (proposal?.id === id) {
      setProposal(next[0] || null);
      if (next.length === 0) setBriefCollapsed(false);
    }
  };

  const handleClearHistory = () => {
    persistHistory([]);
    setProposal(null);
    setBriefCollapsed(false);
    setHistoryOpen(false);
    showToast("История очищена");
  };

  // Копирование и PDF
  const handleCopyMarkdown = async () => {
    if (!proposal) return;
    try {
      await navigator.clipboard.writeText(proposalToMarkdown(proposal));
      showToast("КП скопировано в буфер (Markdown)");
    } catch {
      showToast("Не удалось скопировать текст");
    }
  };

  const handleCopyClientMessage = async () => {
    if (!proposal?.clientMessage) return;
    try {
      await navigator.clipboard.writeText(proposal.clientMessage);
      showToast("Сообщение для клиента скопировано");
    } catch {
      showToast("Не удалось скопировать сообщение");
    }
  };

  const handleExportPdf = () => {
    window.print();
  };

  const totals = proposal ? calculateTotals(proposal.stages) : null;

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-logo" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M7 3.5H14.5L19 8V20.5C19 21.05 18.55 21.5 18 21.5H7C6.45 21.5 6 21.05 6 20.5V4.5C6 3.95 6.45 3.5 7 3.5Z"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <path d="M14 3.5V8.5H19" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
                <path d="M9.5 13H15.5M9.5 16.5H13.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <h1 className="brand-title">OfferCraft</h1>
              <p className="brand-sub">Коммерческие предложения и сметы</p>
            </div>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setHistoryOpen(true)}
              aria-label="Открыть историю КП"
            >
              🗂️ История ({history.length})
            </button>
            <button type="button" className="icon-btn" onClick={toggleTheme} aria-label="Сменить тему">
              {theme === "light" ? "🌙 Тёмная" : "☀️ Светлая"}
            </button>
          </div>
        </div>
      </header>

      <main className="studio-flow">
        {/* Блок 1: Компактный бриф-бар */}
        <section className="card brief-card no-print">
          <div className="brief-head">
            <div>
              <h2 className="card-title" style={{ marginBottom: 2 }}>
                {briefCollapsed && proposal ? "Бриф проекта" : "Опишите задачу клиента"}
              </h2>
              {briefCollapsed && proposal && (
                <p className="empty-muted">
                  Нажмите «Новый расчёт», чтобы изменить задачу или выбрать другой пример
                </p>
              )}
            </div>
            {proposal && (
              <button
                type="button"
                className="btn-secondary btn-left"
                onClick={() => setBriefCollapsed((v) => !v)}
              >
                {briefCollapsed ? "✏️ Новый расчёт" : "▲ Свернуть бриф"}
              </button>
            )}
          </div>

          {!briefCollapsed && (
            <div className="brief-body reveal-up">
              <div className="presets-row">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="preset-chip"
                    onClick={() => applyPreset(p)}
                  >
                    ⚡ {p.label}
                  </button>
                ))}
              </div>

              <form className="form-stack" onSubmit={handleGenerate}>
                <div className="field">
                  <div className="field-label-row">
                    <label htmlFor="task-input">Описание проекта</label>
                    <span className="char-counter">{task.length} / 4000</span>
                  </div>
                  <textarea
                    id="task-input"
                    className="textarea"
                    placeholder="Опишите, что нужно клиенту: страницы, функции, интеграции, сроки..."
                    value={task}
                    onChange={(e) => setTask(e.target.value)}
                    maxLength={4000}
                  />
                </div>

                <div className="brief-params-grid">
                  <div className="field">
                    <label htmlFor="type-select">Тип проекта</label>
                    <select
                      id="type-select"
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
                    <label htmlFor="currency-select">Валюта</label>
                    <select
                      id="currency-select"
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
                    <label htmlFor="rate-input">Ставка / час</label>
                    <input
                      id="rate-input"
                      type="number"
                      min="1"
                      max="1000000"
                      className="input"
                      value={hourlyRate}
                      onChange={(e) => setHourlyRate(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="tone-select">Тон КП</label>
                    <select
                      id="tone-select"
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
                    <label htmlFor="sender-input">Исполнитель / бренд</label>
                    <input
                      id="sender-input"
                      type="text"
                      className="input"
                      placeholder="Например: Евгений · Web"
                      value={senderName}
                      onChange={(e) => handleSenderChange(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                </div>

                {error && <div className="alert-error">{error}</div>}

                <div className="brief-submit-row">
                  <button type="submit" className="btn-primary" disabled={loading}>
                    {loading ? (
                      <>
                        <span className="spinner" />
                        Собираем смету...
                      </>
                    ) : (
                      <>✨ Сгенерировать КП и смету</>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </section>

        {/* Блок 2: Живой скелетон во время генерации */}
        {loading && (
          <section className="doc-sheet skeleton-sheet reveal-up" aria-busy="true">
            <div className="skeleton-line w-40" />
            <div className="skeleton-line w-75 h-lg" />
            <div className="kpi-grid" style={{ marginTop: 24 }}>
              <div className="skeleton-box" />
              <div className="skeleton-box" />
              <div className="skeleton-box" />
            </div>
            <div className="skeleton-line w-100 h-md" />
            <div className="skeleton-line w-85 h-md" />
            <div className="skeleton-line w-60 h-md" />
          </section>
        )}

        {/* Блок 3: Пустое состояние или готовый документ КП */}
        {!loading && !proposal && (
          <section className="empty-state reveal-up">
            <div className="empty-icon">📄</div>
            <h2>Готовое КП за 10 секунд</h2>
            <p>
              Выберите один из готовых примеров выше или опишите задачу клиента. Приложение разложит
              проект на этапы, посчитает часы и стоимость, а вы сможете отредактировать любую цифру
              и скачать аккуратный PDF.
            </p>
            <div className="steps-mini">
              <span className="step-pill">1. Бриф или пример в 1 клик</span>
              <span className="step-pill">2. Редактируемая смета</span>
              <span className="step-pill">3. Экспорт в PDF / Markdown</span>
            </div>
          </section>
        )}

        {!loading && proposal && (
          <section className="preview-panel reveal-up">
            <div className="doc-toolbar no-print">
              <div className="doc-toolbar-group">
                <span className="empty-muted">
                  Любое поле и цифру в документе можно редактировать кликом
                </span>
              </div>
              <div className="doc-toolbar-group">
                <button type="button" className="btn-secondary btn-left" onClick={handleCopyMarkdown}>
                  📋 Копировать текст
                </button>
                <button type="button" className="btn-accent-sm btn-left" onClick={handleExportPdf}>
                  🖨️ Скачать PDF
                </button>
              </div>
            </div>

            <article className="doc-sheet">
              <header className="doc-header">
                <div className="doc-header-main">
                  <div className="doc-kicker">
                    Коммерческое предложение · {proposal.proposalNumber}
                  </div>
                  <AutoTextarea
                    className="doc-title-input"
                    value={proposal.title}
                    onChange={(e) =>
                      updateActiveProposal((prev) => ({ ...prev, title: e.target.value }))
                    }
                    aria-label="Заголовок коммерческого предложения"
                  />
                </div>
                <div className="doc-meta-box">
                  <div>
                    Дата: <strong>{proposal.createdDate}</strong>
                  </div>
                  <div>
                    Действует до: <strong>{proposal.validUntil}</strong>
                  </div>
                  {proposal.senderName && (
                    <div>
                      Исполнитель: <strong>{proposal.senderName}</strong>
                    </div>
                  )}
                </div>
              </header>

              {/* Итоговые показатели */}
              <div className="kpi-grid">
                <div className="kpi-card">
                  <div className="kpi-label">Итоговая стоимость</div>
                  <div className="kpi-value accent">
                    {formatMoney(totals.totalPrice, proposal.currency)}
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Трудозатраты</div>
                  <div className="kpi-value">{totals.totalHours} ч</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Ориентировочный срок</div>
                  <div className="kpi-value">~{totals.workingDays} раб. дн.</div>
                </div>
              </div>

              {/* Суть решения */}
              <div className="doc-section">
                <div className="doc-section-head">
                  <h3>Понимание задачи и решение</h3>
                </div>
                <AutoTextarea
                  className="editable-textarea"
                  value={proposal.summary}
                  onChange={(e) =>
                    updateActiveProposal((prev) => ({ ...prev, summary: e.target.value }))
                  }
                />
              </div>

              {/* Интерактивная таблица сметы */}
              <div className="doc-section">
                <div className="doc-section-head">
                  <h3>Этапы работ и смета</h3>
                  <button
                    type="button"
                    className="btn-secondary btn-left no-print"
                    onClick={handleAddStage}
                  >
                    + Добавить этап
                  </button>
                </div>

                <div className="table-wrap">
                  <table className="stages-table">
                    <thead>
                      <tr>
                        <th className="col-num">#</th>
                        <th>Этап и результат</th>
                        <th className="col-hours align-right">Часы</th>
                        <th className="col-price align-right">Стоимость</th>
                        <th className="col-del no-print" aria-label="Удалить" />
                      </tr>
                    </thead>
                    <tbody>
                      {proposal.stages.map((stage, idx) => (
                        <tr key={stage.id} className="stage-row">
                          <td className="col-num">{idx + 1}</td>
                          <td>
                            <AutoTextarea
                              className="cell-input bold"
                              value={stage.title}
                              onChange={(e) =>
                                handleStageChange(stage.id, "title", e.target.value)
                              }
                            />
                            <AutoTextarea
                              className="cell-input muted"
                              value={stage.description}
                              onChange={(e) =>
                                handleStageChange(stage.id, "description", e.target.value)
                              }
                            />
                          </td>
                          <td className="col-hours">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              className="cell-input num"
                              value={stage.hours}
                              onChange={(e) =>
                                handleStageChange(stage.id, "hours", e.target.value)
                              }
                            />
                          </td>
                          <td className="col-price">
                            <input
                              type="number"
                              min="0"
                              step="100"
                              className="cell-input num"
                              value={stage.price}
                              onChange={(e) =>
                                handleStageChange(stage.id, "price", e.target.value)
                              }
                            />
                          </td>
                          <td className="col-del no-print">
                            <button
                              type="button"
                              className="btn-del-row"
                              title="Удалить этап"
                              onClick={() => handleDeleteStage(stage.id)}
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="table-footer-row">
                        <td colSpan={2}>Итого по смете</td>
                        <td className="align-right">{totals.totalHours} ч</td>
                        <td className="align-right">
                          {formatMoney(totals.totalPrice, proposal.currency)}
                        </td>
                        <td className="col-del no-print" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Технологический стек */}
              {proposal.techStack?.length > 0 && (
                <div className="doc-section">
                  <div className="doc-section-head">
                    <h3>Рекомендуемый стек</h3>
                  </div>
                  <div className="tags-list">
                    {proposal.techStack.map((tech, i) => (
                      <span key={`${tech}-${i}`} className="tech-tag">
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
                    <h4>Условия оплаты</h4>
                    <AutoTextarea
                      className="editable-textarea"
                      value={proposal.paymentTerms}
                      onChange={(e) =>
                        updateActiveProposal((prev) => ({
                          ...prev,
                          paymentTerms: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="term-box">
                    <h4>Гарантии и поддержка</h4>
                    <AutoTextarea
                      className="editable-textarea"
                      value={proposal.guarantees}
                      onChange={(e) =>
                        updateActiveProposal((prev) => ({
                          ...prev,
                          guarantees: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Сопроводительное сообщение для отправки */}
              <div className="doc-section no-print" style={{ marginBottom: 0 }}>
                <div className="message-box">
                  <div className="doc-section-head">
                    <h3>Готовое сообщение для отправки клиенту</h3>
                    <button
                      type="button"
                      className="btn-secondary btn-left"
                      onClick={handleCopyClientMessage}
                    >
                      📋 Скопировать сообщение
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
                  />
                </div>
              </div>
            </article>
          </section>
        )}
      </main>

      {/* Выдвижной ящик истории */}
      {historyOpen && (
        <div className="drawer-backdrop no-print" onClick={() => setHistoryOpen(false)}>
          <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <h3>История КП ({history.length})</h3>
              <div className="doc-toolbar-group">
                {history.length > 0 && (
                  <button type="button" className="btn-text-danger" onClick={handleClearHistory}>
                    Очистить
                  </button>
                )}
                <button
                  type="button"
                  className="btn-del-row"
                  aria-label="Закрыть историю"
                  onClick={() => setHistoryOpen(false)}
                >
                  ×
                </button>
              </div>
            </div>

            {history.length === 0 ? (
              <p className="empty-muted">
                Здесь будут сохраняться ваши сгенерированные предложения (локально в браузере).
              </p>
            ) : (
              <div className="history-list">
                {history.map((item) => {
                  const itemTotals = calculateTotals(item.stages);
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      className={`history-item ${proposal?.id === item.id ? "active" : ""}`}
                      onClick={() => {
                        setProposal(item);
                        setBriefCollapsed(true);
                        setHistoryOpen(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          setProposal(item);
                          setBriefCollapsed(true);
                          setHistoryOpen(false);
                        }
                      }}
                    >
                      <div className="history-info">
                        <div className="history-title">{item.title}</div>
                        <div className="history-meta">
                          {item.createdDate} · {formatMoney(itemTotals.totalPrice, item.currency)} ·{" "}
                          {itemTotals.totalHours} ч
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-del-row"
                        title="Удалить из истории"
                        onClick={(e) => handleDeleteHistoryItem(e, item.id)}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
