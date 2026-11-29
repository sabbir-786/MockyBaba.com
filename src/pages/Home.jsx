import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  CheckCircle2,
  ChevronRight,
  Edit3,
  GraduationCap,
  RefreshCw,
  Target,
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
  "border-amber-200 bg-amber-100 text-amber-800",
  "border-slate-300 bg-slate-200 text-slate-800",
  "border-orange-200 bg-orange-100 text-orange-800",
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

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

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

const getAccuracy = ({ correct, graded }) =>
  graded > 0 ? Math.round((correct / graded) * 100) : null;

function StatCard({ icon: Icon, label, value, footnote }) {
  return (
    <article className="flex min-w-0 items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-colors hover:border-emerald-200 sm:p-6">
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
        <Icon size={20} strokeWidth={2} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
        <p className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[28px]">
          {value}
        </p>
        <p className="mt-1 text-xs text-slate-400">{footnote}</p>
      </div>
    </article>
  );
}

function Avatar({ src }) {
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || failedSrc === src) {
    return (
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-500">
        <User size={16} aria-hidden="true" />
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
    <section className="pt-12 sm:pt-14" aria-labelledby="leaderboard-title">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold tracking-[0.17em] text-emerald-600">
            COMMUNITY RANKING
          </p>
          <h2
            id="leaderboard-title"
            className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[30px]"
          >
            Leaderboard<span className="text-emerald-600">.</span>
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Top {HOME_LEADERBOARD_LIMIT} aspirants. Tap a user to view details.
          </p>
        </div>

        <div
          className="grid w-full grid-cols-2 gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs sm:w-auto"
          role="group"
          aria-label="Sort leaderboard"
        >
          {LEADERBOARD_TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                tab === item.value
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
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
              className="mt-3 inline-flex items-center gap-2 font-semibold underline underline-offset-4"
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

              return (
                <li key={user.id}>
                  <button
                    type="button"
                    onClick={() => onOpenUser(user)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600 sm:px-5 ${
                      isMe ? "bg-emerald-50/40" : ""
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold tabular-nums ${
                          RANK_STYLES[index] ||
                          "border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {index + 1}
                      </span>

                      <Avatar src={user.photoURL} />

                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {user.displayName || "Student"}
                          </span>
                          {isMe && (
                            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              You
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {user.totalSets || 0} sets · {user.accuracy || 0}% accuracy
                        </span>
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-extrabold tabular-nums text-slate-900">
                        {tab === "totalMarks"
                          ? `${user.totalMarks ?? 0} pts`
                          : `${user.totalAttempted ?? 0} Qs`}
                      </span>
                      <ChevronRight
                        size={16}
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
          className="flex w-full items-center justify-center gap-2 border-t border-slate-100 bg-emerald-50/60 px-4 py-3 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-600 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600"
        >
          View Top 10 <ArrowRight size={16} aria-hidden="true" />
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
  const totalTopics = summaries.reduce(
    (count, subject) => count + subject.topicCount,
    0
  );
  const overallAccuracy = getAccuracy(totals);
  const statsUnavailable = loadingStats || statsError;

  const openSubject = (subjectId) => navigate(`/subject/${subjectId}`);
  const openStatistics = () => navigate("/statistics");
  const openLeaderboard = () => navigate("/leaderboard");
  const openLeaderboardUser = (user) =>
    navigate(`/leaderboard/${user.userId}`, { state: { profile: user } });

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-10 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <Hero
        firstName={firstName}
        totals={totals}
        overallAccuracy={overallAccuracy}
        statsUnavailable={statsUnavailable}
        onStartPractice={() => openSubject("reasoning")}
        onOpenStatistics={openStatistics}
      />

      {statsError && (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <span>
            Could not load your practice history. Your saved results have not
            been changed.
          </span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="inline-flex items-center gap-2 font-semibold underline underline-offset-4 hover:text-amber-700"
          >
            <RefreshCw size={15} aria-hidden="true" /> Retry
          </button>
        </div>
      )}

      {/* Live Metrics */}
      <section
        className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4"
        aria-label="Your preparation statistics"
      >
        <StatCard
          icon={BarChart3}
          label="Practice sessions"
          value={statsUnavailable ? "—" : formatNumber(totals.sessions)}
          footnote="Tests taken"
        />
        <StatCard
          icon={CheckCircle2}
          label="Questions attempted"
          value={statsUnavailable ? "—" : formatNumber(totals.attempted)}
          footnote="All subjects"
        />
        <StatCard
          icon={Target}
          label="Overall accuracy"
          value={
            statsUnavailable
              ? "—"
              : overallAccuracy === null
                ? "—"
                : `${overallAccuracy}%`
          }
          footnote="Graded answers"
        />
        <StatCard
          icon={BookOpen}
          label="Available topics"
          value={formatNumber(totalTopics)}
          footnote="Your curriculum"
        />
      </section>

      {/* Leaderboard */}
      <HomeLeaderboard
        currentUserId={currentUser?.uid}
        onViewAll={openLeaderboard}
        onOpenUser={openLeaderboardUser}
      />

      {/* Subject Cards */}
      <section
        id="subjects"
        className="scroll-mt-24 pt-12 sm:pt-14"
        aria-labelledby="subject-title"
      >
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.17em] text-emerald-600">
              YOUR LEARNING PATH
            </p>
            <h2
              id="subject-title"
              className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[30px]"
            >
              Choose your practice subject
              <span className="text-emerald-600">.</span>
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Focused question practice for your bank exam preparation.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs">
            <span
              className="size-2 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
            3 practice modes
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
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

      {/* Bottom Light CTA */}
      <section className="mt-10 flex flex-col items-start gap-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-emerald-100 bg-white text-emerald-600 shadow-2xs">
            <GraduationCap size={24} aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-extrabold text-slate-900">
              Consistency makes the difference.
            </h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Practice regularly, review mistakes, and improve speed and
              accuracy.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openSubject("reasoning")}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-bold text-emerald-700 shadow-2xs transition-colors hover:border-emerald-600 hover:bg-emerald-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          Keep practicing <ArrowRight size={16} aria-hidden="true" />
        </button>
      </section>
    </main>
  );
}