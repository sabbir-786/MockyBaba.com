import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Home,
  MinusCircle,
  Plus,
  XCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { buildAttemptFromSession } from "../services/examService";
import {
  clearSession,
  formatDuration,
  loadSession,
} from "../utils/mockSession.js";

function Modal({ titleId, title, message, icon: Icon, iconClass, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17295c]/45 px-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl shadow-slate-900/15"
      >
        <div
          className={`mx-auto flex size-12 items-center justify-center rounded-full ${iconClass}`}
        >
          <Icon size={22} aria-hidden="true" />
        </div>
        <h2 id={titleId} className="mt-3 text-lg font-extrabold text-[#17295c]">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">{message}</p>
        <div className="mt-5 flex flex-col gap-2.5">{children}</div>
      </div>
    </div>
  );
}

function SummaryStat({ label, value, tone = "default" }) {
  const toneClass =
    tone === "emerald"
      ? "text-emerald-600"
      : tone === "rose"
        ? "text-rose-600"
        : tone === "brand"
          ? "text-[#354b9c]"
          : "text-[#17295c]";

  return (
    <div className="rounded-xl border border-slate-200/80 bg-[#f6f8fc] px-2 py-1.5 text-center">
      <p
        className={`text-base font-extrabold tracking-tight tabular-nums sm:text-lg ${toneClass}`}
      >
        {value}
      </p>
      <p className="text-[10px] font-semibold text-slate-500">{label}</p>
    </div>
  );
}

