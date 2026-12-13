import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Hash,
  Home,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getUserExamHistory } from "../services/examService";
import {
  SUBJECT_META,
  getChaptersBySubject,
  getTopicsByChapterAndLevel,
} from "../services/topicService";
import { mockSession, saveSession } from "../utils/mockSession.js";
import studyBg from "../assets/math-background.svg";
import heroBg from "../assets/hero.svg";

const focusClass =
  "focus:border-[#354b9c] focus:outline-none focus:ring-2 focus:ring-[#354b9c]/20";

const inputClass = `w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 ${focusClass}`;

const rangeClass = `w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-3 text-center text-xl font-extrabold tabular-nums text-slate-900 transition-colors focus:bg-white ${focusClass}`;

const cardClass =
  "flex h-full min-w-0 flex-col rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm shadow-slate-900/5 backdrop-blur-sm";

const iconBoxClass =
  "flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#ebf1fc] text-[#354b9c]";

const labelClass = "mb-1 block text-xs font-semibold text-slate-600";

const headerButtonClass =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#354b9c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] sm:text-sm";

export default function PracticeSetup() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();

  // Preset passed from TopicDashboard or reattempt from Statistics
  const preset = location.state?.topic ? location.state : null;
  const reattempt = location.state?.reattempt || null;
  const locked = Boolean(preset);

  // ID of the attempt to replace (null if new or user opts out)
  const [reattemptId, setReattemptId] = useState(reattempt?.attemptId || null);

  const [subjectId, setSubjectId] = useState(preset?.subjectId || "reasoning");
  const [chapters, setChapters] = useState([]);
  const [chapterId, setChapterId] = useState(
    preset?.chapter?.id || preset?.topic?.chapterId || ""
  );
  const [level, setLevel] = useState(preset?.examLevel || "prelims");
  const [topics, setTopics] = useState([]);
  const [topicId, setTopicId] = useState(preset?.topic?.id || "");

  // Book & Set (prefilled if reattempting)
  const [bookName, setBookName] = useState(reattempt?.bookName || "");
  const [setName, setSetName] = useState(reattempt?.setName || "");

  // Range (prefilled if reattempting)
  const [startQ, setStartQ] = useState(
    reattempt?.startQuestion != null ? String(reattempt.startQuestion) : "1"
  );
  const [endQ, setEndQ] = useState(
    reattempt?.endQuestion != null ? String(reattempt.endQuestion) : "10"
  );
  const [rangeTouched, setRangeTouched] = useState(Boolean(reattempt));

  // Timer (prefilled if reattempting)
  const [timeMode, setTimeMode] = useState(
    reattempt
      ? reattempt.timeLimitMins > 0
        ? "manual"
        : "none"
      : "suggested"
  );
  const [manualMins, setManualMins] = useState(
    reattempt?.timeLimitMins ? String(reattempt.timeLimitMins) : ""
  );
  const [timerMode, setTimerMode] = useState(
    reattempt?.timerMode || "negative"
  );

  // Past attempts (for the "next range" suggestion)
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");

  const activeTopicId = locked ? preset.topic.id : topicId;
  const isMains = level === "mains";

  /* ---------- Load chapters (free-choice mode) ---------- */
  useEffect(() => {
    if (locked) return undefined;
    let cancelled = false;
    setChapterId("");
    setChapters([]);
    getChaptersBySubject(subjectId).then((list) => {
      if (!cancelled) setChapters(Array.isArray(list) ? list : []);
    });
    return () => {
      cancelled = true;
    };
  }, [subjectId, locked]);

  /* ---------- Load topics (free-choice mode) ---------- */
  useEffect(() => {
    if (locked) return undefined;
    let cancelled = false;
    setTopicId("");
    setTopics([]);
    if (!chapterId) return undefined;
    getTopicsByChapterAndLevel(chapterId, level).then((list) => {
      if (!cancelled) setTopics(Array.isArray(list) ? list : []);
    });
    return () => {
      cancelled = true;
    };
  }, [chapterId, level, locked]);

  /* ---------- Load completed attempts once ---------- */
  useEffect(() => {
    if (!currentUser?.uid) return undefined;
    let cancelled = false;
    getUserExamHistory(currentUser.uid)
      .then((list) => {
        if (!cancelled) setHistory(Array.isArray(list) ? list : []);
      })
      .catch((err) => console.warn("Could not load history:", err.message));
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid]);

  const chapter = locked
    ? preset.chapter
    : chapters.find((c) => c.id === chapterId);
  const selectedTopic = locked
    ? preset.topic
    : topics.find((t) => t.id === topicId);

  /* ---------- Next range suggestion ---------- */
  const progress = useMemo(() => {
    if (!activeTopicId) return null;

    const mine = history.filter(
      (h) =>
        h.topicId === activeTopicId &&
        String(h.examLevel || "").toLowerCase() === level
    );
    if (mine.length === 0) return null;

    const maxEnd = Math.max(...mine.map((h) => Number(h.endQuestion) || 0));
    if (maxEnd <= 0) return null;

    const latest = mine[0];
    const lastEnd = Number(latest.endQuestion) || maxEnd;
    const lastStart = Number(latest.startQuestion) || 1;
    const size = Math.max(
      1,
      lastEnd - lastStart + 1 || Number(latest.totalQuestions) || 10
    );

    return {
      lastStart,
      lastEnd,
      size,
      nextStart: maxEnd + 1,
      nextEnd: maxEnd + size,
    };
  }, [history, activeTopicId, level]);

  // A different topic means the range should be suggested fresh
  useEffect(() => {
    if (!reattempt) {
      setRangeTouched(false);
    }
  }, [activeTopicId, level, reattempt]);

  // Fill the range automatically unless user touched it or it's a reattempt
  useEffect(() => {
    if (rangeTouched) return;
    if (progress) {
      setStartQ(String(progress.nextStart));
      setEndQ(String(progress.nextEnd));
    } else {
      setStartQ("1");
      setEndQ("10");
    }
  }, [progress, rangeTouched]);

  /* ---------- Range maths ---------- */
  const start = parseInt(startQ, 10) || 0;
  const end = parseInt(endQ, 10) || 0;
  const rangeValid = start > 0 && end >= start;
  const rangeHasOrderError = !rangeValid && end !== 0 && end < start;
  const total = rangeValid ? end - start + 1 : 0;

  let totalText = "Total: 0 Questions";
  if (rangeValid) totalText = `Total: ${total} Questions`;
  else if (rangeHasOrderError) totalText = "End question must be ≥ Start";

  /* ---------- Timer maths ---------- */
  const perQuestionSec = selectedTopic?.defaultTimePerQuestionSeconds || 0;
  const suggestedMins =
    perQuestionSec && total > 0 ? Math.ceil((perQuestionSec * total) / 60) : 0;

  const effectiveMode =
    timeMode === "suggested" && !suggestedMins ? "manual" : timeMode;

  let timeLimitMins = 0;
  if (effectiveMode === "suggested") timeLimitMins = suggestedMins;
  else if (effectiveMode === "manual") {
    timeLimitMins = Math.max(0, parseInt(manualMins, 10) || 0);
  }

  /* ---------- Start ---------- */
  const handleStart = () => {
    setError("");

    if (start <= 0 || end <= 0) {
      setError("Please enter valid positive numbers for the range.");
      return;
    }
    if (end < start) {
      setError(
        "The End question number cannot be smaller than the Start number."
      );
      return;
    }

    const session = mockSession({
      startQuestion: start,
      endQuestion: end,
      timeLimitMins,
      timerMode,
      reattemptId,
      meta: {
        subjectId,
        subjectName: SUBJECT_META[subjectId]?.name || subjectId,
        chapterId: chapterId || null,
        chapterName: chapter?.name || null,
        topicId: selectedTopic?.id || null,
        topicName: selectedTopic?.name || null,
        examLevel: level,
        bookName: bookName.trim(),
        setName: setName.trim(),
        reattemptId,
      },
    });

    saveSession(session);
    navigate("/practice/sheet");
  };

  const bookSetFields = (
    <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3">
      {[
        ["book", "Book", "e.g. Kiran", bookName, setBookName],
        ["setName", "Set", "e.g. Set 12", setName, setSetName],
      ].map(([id, label, placeholder, value, onChange]) => (
        <div key={id}>
          <label htmlFor={id} className={labelClass}>
            {label}{" "}
            <span className="font-normal text-slate-400">(opt.)</span>
          </label>
          <input
            id={id}
            type="text"
            className={inputClass}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      ))}
    </div>
  );

  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-[#f6f8fc] font-sans text-slate-900 antialiased">
      {/* Fixed, softly blurred study background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -inset-2 z-0 bg-cover bg-center bg-no-repeat opacity-70 blur-[2px]"
        style={{ backgroundImage: `url(${studyBg})` }}
      />

      <div className="relative z-10 flex min-h-dvh w-full flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8 2xl:px-12">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className={headerButtonClass}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/")}
                className={headerButtonClass}
              >
                <Home size={15} aria-hidden="true" />
                <span>Home</span>
              </button>
            </div>
            <span className="truncate text-sm font-extrabold tracking-tight text-[#17295c]">
              MockBaba
            </span>
          </div>
        </header>

        <main className="mx-auto flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 lg:px-8 lg:py-5">
          {/* Compact Navy Banner with Live Summary Pills */}
          <section
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#17295c] bg-cover bg-center px-5 py-4 text-white shadow-md shadow-slate-900/15 sm:px-7"
            style={{ backgroundImage: `url(${heroBg})` }}
          >
            <div>
              <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.14em]">
                CONFIGURE SESSION
              </span>
              <h1 className="mt-1.5 text-xl font-extrabold tracking-tight sm:text-2xl">
                Practice Setup
              </h1>
              <p className="text-xs text-slate-300 sm:text-sm">
                Pick your topic, set the question range, and launch.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 tabular-nums backdrop-blur-sm">
                {rangeValid ? `${total} Qs (Q${start}–${end})` : "0 Qs"}
              </span>
              <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 tabular-nums backdrop-blur-sm">
                {timeLimitMins > 0 ? `${timeLimitMins} min` : "No time limit"}
              </span>
            </div>
          </section>

          {/* Reattempt Notice */}
          {reattemptId && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              <div className="flex items-center gap-2.5">
                <RotateCcw
                  size={16}
                  className="shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <p className="text-xs sm:text-sm">
                  <strong className="font-bold">Reattempting previous set:</strong>{" "}
                  Submitting will replace your previous score.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReattemptId(null)}
                className="shrink-0 cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                Keep old score instead
              </button>
            </div>
          )}

          {/* ALL 3 SETUP CARDS IN ONE HORIZONTAL ROW */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-stretch">
            {/* STEP 1: TOPIC & SOURCE */}
            <section className={cardClass}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className={iconBoxClass}>
                    <BookOpen size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                      {locked ? "Selected Topic" : "Topic & Source"}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {locked
                        ? "Locked from dashboard"
                        : "Select topic for auto time & range"}
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-500">
                  01
                </span>
              </div>

              {locked ? (
                <div className="mt-4 flex flex-1 flex-col">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <span>{SUBJECT_META[subjectId]?.name || subjectId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{chapter?.name || chapterId}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-[0.1em] ${
                          isMains
                            ? "bg-teal-50 text-[#1f8f8b]"
                            : "bg-[#ebf1fc] text-[#354b9c]"
                        }`}
                      >
                        {isMains ? "MAINS" : "PRELIMS"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-base font-extrabold tracking-tight text-slate-900">
                      {selectedTopic?.name || "Topic"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="mt-2.5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#354b9c] hover:underline"
                  >
                    <ArrowLeft size={13} aria-hidden="true" />
                    <span>Choose another topic</span>
                  </button>

                  <div className="mt-auto">{bookSetFields}</div>
                </div>
              ) : (
                <div className="mt-4 flex flex-1 flex-col">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="subject" className={labelClass}>
                        Subject
                      </label>
                      <select
                        id="subject"
                        className={inputClass}
                        value={subjectId}
                        onChange={(e) => setSubjectId(e.target.value)}
                      >
                        {Object.values(SUBJECT_META).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="level" className={labelClass}>
                        Level
                      </label>
                      <select
                        id="level"
                        className={inputClass}
                        value={level}
                        onChange={(e) => setLevel(e.target.value)}
                      >
                        <option value="prelims">Prelims</option>
                        <option value="mains">Mains</option>
                      </select>
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                    <div>
                      <label htmlFor="chapter" className={labelClass}>
                        Chapter
                      </label>
                      <select
                        id="chapter"
                        className={inputClass}
                        value={chapterId}
                        onChange={(e) => setChapterId(e.target.value)}
                      >
                        <option value="">Not selected</option>
                        {chapters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="topic" className={labelClass}>
                        Topic
                      </label>
                      <select
                        id="topic"
                        className={inputClass}
                        value={topicId}
                        onChange={(e) => setTopicId(e.target.value)}
                        disabled={!chapterId}
                      >
                        <option value="">Not selected</option>
                        {topics.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-auto">{bookSetFields}</div>
                </div>
              )}
            </section>

            {/* STEP 2: QUESTION RANGE */}
            <section className={cardClass}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className={iconBoxClass}>
                    <Hash size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                      Question Range
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      First &amp; last question from your book
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-500">
                  02
                </span>
              </div>

              <div className="mt-4 flex flex-1 flex-col gap-3.5">
                {progress && !reattemptId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-[#ebf1fc] px-3.5 py-2.5 text-xs">
                    <div className="flex items-start gap-2">
                      <Sparkles
                        size={14}
                        className="mt-0.5 shrink-0 text-[#354b9c]"
                        aria-hidden="true"
                      />
                      <div className="leading-4">
                        <span className="block text-slate-600">
                          Last:{" "}
                          <strong className="text-slate-900">
                            Q{progress.lastStart}–{progress.lastEnd}
                          </strong>
                        </span>
                        <span className="block text-slate-600">
                          Next:{" "}
                          <strong className="text-[#354b9c]">
                            Q{progress.nextStart}–{progress.nextEnd}
                          </strong>
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStartQ("1");
                        setEndQ(String(progress.size));
                        setRangeTouched(true);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#354b9c] hover:border-[#354b9c]"
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                      <span>Q1 se</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                  <div>
                    <label htmlFor="startQ" className={labelClass}>
                      Start
                    </label>
                    <input
                      id="startQ"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      className={rangeClass}
                      value={startQ}
                      onChange={(e) => {
                        setStartQ(e.target.value);
                        setRangeTouched(true);
                      }}
                    />
                  </div>
                  <span className="pb-4 text-[11px] font-bold tracking-widest text-slate-400">
                    TO
                  </span>
                  <div>
                    <label htmlFor="endQ" className={labelClass}>
                      End
                    </label>
                    <input
                      id="endQ"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      className={rangeClass}
                      value={endQ}
                      onChange={(e) => {
                        setEndQ(e.target.value);
                        setRangeTouched(true);
                      }}
                    />
                  </div>
                </div>

                <div
                  className={`mt-auto rounded-xl border px-3.5 py-2.5 text-center text-xs font-bold tabular-nums ${
                    rangeHasOrderError
                      ? "border-rose-200 bg-rose-50 text-rose-700"
                      : "border-slate-200 bg-slate-50 text-slate-900"
                  }`}
                >
                  {totalText}
                </div>
              </div>
            </section>

            {/* STEP 3: TIMER & LAUNCH */}
            <section className={cardClass}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className={iconBoxClass}>
                    <Timer size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                      Timer &amp; Launch
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Set pace and start practice
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-500">
                  03
                </span>
              </div>

              <div className="mt-4 flex flex-1 flex-col gap-3.5">
                <div
                  role="group"
                  aria-label="Timer mode"
                  className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
                >
                  {[
                    ["suggested", "Suggested"],
                    ["manual", "Manual"],
                    ["none", "No limit"],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={effectiveMode === key}
                      disabled={key === "suggested" && !suggestedMins}
                      onClick={() => setTimeMode(key)}
                      className={`cursor-pointer rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#354b9c] disabled:cursor-not-allowed disabled:opacity-45 ${
                        effectiveMode === key
                          ? "bg-[#354b9c] text-white shadow-sm"
                          : "text-slate-600 hover:bg-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {effectiveMode === "suggested" && (
                  <div className="rounded-xl border border-blue-200 bg-[#ebf1fc] px-4 py-3 text-center">
                    <p className="text-2xl font-extrabold tabular-nums text-[#354b9c]">
                      {suggestedMins} min
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {perQuestionSec}s / Q × {total} questions
                    </p>
                  </div>
                )}

                {effectiveMode === "manual" && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="manualMins"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Time (minutes)
                      </label>
                      <input
                        id="manualMins"
                        type="number"
                        min="0"
                        inputMode="numeric"
                        placeholder="0"
                        className={`w-20 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-center text-base font-extrabold tabular-nums ${focusClass}`}
                        value={manualMins}
                        onChange={(e) => setManualMins(e.target.value)}
                      />
                    </div>
                    {suggestedMins > 0 && (
                      <p className="mt-2 text-[11px] text-slate-500">
                        Suggested: {suggestedMins} min{" "}
                        <button
                          type="button"
                          onClick={() => setManualMins(String(suggestedMins))}
                          className="ml-1 cursor-pointer font-semibold text-[#354b9c] underline"
                        >
                          Use
                        </button>
                      </p>
                    )}
                  </div>
                )}

                {effectiveMode === "none" && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-center text-xs text-slate-600">
                    Koi limit nahi. Timer sirf tumhara time taken count karega.
                  </div>
                )}

                {timeLimitMins > 0 && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <label
                      htmlFor="timerMode"
                      className="text-xs font-semibold text-slate-700"
                    >
                      When time is up
                    </label>
                    <select
                      id="timerMode"
                      className={`rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 ${focusClass}`}
                      value={timerMode}
                      onChange={(e) => setTimerMode(e.target.value)}
                    >
                      <option value="negative">Negative Timer</option>
                      <option value="autosubmit">Auto Submit</option>
                    </select>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                  >
                    <AlertCircle
                      size={15}
                      className="mt-0.5 shrink-0 text-rose-600"
                      aria-hidden="true"
                    />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleStart}
                  className="mt-auto flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f8f8b] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#197a77] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8f8b]"
                >
                  <Play size={16} fill="currentColor" aria-hidden="true" />
                  <span>
                    Start Practice
                    {timeLimitMins > 0 ? ` (${timeLimitMins} min)` : ""}
                  </span>
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}