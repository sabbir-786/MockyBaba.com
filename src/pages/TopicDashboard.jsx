import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  History,
  RefreshCw,
  Search,
  Target,
  Timer,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getUserExamHistory } from "../services/examService";
import {
  getChapterById,
  getTopicsByChapterAndLevel,
  SUBJECT_META,
} from "../services/topicService";

// Same key as ChapterDashboard, so both pages stay in step
const EXAM_KEY = "bankExamTrack";
const EXAMS = [
  { id: "clerk", label: "Clerk" },
  { id: "po", label: "PO" },
];

const loadExam = (fallback) => {
  try {
    const saved = localStorage.getItem(EXAM_KEY);
    if (saved === "clerk" || saved === "po") return saved;
  } catch {
    /* storage blocked: use fallback */
  }
  return fallback === "po" ? "po" : "clerk";
};

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

function getTimestampMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatAttemptDate(ts) {
  const ms = getTimestampMillis(ts);
  if (!ms) return "No attempts yet";
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const EMPTY_TOPIC_STATS = {
  attemptsCount: 0,
  questionsAttempted: 0,
  lastAttemptDate: "No attempts yet",
  lastAttemptScore: "—",
  lastAttemptAccuracy: null,
  avgTimePerQuestion: null,
  bestScore: "—",
  latestMs: 0,
};

function buildTopicStatsMap(attempts, level) {
  const normalizedLevel = level.toLowerCase();
  const grouped = new Map();

  for (const item of attempts) {
    if (
      !item.topicId ||
      String(item.examLevel || "").toLowerCase() !== normalizedLevel
    ) {
      continue;
    }
    const list = grouped.get(item.topicId) || [];
    list.push(item);
    grouped.set(item.topicId, list);
  }

  const statsMap = new Map();

  for (const [topicId, matching] of grouped.entries()) {
    matching.sort(
      (a, b) =>
        getTimestampMillis(b.submittedAt || b.startedAt) -
        getTimestampMillis(a.submittedAt || a.startedAt)
    );

    let questionsAttempted = 0;
    let totalTimeSeconds = 0;
    let bestAttempt = matching[0];

    for (const attempt of matching) {
      const attempted = Math.max(0, Number(attempt.attemptedQuestions ?? 0));
      const timeTaken = Math.max(0, Number(attempt.timeTakenSeconds ?? 0));

      questionsAttempted += attempted;
      totalTimeSeconds += timeTaken;

      const currentCorrect = Number(attempt.correctAnswers ?? 0);
      const bestCorrect = Number(bestAttempt.correctAnswers ?? 0);
      const currentAcc = Number(attempt.accuracy ?? 0);
      const bestAcc = Number(bestAttempt.accuracy ?? 0);

      if (
        currentCorrect > bestCorrect ||
        (currentCorrect === bestCorrect && currentAcc > bestAcc)
      ) {
        bestAttempt = attempt;
      }
    }

    const latest = matching[0];
    const avgTimePerQuestion =
      questionsAttempted > 0
        ? Math.round(totalTimeSeconds / questionsAttempted)
        : null;

    statsMap.set(topicId, {
      attemptsCount: matching.length,
      questionsAttempted,
      lastAttemptDate: formatAttemptDate(latest.submittedAt || latest.startedAt),
      lastAttemptScore: `${latest.correctAnswers ?? 0} / ${latest.totalQuestions ?? 0}`,
      lastAttemptAccuracy:
        latest.accuracy !== undefined && latest.accuracy !== null
          ? Number(latest.accuracy)
          : null,
      avgTimePerQuestion,
      bestScore: `${bestAttempt.correctAnswers ?? 0} / ${bestAttempt.totalQuestions ?? 0}`,
      latestMs: getTimestampMillis(latest.submittedAt || latest.startedAt),
    });
  }

  return statsMap;
}

function TopicCardSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading topics"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-3xl border border-brand-navy/10 bg-white p-5 shadow-sm shadow-brand-navy/5 motion-reduce:animate-none"
        >
          <div className="flex items-center justify-between">
            <div className="h-4 w-20 rounded-md bg-brand-soft" />
            <div className="h-5 w-20 rounded-full bg-brand-soft" />
          </div>
          <div className="mt-4 h-6 w-3/4 rounded-md bg-brand-soft" />
          <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-2xl bg-brand-bg p-3.5">
            {Array.from({ length: 6 }).map((__, i) => (
              <div key={i} className="h-9 rounded-lg bg-brand-soft" />
            ))}
          </div>
          <div className="mt-5 h-11 w-full rounded-xl bg-brand-soft" />
        </div>
      ))}
    </div>
  );
}

