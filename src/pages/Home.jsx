import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Brain,
  Calculator,
  ChevronRight,
  Edit3,
  RefreshCw,
  Shield,
  Trophy,
  User,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getUserExamHistory } from "../services/examService";
import { DEFAULT_CHAPTERS } from "../services/topicService";
import { getTopUsers } from "../services/leaderboardService";
import Hero from "../components/Hero";
import SubjectCard from "../components/SubjectCard";

const HOME_LEADERBOARD_LIMIT = 5;

const LEADERBOARD_TABS = [
  { value: "totalMarks", label: "Top Scorers" },
  { value: "totalAttempted", label: "Most Attempted" },
];

const RANK_STYLES = [
  "bg-[#354b9c] text-white border-transparent",
  "bg-slate-200/80 text-slate-700 border-slate-200",
  "bg-orange-100 text-orange-800 border-orange-200",
];

const SUBJECTS = [
  {
    id: "reasoning",
    name: "Reasoning",
    label: "LOGICAL THINKING",
    number: "01",
    icon: Brain,
    description:
      "Practice seating arrangements, puzzles, syllogisms, inequalities, blood relations and series.",
    topics: ["Puzzles", "Syllogism", "Seating"],
  },
  {
    id: "aptitude",
    name: "Quantitative Aptitude",
    label: "NUMERICAL ABILITY",
    number: "02",
    icon: Calculator,
    description:
      "Build speed and accuracy in data interpretation, simplification, number series and arithmetic.",
    topics: ["Data Interpretation", "Arithmetic", "Speed Maths"],
  },
  {
    id: "manual",
    name: "Manual Practice",
    label: "YOUR PRACTICE SPACE",
    number: "03",
    icon: Edit3,
    description:
      "Create custom OMR-style tests with flexible question counts, timers and self-grading.",
    topics: ["Custom Tests", "OMR Sheets", "Self-Grading"],
  },
];

// Subtle math & geometry notebook background watermark
const MATH_PATTERN_BG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='520' height='360' viewBox='0 0 520 360'%3E%3Cg fill='none' stroke='%2394a3b8' stroke-opacity='0.18' stroke-width='1.1'%3E%3Cpath d='M36 220 L120 220 L36 140 Z'/%3E%3Crect x='36' y='208' width='12' height='12'/%3E%3Ccircle cx='420' cy='270' r='34'/%3E%3Ccircle cx='452' cy='270' r='34'/%3E%3Cpath d='M280 55 h-8 v58 h8 M368 55 h8 v58 h-8'/%3E%3C/g%3E%3Cg fill='%2364748b' fill-opacity='0.17' font-family='Georgia, serif' font-style='italic' font-size='14'%3E%3Ctext x='24' y='44'%3Ef(x) = %E2%88%91 x%C2%B2 + 2bx + c%3C/text%3E%3Ctext x='295' y='74' font-style='normal' font-size='12'%3E0  1  1  0%3C/text%3E%3Ctext x='295' y='92' font-style='normal' font-size='12'%3E0  1  0  1%3C/text%3E%3Ctext x='295' y='110' font-style='normal' font-size='12'%3E0  0  1  1%3C/text%3E%3Ctext x='185' y='190'%3E2x + 2xy + 6 = 0%3C/text%3E%3Ctext x='210' y='312'%3E(5, 3, 2, 2, -1, ...)%3C/text%3E%3Ctext x='408' y='275' font-style='normal' font-size='12'%3EA%3C/text%3E%3Ctext x='460' y='275' font-style='normal' font-size='12'%3EB%3C/text%3E%3C/g%3E%3C/svg%3E")`;

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c]";

function getCurriculumCounts(subjectId) {
  const chapters = DEFAULT_CHAPTERS?.[subjectId] || [];
  return {
    chapters: chapters.length,
    topicCount: chapters.reduce(
      (sum, chapter) => sum + (Number(chapter.totalTopics) || 0),
      0
    ),
  };
}

function getAttemptStats(items) {
  return items.reduce(
    (result, attempt) => {
      const correct = Math.max(0, Number(attempt.correctAnswers) || 0);
      const wrong = Math.max(0, Number(attempt.wrongAnswers) || 0);
      result.sessions += 1;
      result.attempted += Math.max(0, Number(attempt.attemptedQuestions) || 0);
      result.correct += correct;
      result.graded += correct + wrong;
      return result;
    },
    { sessions: 0, attempted: 0, correct: 0, graded: 0 }
  );
}

