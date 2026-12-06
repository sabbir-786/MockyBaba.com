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

const inputClass =
  "w-full rounded-xl border border-brand-navy/10 bg-white px-3.5 py-2.5 text-sm text-brand-navy placeholder:text-slate-400 shadow-2xs transition-colors focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 disabled:cursor-not-allowed disabled:bg-brand-bg disabled:text-slate-400";

const cardClass =
  "rounded-3xl border border-brand-navy/10 bg-white p-5 shadow-sm shadow-brand-navy/5 sm:p-6";

const iconBoxClass =
  "flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-blue";

const headerButtonClass =
  "inline-flex items-center gap-1.5 rounded-xl border border-brand-navy/10 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none sm:text-sm";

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
      reattemptId, // Attached to overwrite previous attempt document on submit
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
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div>
        <label
          htmlFor="book"
          className="mb-1.5 block text-xs font-semibold text-slate-600"
        >
          Book <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <input
          id="book"
          type="text"
          className={inputClass}
          placeholder="e.g. Kiran"
          value={bookName}
          onChange={(e) => setBookName(e.target.value)}
        />
      </div>
      <div>
        <label
          htmlFor="setName"
          className="mb-1.5 block text-xs font-semibold text-slate-600"
        >
          Set <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <input
          id="setName"
          type="text"
          className={inputClass}
          placeholder="e.g. Set 12"
          value={setName}
          onChange={(e) => setSetName(e.target.value)}
        />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full flex-col bg-brand-bg font-sans text-brand-navy antialiased">
      {/* Sticky Light Header with Back & Home */}
      <header className="sticky top-0 z-40 border-b border-brand-navy/10 bg-white/85 backdrop-blur-md supports-[backdrop-filter]:bg-white/75">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 2xl:px-12">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className={headerButtonClass}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/")}
              className={headerButtonClass}
            >
              <Home size={16} aria-hidden="true" />
              <span>Home</span>
            </button>
          </div>

          <span className="truncate text-sm font-extrabold tracking-tight text-brand-navy">
            MockBaba
          </span>
        </div>
      </header>

      <main className="w-full min-w-0 flex-1 px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:px-8 2xl:px-12">
        {/* Page Heading */}
        <div className="mb-6">
          <p className="text-[11px] font-bold tracking-[0.16em] text-brand-blue">
            CONFIGURE SESSION
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            Practice Setup
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Set the question range from your book and start.
          </p>
        </div>

        <div className="space-y-5">
          {/* REATTEMPT BANNER */}
          {reattemptId && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900 shadow-2xs"
            >
              <div className="flex items-start gap-2.5">
                <RotateCcw
                  size={17}
                  className="mt-0.5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-bold">Reattempting previous set</p>
                  <p className="text-xs text-amber-800/90">
                    Book, set, and question range are prefilled. Submitting will
                    overwrite and replace your previous score.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReattemptId(null)}
                className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-800 shadow-2xs transition-colors hover:bg-amber-100 motion-reduce:transition-none"
              >
                Keep old score instead
              </button>
            </div>
          )}

          {/* Two columns on large screens: topic + range | timer + start */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start lg:gap-6">
            {/* LEFT COLUMN */}
            <div className="min-w-0 space-y-5">
              {/* WHAT */}
              {locked ? (
                <section className={cardClass}>
                  <div className="flex items-center gap-3">
                    <span className={iconBoxClass}>
                      <BookOpen size={19} aria-hidden="true" />
                    </span>
                    <h2 className="text-base font-extrabold text-brand-navy">
                      Selected Topic
                    </h2>
                  </div>

                  <div className="mt-4 rounded-2xl border border-brand-navy/5 bg-brand-bg p-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                      <span>{SUBJECT_META[subjectId]?.name || subjectId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{chapter?.name || chapterId}</span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] ${
                          isMains
                            ? "border-violet-200 bg-violet-50 text-violet-700"
                            : "border-brand-blue/20 bg-brand-soft text-brand-blue"
                        }`}
                      >
                        {isMains ? "MAINS" : "PRELIMS"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-lg font-extrabold tracking-tight text-brand-navy">
                      {selectedTopic?.name || "Topic"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue transition-colors hover:text-brand-navy motion-reduce:transition-none"
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    <span>Choose another topic</span>
                  </button>

                  {bookSetFields}
                </section>
              ) : (
                <section className={cardClass}>
                  <div className="flex items-center gap-3">
                    <span className={iconBoxClass}>
                      <BookOpen size={19} aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-base font-extrabold text-brand-navy">
                        What are you practising?
                      </h2>
                      <p className="text-xs text-slate-500">
                        Topic select karoge to time aur next question range apne
                        aap suggest hoga.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="subject"
                        className="mb-1.5 block text-xs font-semibold text-slate-600"
                      >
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
                      <label
                        htmlFor="level"
                        className="mb-1.5 block text-xs font-semibold text-slate-600"
                      >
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

                  <div className="mt-3 space-y-3">
                    <div>
                      <label
                        htmlFor="chapter"
                        className="mb-1.5 block text-xs font-semibold text-slate-600"
                      >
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
                      <label
                        htmlFor="topic"
                        className="mb-1.5 block text-xs font-semibold text-slate-600"
                      >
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

                  {bookSetFields}
                </section>
              )}

              {/* QUESTION RANGE */}
              <section className={cardClass}>
                <div className="flex items-center gap-3">
                  <span className={iconBoxClass}>
                    <Hash size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold text-brand-navy">
                      Question Range
                    </h2>
                    <p className="text-xs text-slate-500">
                      Enter the first and last question numbers from your book.
                    </p>
                  </div>
                </div>

                {progress && !reattemptId && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-blue/20 bg-brand-soft/70 px-4 py-3 text-xs text-brand-navy">
                    <div className="flex items-start gap-2">
                      <Sparkles
                        size={15}
                        className="mt-0.5 shrink-0 text-brand-blue"
                        aria-hidden="true"
                      />
                      <div className="leading-5">
                        <span>
                          Last practised:{" "}
                          <strong className="font-bold">
                            Q{progress.lastStart}–{progress.lastEnd}
                          </strong>
                        </span>
                        <span className="block">
                          Next suggested:{" "}
                          <strong className="font-bold">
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-brand-blue/20 bg-white px-3 py-1.5 text-xs font-semibold text-brand-blue shadow-2xs transition-colors hover:border-brand-blue hover:bg-brand-soft motion-reduce:transition-none"
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>Q1 se</span>
                    </button>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-end gap-3">
                  <div>
                    <label
                      htmlFor="startQ"
                      className="mb-1.5 block text-xs font-semibold text-slate-600"
                    >
                      Start
                    </label>
                    <input
                      id="startQ"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      className="w-full rounded-xl border border-brand-navy/10 bg-white px-3 py-3 text-center text-lg font-extrabold tabular-nums text-brand-navy shadow-2xs transition-colors focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
                      value={startQ}
                      onChange={(e) => {
                        setStartQ(e.target.value);
                        setRangeTouched(true);
                      }}
                    />
                  </div>

                  <span className="pb-3.5 text-xs font-bold tracking-widest text-slate-400">
                    TO
                  </span>

                  <div>
                    <label
                      htmlFor="endQ"
                      className="mb-1.5 block text-xs font-semibold text-slate-600"
                    >
                      End
                    </label>
                    <input
                      id="endQ"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      className="w-full rounded-xl border border-brand-navy/10 bg-white px-3 py-3 text-center text-lg font-extrabold tabular-nums text-brand-navy shadow-2xs transition-colors focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
                      value={endQ}
                      onChange={(e) => {
                        setEndQ(e.target.value);
                        setRangeTouched(true);
                      }}
                    />
                  </div>
                </div>

                <div
                  className={`mt-4 rounded-xl border px-3.5 py-2.5 text-center text-xs font-bold ${
                    rangeHasOrderError
                      ? "border-rose-200 bg-rose-50 text-rose-700"
                      : "border-brand-navy/10 bg-brand-bg text-brand-navy"
                  }`}
                >
                  {totalText}
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN */}
            <div className="min-w-0 space-y-5">
              {/* TIMER */}
              <section className={cardClass}>
                <div className="flex items-center gap-3">
                  <span className={iconBoxClass}>
                    <Timer size={19} aria-hidden="true" />
                  </span>
                  <h2 className="text-base font-extrabold text-brand-navy">
                    Timer
                  </h2>
                </div>

                <div
                  role="group"
                  aria-label="Timer mode"
                  className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-brand-bg p-1 ring-1 ring-brand-navy/5"
                >
                  {[
                    ["suggested", "Suggested"],
                    ["manual", "Manual"],
                    ["none", "No limit"],
                  ].map(([key, label]) => {
                    const active = effectiveMode === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={key === "suggested" && !suggestedMins}
                        onClick={() => setTimeMode(key)}
                        className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none sm:text-sm ${
                          active
                            ? "bg-white text-brand-blue shadow-sm ring-1 ring-brand-blue/15"
                            : "text-slate-600 hover:bg-brand-soft hover:text-brand-navy"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {effectiveMode === "suggested" && (
                  <div className="mt-4 rounded-2xl border border-brand-blue/15 bg-brand-soft/60 p-4 text-center">
                    <p className="text-2xl font-extrabold tracking-tight tabular-nums text-brand-blue">
                      {suggestedMins} min
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {perQuestionSec}s per question × {total} questions
                    </p>
                  </div>
                )}

                {effectiveMode === "manual" && (
                  <div className="mt-4 rounded-2xl border border-brand-navy/5 bg-brand-bg p-4">
                    <div className="flex items-center justify-between gap-4">
                      <label
                        htmlFor="manualMins"
                        className="text-sm font-semibold text-slate-700"
                      >
                        Time (minutes)
                      </label>
                      <input
                        id="manualMins"
                        type="number"
                        min="0"
                        inputMode="numeric"
                        placeholder="0"
                        className="w-24 rounded-xl border border-brand-navy/10 bg-white px-3 py-2 text-center text-base font-extrabold tabular-nums text-brand-navy shadow-2xs focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
                        value={manualMins}
                        onChange={(e) => setManualMins(e.target.value)}
                      />
                    </div>
                    {suggestedMins > 0 && (
                      <p className="mt-2.5 text-xs text-slate-500">
                        Suggested: {suggestedMins} min{" "}
                        <button
                          type="button"
                          onClick={() => setManualMins(String(suggestedMins))}
                          className="ml-1 font-semibold text-brand-blue underline underline-offset-2 hover:text-brand-navy"
                        >
                          Use
                        </button>
                      </p>
                    )}
                  </div>
                )}

                {effectiveMode === "none" && (
                  <div className="mt-4 rounded-2xl border border-brand-navy/5 bg-brand-bg p-4 text-center text-xs text-slate-600">
                    Koi limit nahi. Timer sirf tumhara time taken count karega.
                  </div>
                )}

                {timeLimitMins > 0 && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <label
                      htmlFor="timerMode"
                      className="text-sm font-semibold text-slate-700"
                    >
                      When time is up
                    </label>
                    <select
                      id="timerMode"
                      className="rounded-xl border border-brand-navy/10 bg-white px-3.5 py-2 text-sm font-medium text-brand-navy shadow-2xs focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
                      value={timerMode}
                      onChange={(e) => setTimerMode(e.target.value)}
                    >
                      <option value="negative">Negative Timer</option>
                      <option value="autosubmit">Auto Submit</option>
                    </select>
                  </div>
                )}
              </section>

              {/* ERROR ALERT */}
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
                >
                  <AlertCircle
                    size={18}
                    className="mt-0.5 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              )}

              {/* START BUTTON */}
              <button
                type="button"
                onClick={handleStart}
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-brand-blue px-6 py-4 text-base font-bold text-white shadow-sm shadow-brand-blue/20 transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
              >
                <Play size={18} fill="currentColor" aria-hidden="true" />
                <span>
                  Start Practice
                  {timeLimitMins > 0 ? ` (${timeLimitMins} min)` : ""}
                </span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}