export default function TopicDashboard() {
  const { chapterId, level } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();

  const normalizedLevel =
    (level || "prelims").toLowerCase() === "mains" ? "mains" : "prelims";
  const isPrelims = normalizedLevel === "prelims";

  const initialChapter = location.state?.chapter || null;

  const [chapter, setChapter] = useState(initialChapter);
  const [topics, setTopics] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [exam, setExam] = useState(() => loadExam(location.state?.track));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const examLabel = exam === "po" ? "PO" : "Clerk";

  useEffect(() => {
    try {
      localStorage.setItem(EXAM_KEY, exam);
    } catch {
      /* storage blocked: ignore */
    }
  }, [exam]);

  useEffect(() => {
    let isMounted = true;

    async function loadTopicDashboard() {
      setLoading(true);
      setLoadError(false);
      try {
        const [chapterData, topicList, history] = await Promise.all([
          initialChapter
            ? Promise.resolve(initialChapter)
            : getChapterById(chapterId),
          getTopicsByChapterAndLevel(chapterId, normalizedLevel),
          currentUser?.uid
            ? getUserExamHistory(currentUser.uid)
            : Promise.resolve([]),
        ]);

        if (isMounted) {
          setChapter(
            chapterData || {
              id: chapterId,
              subjectId: location.state?.subjectId || "reasoning",
              name: chapterId.replace(/_/g, " "),
            }
          );
          setTopics(Array.isArray(topicList) ? topicList : []);
          setAttempts(Array.isArray(history) ? history : []);
        }
      } catch (err) {
        console.error("Failed to load topic dashboard:", err);
        if (isMounted) setLoadError(true);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadTopicDashboard();
    return () => {
      isMounted = false;
    };
  }, [
    chapterId,
    normalizedLevel,
    currentUser?.uid,
    initialChapter,
    location.state?.subjectId,
    reloadKey,
  ]);

  const subjectId = (
    chapter?.subjectId ||
    location.state?.subjectId ||
    "reasoning"
  ).toLowerCase();
  const subjectName = SUBJECT_META[subjectId]?.name || subjectId;

  const topicStatsMap = useMemo(
    () => buildTopicStatsMap(attempts, normalizedLevel),
    [attempts, normalizedLevel]
  );

  // Topics that belong to the selected exam
  const examTopics = useMemo(
    () =>
      topics.filter(
        (t) => !t.track || t.track === "both" || t.track === exam
      ),
    [topics, exam]
  );

  // The topic in this chapter + level that the user practiced most recently
  const lastPracticed = useMemo(() => {
    let bestTopic = null;
    let bestMs = 0;
    for (const t of examTopics) {
      const ms = topicStatsMap.get(t.id)?.latestMs ?? 0;
      if (ms > bestMs) {
        bestMs = ms;
        bestTopic = t;
      }
    }
    return bestTopic ? { topic: bestTopic, ms: bestMs } : null;
  }, [examTopics, topicStatsMap]);

  const filteredTopics = useMemo(() => {
    const queryText = searchTerm.trim().toLowerCase();
    if (!queryText) return examTopics;
    return examTopics.filter((t) =>
      String(t.name || "").toLowerCase().includes(queryText)
    );
  }, [examTopics, searchTerm]);

  return (
    <div className="flex min-h-screen w-full flex-col bg-brand-bg font-sans text-brand-navy antialiased">
      {/* Sticky Light Header */}
      <header className="sticky top-0 z-40 border-b border-brand-navy/10 bg-white/85 backdrop-blur-md supports-[backdrop-filter]:bg-white/75">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 2xl:px-12">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() =>
                navigate(`/chapter/${chapterId}`, {
                  state: { subjectId, chapter },
                })
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-navy/10 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none sm:text-sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Chapter</span>
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-xs font-semibold text-slate-500">
                  {subjectName}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] ${
                    isPrelims
                      ? "border-brand-blue/20 bg-brand-soft text-brand-blue"
                      : "border-violet-200 bg-violet-50 text-violet-700"
                  }`}
                >
                  {examLabel.toUpperCase()} {normalizedLevel.toUpperCase()}
                </span>
              </div>
              <h1 className="mt-0.5 truncate text-base font-extrabold tracking-tight text-brand-navy sm:text-lg">
                {chapter?.name || "Topics"} — {isPrelims ? "Prelims" : "Mains"}
              </h1>
            </div>
          </div>

          {/* CLERK | PO Selector */}
          <div
            role="group"
            aria-label="Target exam"
            className="flex shrink-0 gap-1 rounded-xl border border-brand-navy/10 bg-white p-1"
          >
            {EXAMS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={exam === id}
                onClick={() => setExam(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-brand-blue sm:text-sm ${
                  exam === id
                    ? "bg-brand-blue text-white"
                    : "text-slate-600 hover:bg-brand-soft"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full min-w-0 flex-1 px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:px-8 2xl:px-12">
        {loadError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          >
            <span>Could not load topics and performance stats. Please try again.</span>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-4 hover:text-amber-700"
            >
              <RefreshCw size={15} aria-hidden="true" /> Retry
            </button>
          </div>
        )}

        {/* Section Header + Search */}
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p
              className={`text-[11px] font-bold tracking-[0.16em] ${
                isPrelims ? "text-brand-blue" : "text-violet-600"
              }`}
            >
              {examLabel.toUpperCase()} {isPrelims ? "PRELIMS" : "MAINS"} PRACTICE
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-brand-navy">
              Topic-Wise Dashboard
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {formatNumber(examTopics.length)} topics available for {examLabel}{" "}
              {isPrelims ? "Prelims" : "Mains"}. Select a topic to configure
              practice.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search topics..."
              aria-label="Search topics"
              className="w-full rounded-xl border border-brand-navy/10 bg-white py-2.5 pl-10 pr-9 text-sm text-brand-navy placeholder:text-slate-400 shadow-2xs transition-colors focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-brand-soft hover:text-brand-blue"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Legend + last practiced reminder */}
        {!loading && examTopics.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-brand-navy/10 bg-white px-4 py-3 text-xs shadow-sm shadow-brand-navy/5">
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-slate-600">
              <li className="flex items-center gap-2">
                <span className="size-3 rounded-full border border-brand-navy/15 bg-white" aria-hidden="true" />
                Not attempted
              </li>
              <li className="flex items-center gap-2">
                <span className="size-3 rounded-full border border-emerald-300 bg-emerald-100" aria-hidden="true" />
                Attempted
              </li>
              <li className="flex items-center gap-2">
                <span className="size-3 rounded-full border border-amber-400 bg-amber-200" aria-hidden="true" />
                Last practiced
              </li>
            </ul>

            {lastPracticed && (
              <p className="flex min-w-0 items-center gap-2 font-medium text-amber-800">
                <History size={14} className="shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Last practiced: <strong>{lastPracticed.topic.name}</strong> ·{" "}
                  {formatAttemptDate(lastPracticed.ms)}
                </span>
              </p>
            )}
          </div>
        )}

        {/* Topics Grid */}
        {loading ? (
          <TopicCardSkeleton />
        ) : filteredTopics.length === 0 ? (
          <div className="rounded-3xl border border-brand-navy/10 bg-white px-6 py-12 text-center shadow-sm shadow-brand-navy/5">
            <p className="text-sm font-medium text-slate-600">
              {searchTerm
                ? `No topics found matching "${searchTerm}".`
                : `No topics configured for ${examLabel} ${normalizedLevel.toUpperCase()} yet.`}
            </p>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-brand-blue/20 bg-brand-soft px-4 py-2 text-xs font-semibold text-brand-blue transition-colors hover:bg-brand-blue hover:text-white motion-reduce:transition-none"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filteredTopics.map((topic) => {
              const stats = topicStatsMap.get(topic.id) || EMPTY_TOPIC_STATS;
              const topicNum = String(examTopics.indexOf(topic) + 1).padStart(2, "0");
              const isAttempted = stats.attemptsCount > 0;
              const isLast = lastPracticed?.topic.id === topic.id;

              const cardTone = isLast
                ? "border-amber-300 bg-amber-50/60 ring-2 ring-amber-200 hover:border-amber-400 hover:shadow-amber-200/50"
                : isAttempted
                  ? "border-emerald-200 bg-emerald-50/40 hover:border-emerald-300 hover:shadow-emerald-200/40"
                  : "border-brand-navy/10 bg-white hover:border-brand-blue/40 hover:shadow-brand-blue/10";

              const panelTone = isLast
                ? "border-amber-100 bg-white/80"
                : isAttempted
                  ? "border-emerald-100 bg-white/80"
                  : "border-brand-navy/5 bg-brand-bg";

              return (
                <article
                  key={topic.id}
                  className={`group flex flex-col justify-between rounded-3xl border p-5 shadow-sm shadow-brand-navy/5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none motion-reduce:transition-none ${cardTone}`}
                >
                  <div>
                    {/* Header Row */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold tracking-[0.14em] ${
                          isPrelims ? "text-brand-blue" : "text-violet-600"
                        }`}
                      >
                        TOPIC {topicNum}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-full border border-brand-navy/10 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        <Timer size={12} className="text-slate-400" aria-hidden="true" />
                        {topic.defaultTimePerQuestionSeconds
                          ? `${topic.defaultTimePerQuestionSeconds}s / Q`
                          : "No default timer"}
                      </span>
                    </div>

                    {/* Status badge */}
                    <div className="mt-3 min-h-6">
                      {isLast ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                          <History size={12} aria-hidden="true" />
                          Last practiced
                        </span>
                      ) : isAttempted ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 size={12} aria-hidden="true" />
                          Attempted · {formatNumber(stats.attemptsCount)}×
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-brand-navy/10 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                          Not attempted
                        </span>
                      )}
                    </div>

                    {/* Topic Name */}
                    <h3 className="mt-2 text-lg font-extrabold tracking-tight text-brand-navy">
                      {topic.name}
                    </h3>

                    {/* Metrics Grid */}
                    <div
                      className={`mt-4 grid grid-cols-2 gap-3 rounded-2xl border p-3.5 text-xs ${panelTone}`}
                    >
                      <div>
                        <span className="flex items-center gap-1 text-slate-500">
                          <CheckCircle2 size={12} className="text-slate-400" aria-hidden="true" />
                          Attempted
                        </span>
                        <strong className="mt-0.5 block text-sm font-extrabold tabular-nums text-brand-navy">
                          {formatNumber(stats.questionsAttempted)} Qs
                        </strong>
                      </div>

                      <div>
                        <span className="flex items-center gap-1 text-slate-500">
                          <Calendar size={12} className="text-slate-400" aria-hidden="true" />
                          Last Attempt
                        </span>
                        <strong className="mt-0.5 block truncate text-xs font-bold text-slate-800 sm:text-sm">
                          {stats.lastAttemptDate}
                        </strong>
                      </div>

                      <div>
                        <span className="block text-slate-500">Last Score</span>
                        <strong className="mt-0.5 block text-sm font-extrabold tabular-nums text-brand-navy">
                          {stats.lastAttemptScore}
                        </strong>
                      </div>

                      <div>
                        <span className="flex items-center gap-1 text-slate-500">
                          <Target size={12} className="text-slate-400" aria-hidden="true" />
                          Last Accuracy
                        </span>
                        <strong
                          className={`mt-0.5 block text-sm font-extrabold tabular-nums ${
                            stats.lastAttemptAccuracy !== null &&
                            stats.lastAttemptAccuracy >= 75
                              ? "text-emerald-600"
                              : "text-brand-navy"
                          }`}
                        >
                          {stats.lastAttemptAccuracy !== null
                            ? `${stats.lastAttemptAccuracy}%`
                            : "—"}
                        </strong>
                      </div>

                      <div>
                        <span className="flex items-center gap-1 text-slate-500">
                          <Clock size={12} className="text-slate-400" aria-hidden="true" />
                          Avg Time / Q
                        </span>
                        <strong className="mt-0.5 block text-sm font-extrabold tabular-nums text-brand-navy">
                          {stats.avgTimePerQuestion !== null
                            ? `${stats.avgTimePerQuestion}s`
                            : "—"}
                        </strong>
                      </div>

                      <div>
                        <span className="flex items-center gap-1 text-slate-500">
                          <Award size={12} className="text-slate-400" aria-hidden="true" />
                          Best Score
                        </span>
                        <strong
                          className={`mt-0.5 block text-sm font-extrabold tabular-nums ${
                            isPrelims ? "text-brand-blue" : "text-violet-700"
                          }`}
                        >
                          {stats.bestScore}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Action Button */}
                  <button
                    type="button"
                    onClick={() =>
                      navigate("/practice/setup", {
                        state: {
                          subjectId,
                          chapter,
                          topic,
                          examLevel: normalizedLevel,
                          track: exam,
                        },
                      })
                    }
                    className={`mt-5 flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none ${
                      isPrelims
                        ? "border-brand-blue/20 bg-brand-soft text-brand-blue hover:border-brand-blue hover:bg-brand-blue hover:text-white focus-visible:outline-brand-blue"
                        : "border-violet-200 bg-violet-50 text-violet-700 hover:border-violet-600 hover:bg-violet-600 hover:text-white focus-visible:outline-violet-600"
                    }`}
                  >
                    <span>Configure &amp; Practice</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}