function Avatar({ src, name, isTop }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const initial = (name || "").trim().charAt(0).toUpperCase();

  if (!src || failedSrc === src) {
    return (
      <span
        className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
          isTop
            ? "bg-[#1f8f8b] text-white"
            : "border border-slate-200 bg-slate-100 text-slate-600"
        }`}
      >
        {initial || <User size={16} aria-hidden="true" />}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className="size-9 shrink-0 rounded-full border border-slate-200 object-cover"
    />
  );
}

function HomeLeaderboard({ currentUserId, onViewAll, onOpenUser }) {
  const [tab, setTab] = useState("totalMarks");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);

    (async () => {
      try {
        const data = await getTopUsers(tab);
        if (active) setUsers(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to load leaderboard:", error);
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [tab, currentUserId, retryKey]);

  return (
    <section className="flex min-w-0 flex-col" aria-labelledby="leaderboard-title">
      <div className="mb-4 flex flex-col gap-3">
        <div>
          <h2
            id="leaderboard-title"
            className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900"
          >
            <Trophy size={20} className="text-slate-700" aria-hidden="true" />
            <span>Leaderboard</span>
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">
            Top {HOME_LEADERBOARD_LIMIT} aspirants. Tap a user to view details.
          </p>
        </div>

        <div
          className="grid w-full grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1"
          role="group"
          aria-label="Sort leaderboard"
        >
          {LEADERBOARD_TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none ${focusRing} ${
                tab === item.value
                  ? "bg-[#354b9c] text-white shadow-sm"
                  : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/5">
        {loading ? (
          <p role="status" className="py-10 text-center text-sm text-slate-500">
            Loading leaderboard...
          </p>
        ) : failed ? (
          <div role="alert" className="px-4 py-10 text-center text-sm text-amber-900">
            <p>Could not load the leaderboard.</p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="mt-3 inline-flex cursor-pointer items-center gap-2 font-semibold underline underline-offset-4"
            >
              <RefreshCw size={15} aria-hidden="true" /> Retry
            </button>
          </div>
        ) : users.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">
            No ranked users yet. Finish a practice set to appear here.
          </p>
        ) : (
          <ol className="divide-y divide-slate-100">
            {users.slice(0, HOME_LEADERBOARD_LIMIT).map((user, index) => {
              const isMe = user.userId === currentUserId;
              const isFirst = index === 0;

              return (
                <li key={user.id}>
                  <button
                    type="button"
                    onClick={() => onOpenUser(user)}
                    className={`flex min-h-14 w-full cursor-pointer items-center justify-between gap-2.5 px-3.5 py-3 text-left transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#354b9c] ${
                      isFirst
                        ? "bg-linear-to-r from-[#fef9e6] via-[#fdf3cf] to-[#fcefbf] hover:brightness-[0.98]"
                        : isMe
                          ? "bg-blue-50/60 hover:bg-blue-50"
                          : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${
                          RANK_STYLES[index] ||
                          "border-sky-200/70 bg-sky-50 text-sky-800"
                        }`}
                      >
                        {index + 1}
                      </span>

                      <Avatar
                        src={user.photoURL}
                        name={user.displayName}
                        isTop={isFirst}
                      />

                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {user.displayName || "Student"}
                          </span>
                          {isMe && (
                            <span className="shrink-0 rounded-full bg-amber-200/70 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              You
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[11px] text-slate-600">
                          {user.totalSets || 0} sets, {user.accuracy || 0}% accuracy
                        </span>
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="text-xs font-bold tabular-nums text-slate-900 sm:text-sm">
                        {tab === "totalMarks"
                          ? `${user.totalMarks ?? 0} pts`
                          : `${user.totalAttempted ?? 0} Qs`}
                      </span>
                      <ChevronRight
                        size={15}
                        className="text-slate-400"
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        <button
          type="button"
          onClick={onViewAll}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 border-t border-slate-100 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#354b9c]"
        >
          View Top 10 <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

export default function Home() {
  const { userProfile, currentUser } = useAuth();
  const navigate = useNavigate();

  const [attempts, setAttempts] = useState([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadStats() {
      if (!currentUser?.uid) {
        if (active) {
          setAttempts([]);
          setStatsError(false);
          setLoadingStats(false);
        }
        return;
      }

      setLoadingStats(true);
      setStatsError(false);
      try {
        const history = await getUserExamHistory(currentUser.uid);
        if (active) setAttempts(Array.isArray(history) ? history : []);
      } catch (error) {
        console.error("Failed to load exam history:", error);
        if (active) {
          setAttempts([]);
          setStatsError(true);
        }
      } finally {
        if (active) setLoadingStats(false);
      }
    }

    loadStats();
    return () => {
      active = false;
    };
  }, [currentUser?.uid, reloadKey]);

  const displayName =
    userProfile?.displayName ||
    currentUser?.displayName ||
    currentUser?.email?.split("@")[0] ||
    "Aspirant";
  const firstName = displayName.trim().split(/\s+/)[0] || "Aspirant";

  const summaries = useMemo(
    () =>
      SUBJECTS.map((subject) => ({
        ...subject,
        ...getCurriculumCounts(subject.id),
        ...getAttemptStats(
          attempts.filter(
            (attempt) =>
              String(attempt.subjectId || "").toLowerCase() === subject.id
          )
        ),
      })),
    [attempts]
  );

  const totals = useMemo(() => getAttemptStats(attempts), [attempts]);
  const statsUnavailable = loadingStats || statsError;

  const openSubject = (subjectId) => navigate(`/subject/${subjectId}`);
  const openStatistics = () => navigate("/statistics");
  const openLeaderboard = () => navigate("/leaderboard");
  const openLeaderboardUser = (user) =>
    navigate(`/leaderboard/${user.userId}`, { state: { profile: user } });

  return (
    <main
      className="flex w-full min-w-0 flex-1 flex-col gap-5 bg-[#f6f8fc] px-4 py-4 text-slate-700 sm:px-6 lg:gap-6 lg:px-8 lg:py-5 2xl:px-12"
      style={{ backgroundImage: MATH_PATTERN_BG }}
    >
      <Hero
        firstName={firstName}
        totals={totals}
        statsUnavailable={statsUnavailable}
        onStartPractice={() => openSubject("reasoning")}
        onOpenStatistics={openStatistics}
      />

      {statsError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <span>
            Could not load your practice history. Your saved results have not
            been changed.
          </span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 font-semibold underline underline-offset-4 hover:text-amber-700"
          >
            <RefreshCw size={15} aria-hidden="true" /> Retry
          </button>
        </div>
      )}

      {/* Main area: subjects on the left, leaderboard on the right */}
      <div className="grid min-w-0 flex-1 grid-cols-1 content-start gap-6 lg:grid-cols-12 lg:items-start">
        {/* Subject Cards */}
        <section
          id="subjects"
          className="min-w-0 scroll-mt-24 lg:col-span-8 xl:col-span-9"
          aria-labelledby="subject-title"
        >
          <div className="mb-4">
            <h2
              id="subject-title"
              className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
            >
              Choose your practice subject
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              Focused question practice for your bank exam preparation.
            </p>
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-4">
            {summaries.map((subject) => (
              <SubjectCard
                key={subject.id}
                subject={subject}
                loading={loadingStats}
                failed={statsError}
                onOpen={openSubject}
              />
            ))}
          </div>
        </section>

        {/* Leaderboard */}
        <div className="min-w-0 lg:col-span-4 xl:col-span-3">
          <HomeLeaderboard
            currentUserId={currentUser?.uid}
            onViewAll={openLeaderboard}
            onOpenUser={openLeaderboardUser}
          />
        </div>
      </div>

      {/* Bottom dark CTA banner */}
      <section className="flex flex-col items-start gap-4 rounded-2xl bg-linear-to-r from-[#1a2438] via-[#22304a] to-[#293a59] px-5 py-4 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200">
            <Shield size={20} aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-base font-bold text-white">
              Consistency makes the difference.
            </h3>
            <p className="mt-0.5 text-sm text-slate-300">
              Practice regularly, review mistakes, and improve speed and
              accuracy.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openSubject("reasoning")}
          className="inline-flex min-h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-teal-400/30 bg-[#3a7d8c] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#336e7b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 motion-reduce:transition-none sm:w-auto"
        >
          Keep practicing <ArrowRight size={16} aria-hidden="true" />
        </button>
      </section>
    </main>
  );
}