export default function PracticeResult() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [session] = useState(() => loadSession());
  const [filter, setFilter] = useState("all"); // all | wrong | right | skip | ungraded
  const [pendingNav, setPendingNav] = useState(null);

  // Lock html and body scroll so the page itself never scrolls
  useEffect(() => {
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);

  useEffect(() => {
    if (!session) {
      navigate("/practice/setup", { replace: true });
    }
  }, [session, navigate]);

  const attempt = useMemo(() => {
    if (!session) return null;
    return buildAttemptFromSession(currentUser?.uid || "", session);
  }, [currentUser?.uid, session]);

  const breakdown = useMemo(() => {
    if (!attempt) return [];
    const list = [];
    for (let q = attempt.startQuestion; q <= attempt.endQuestion; q += 1) {
      const a = attempt.answers?.[q] || {};
      let kind = "skip";
      if (a.userAnswer && a.result === "right") kind = "right";
      else if (a.userAnswer && a.result === "wrong") kind = "wrong";
      else if (a.userAnswer) kind = "ungraded";

      list.push({
        q,
        kind,
        userAnswer: a.userAnswer || null,
        correctAnswer: a.correctAnswer || null,
      });
    }
    return list;
  }, [attempt]);

  if (!session || !attempt) return null;

  const saved = Boolean(session.attemptId);
  const meta = session.meta || {};
  const isMains = String(meta.examLevel || "").toLowerCase() === "mains";

  // Full exam detail: Clerk Prelims | PO Prelims | Clerk Mains | PO Mains
  const trackRaw = String(meta.track || attempt.track || "").toLowerCase();
  const trackLabel =
    trackRaw === "po" ? "PO" : trackRaw === "clerk" ? "Clerk" : "";
  const levelLabel = meta.examLevel ? (isMains ? "Mains" : "Prelims") : "";
  const examLabel = [trackLabel, levelLabel].filter(Boolean).join(" ");

  // Accuracy = (Correct Answers ÷ Total Attempted Questions) × 100
  const accuracy =
    attempt.attemptedQuestions > 0
      ? Math.round((attempt.correctAnswers / attempt.attemptedQuestions) * 100)
      : null;

  const confirmLeave = (target) => {
    clearSession();
    navigate(target.path, target.navOptions);
  };

  const leaveTo = (path, navOptions) => {
    if (!saved) {
      setPendingNav({ path, navOptions });
      return;
    }
    confirmLeave({ path, navOptions });
  };

  const openSavedScore = () => {
    if (!session.attemptId) return;
    leaveTo(`/statistics/${session.attemptId}`, {
      state: {
        attempt: {
          id: session.attemptId,
          ...attempt,
          submittedAt: session.savedAt || Date.now(),
        },
      },
    });
  };

  const subtitle = [
    meta.topicName,
    meta.chapterName,
    meta.bookName,
    meta.setName,
  ]
    .filter(Boolean)
    .join(" · ");

  const filteredRows =
    filter === "all"
      ? breakdown
      : breakdown.filter((item) => item.kind === filter);

  const filterOptions = [
    { key: "all", label: "All", count: breakdown.length },
    { key: "wrong", label: "Wrong", count: attempt.wrongAnswers },
    { key: "right", label: "Correct", count: attempt.correctAnswers },
    { key: "skip", label: "Unattempted", count: attempt.unattemptedQuestions },
  ];

  return (
    <div className="fixed inset-0 flex h-dvh w-full flex-col overflow-hidden bg-[#f6f8fc] font-sans text-[#17295c] antialiased">
      {/* Steady Top Header */}
      <header className="z-40 shrink-0 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8 2xl:px-12">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/practice/grading")}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[#354b9c]/30 hover:bg-[#ebf1fc] hover:text-[#354b9c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] sm:px-3 sm:text-sm"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Grading</span>
            </button>

            <button
              type="button"
              onClick={() => leaveTo("/")}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[#354b9c]/30 hover:bg-[#ebf1fc] hover:text-[#354b9c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] sm:px-3 sm:text-sm"
            >
              <Home size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Home</span>
            </button>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            {examLabel && (
              <span
                className={`hidden shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-[0.12em] uppercase sm:inline-flex ${
                  isMains
                    ? "border-teal-200 bg-teal-50 text-[#1f8f8b]"
                    : "border-[#354b9c]/20 bg-[#ebf1fc] text-[#354b9c]"
                }`}
              >
                {examLabel}
              </span>
            )}
            <span className="truncate text-sm font-extrabold tracking-tight text-[#17295c] sm:text-base">
              Detailed Analysis
            </span>
          </div>
        </div>
      </header>

      {/* Steady Main Area: Fixed Side Card + Independently Scrollable Questions */}
      <main className="flex w-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4 py-3.5 sm:px-6 lg:px-8 2xl:px-12">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden lg:flex-row lg:gap-7">
          {/* Left Column: Steady Compact Performance Summary Card */}
          <aside className="w-full shrink-0 lg:w-80 xl:w-84">
            <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm sm:p-4">
              {/* Status Badges */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#f6f8fc] px-2.5 py-0.5 text-[11px] font-semibold text-[#17295c] tabular-nums">
                  <Clock
                    size={12}
                    className="text-[#354b9c]"
                    aria-hidden="true"
                  />
                  <span>{formatDuration(attempt.timeTakenSeconds)}</span>
                  {attempt.overtimeSeconds > 0 && (
                    <span className="font-bold text-rose-600">
                      (+{formatDuration(attempt.overtimeSeconds)})
                    </span>
                  )}
                </span>

                {saved ? (
                  <button
                    type="button"
                    onClick={openSavedScore}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                  >
                    <CheckCircle2
                      size={12}
                      className="text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>Saved · View</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle
                      size={12}
                      className="text-amber-600"
                      aria-hidden="true"
                    />
                    <span>Not saved</span>
                  </span>
                )}
              </div>

              {/* Title + Exam Detail Badge */}
              <div className="mt-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <h1 className="text-base font-extrabold tracking-tight text-[#17295c]">
                    Performance Summary
                  </h1>
                  {examLabel && (
                    <span
                      className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-[0.1em] uppercase ${
                        isMains
                          ? "border-teal-200 bg-teal-50 text-[#1f8f8b]"
                          : "border-[#354b9c]/20 bg-[#ebf1fc] text-[#354b9c]"
                      }`}
                    >
                      {examLabel}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {subtitle || "Book Practice"}
                </p>
              </div>

              {/* Compact Accuracy Highlight */}
              <div className="mt-2.5 rounded-xl border border-[#354b9c]/15 bg-[#ebf1fc]/70 px-3 py-2.5 text-center">
                <span className="block text-[10px] font-bold tracking-[0.14em] text-[#354b9c] uppercase">
                  Accuracy
                </span>
                <span className="mt-0.5 block text-3xl font-black tracking-tight text-[#354b9c] tabular-nums sm:text-4xl">
                  {accuracy == null ? "—" : `${accuracy}%`}
                </span>
                <p className="mt-0.5 text-[11px] font-semibold text-[#17295c]/70">
                  {attempt.correctAnswers} correct of{" "}
                  {attempt.attemptedQuestions} attempted
                </p>
              </div>

              {/* Compact 6-Stat Grid */}
              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                <SummaryStat label="Total" value={attempt.totalQuestions} />
                <SummaryStat
                  label="Attempted"
                  value={attempt.attemptedQuestions}
                />
                <SummaryStat
                  label="Skipped"
                  value={attempt.unattemptedQuestions}
                />
                <SummaryStat
                  label="Correct"
                  value={attempt.correctAnswers}
                  tone="emerald"
                />
                <SummaryStat
                  label="Wrong"
                  value={attempt.wrongAnswers}
                  tone="rose"
                />
                <SummaryStat
                  label="Accuracy"
                  value={accuracy == null ? "—" : `${accuracy}%`}
                  tone="brand"
                />
              </div>

              {/* Action Buttons */}
              <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => leaveTo("/practice/setup")}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#1f8f8b] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#197a77] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8f8b]"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Start New Practice</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => leaveTo("/statistics")}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[#354b9c]/30 hover:bg-[#ebf1fc] hover:text-[#354b9c]"
                  >
                    <BarChart3 size={14} aria-hidden="true" />
                    <span>Statistics</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/practice/grading")}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[#354b9c]/30 hover:bg-[#ebf1fc] hover:text-[#354b9c]"
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    <span>Grading</span>
                  </button>
                </div>
              </div>
            </section>
          </aside>

          {/* Right Column: Steady Header + ONLY Question Breakdown Scrollable */}
          <section
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            aria-labelledby="breakdown-heading"
          >
            {/* Steady Question Breakdown Header */}
            <div className="mb-3 flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  id="breakdown-heading"
                  className="text-base font-extrabold tracking-tight text-[#17295c] sm:text-lg"
                >
                  Question Breakdown
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {filteredRows.length} of {breakdown.length} questions
                </p>
              </div>

              <div
                role="group"
                aria-label="Filter questions"
                className="flex flex-wrap gap-1.5"
              >
                {filterOptions.map((opt) => {
                  const active = filter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setFilter(opt.key)}
                      className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? "border-[#354b9c] bg-[#354b9c] text-white shadow-2xs"
                          : "border-slate-200 bg-white text-slate-600 hover:border-[#354b9c]/30 hover:bg-[#ebf1fc] hover:text-[#354b9c]"
                      }`}
                    >
                      {opt.label}{" "}
                      <span
                        className={active ? "text-white/80" : "text-slate-400"}
                      >
                        ({opt.count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Questions Container */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 pb-2">
              {filteredRows.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-2xs">
                  No questions in this category.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {filteredRows.map(({ q, kind, userAnswer, correctAnswer }) => {
                    const cardStyle =
                      kind === "right"
                        ? "border-emerald-200/90 bg-white"
                        : kind === "wrong"
                          ? "border-rose-200/90 bg-white"
                          : kind === "ungraded"
                            ? "border-amber-200/90 bg-white"
                            : "border-slate-200/80 bg-white/70";

                    const badgeConfig =
                      kind === "right"
                        ? {
                            cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
                            icon: CheckCircle2,
                            text: "Correct",
                          }
                        : kind === "wrong"
                          ? {
                              cls: "border-rose-200 bg-rose-50 text-rose-700",
                              icon: XCircle,
                              text: "Wrong",
                            }
                          : kind === "ungraded"
                            ? {
                                cls: "border-amber-200 bg-amber-50 text-amber-700",
                                icon: AlertTriangle,
                                text: "Not Graded",
                              }
                            : {
                                cls: "border-slate-200 bg-[#f6f8fc] text-slate-500",
                                icon: MinusCircle,
                                text: "Unattempted",
                              };

                    const BadgeIcon = badgeConfig.icon;

                    return (
                      <article
                        key={q}
                        className={`shrink-0 rounded-2xl border p-3.5 shadow-2xs ${cardStyle}`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-extrabold tabular-nums text-[#17295c] sm:text-base">
                            Q{q}.
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeConfig.cls}`}
                          >
                            <BadgeIcon size={13} aria-hidden="true" />
                            <span>{badgeConfig.text}</span>
                          </span>
                        </div>

                        {userAnswer && (
                          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                            <div className="rounded-xl border border-slate-200/80 bg-[#f6f8fc] px-3 py-2">
                              <span className="block text-[11px] font-medium text-slate-500">
                                Your Answer
                              </span>
                              <span
                                className={`mt-0.5 block text-base font-extrabold ${
                                  kind === "wrong"
                                    ? "text-rose-600"
                                    : kind === "right"
                                      ? "text-emerald-600"
                                      : "text-[#17295c]"
                                }`}
                              >
                                {userAnswer}
                              </span>
                            </div>

                            <div className="rounded-xl border border-slate-200/80 bg-[#f6f8fc] px-3 py-2">
                              <span className="block text-[11px] font-medium text-slate-500">
                                Actual Answer
                              </span>
                              <span className="mt-0.5 block text-base font-extrabold text-emerald-700">
                                {correctAnswer || "?"}
                              </span>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Unsaved Result Confirmation Modal */}
      {pendingNav && (
        <Modal
          titleId="unsaved-leave-title"
          title="Result saved nahi hua hai"
          message="Ye result abhi save nahi hua hai. Agar aap abhi bahar jaoge to ye session clear ho jayega. Phir bhi jaana hai?"
          icon={AlertTriangle}
          iconClass="bg-amber-100 text-amber-700"
        >
          <button
            type="button"
            autoFocus
            onClick={() => setPendingNav(null)}
            className="cursor-pointer rounded-xl bg-[#354b9c] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#2c3f85]"
          >
            Nahi, yahin raho
          </button>
          <button
            type="button"
            onClick={() => confirmLeave(pendingNav)}
            className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-100"
          >
            Haan, chhod ke jao
          </button>
        </Modal>
      )}
    </div>
  );
}