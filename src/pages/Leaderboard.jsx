import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  ListChecks,
  Loader2,
  Trophy,
  User,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getTopUsers, syncUserLeaderboard } from "../services/leaderboardService";
import banner from "../assets/hero.svg";

// Accuracy = (Correct Answers ÷ Total Attempted Questions) × 100
// Calculated from the saved totals, so an old saved accuracy value is ignored.
// If a record has no totals, the saved value is shown.
const accuracyOf = (u) => {
  if (typeof u.totalCorrect !== "number" || typeof u.totalAttempted !== "number") {
    return u.accuracy || 0;
  }
  return u.totalAttempted > 0
    ? Math.round((u.totalCorrect / u.totalAttempted) * 100)
    : 0;
};

export default function Leaderboard() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [tab, setTab] = useState("totalMarks"); // totalMarks | totalAttempted
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    (async () => {
      try {
        if (currentUser?.uid) {
          await syncUserLeaderboard(currentUser).catch(() => {});
        }
        // Make sure limit(10) is removed inside getTopUsers
        const data = await getTopUsers(tab);
        if (!cancelled) setUsers(data);
      } catch (err) {
        console.error("Failed to load leaderboard:", err);
        if (!cancelled)
          setError("Leaderboard load nahi hua. Internet ya Firestore rules check karo.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tab, currentUser]);

  return (
    <main className="flex w-full min-w-0 flex-1 flex-col gap-4 bg-[#f6f8fc] px-4 pb-16 pt-4 text-slate-700 sm:px-6 lg:px-8 lg:pt-5 2xl:px-12">
      {/* Banner header */}
      <section
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#17295c] bg-cover bg-right px-5 py-5 text-white shadow-md shadow-slate-900/10 sm:px-6"
        style={{ backgroundImage: `url(${banner})` }}
      >
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label="Back to Home"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:px-3 sm:text-sm"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Home</span>
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">
              Leaderboard
            </h1>
            <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
              Tap any user to view their topics and last attempt
            </p>
          </div>
        </div>

        {!loading && !error && users.length > 0 && (
          <span className="shrink-0 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold tabular-nums">
            {users.length} {users.length === 1 ? "User" : "Users"}
          </span>
        )}
      </section>

      <div className="mx-auto w-full max-w-4xl space-y-4">
        {/* Sort Tabs */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setTab("totalMarks")}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors sm:text-sm ${
              tab === "totalMarks"
                ? "bg-[#354b9c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Trophy size={15} aria-hidden="true" />
            <span>Top Scorers</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("totalAttempted")}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors sm:text-sm ${
              tab === "totalAttempted"
                ? "bg-[#354b9c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <ListChecks size={15} aria-hidden="true" />
            <span>Most Attempted</span>
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-20 text-sm font-medium text-slate-500">
            <Loader2 size={18} className="animate-spin" />
            Loading Leaderboard...
          </div>
        )}

        {!loading && error && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && users.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No ranked users yet. Finish a practice set to appear here.
          </div>
        )}

        {!loading && !error && users.length > 0 && (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
            {users.map((u, idx) => {
              const rank = idx + 1;
              const isMe = u.userId === currentUser?.uid;
              const rankBadge =
                rank === 1
                  ? "bg-amber-100 text-amber-800 border-amber-200"
                  : rank === 2
                    ? "bg-slate-200 text-slate-800 border-slate-300"
                    : rank === 3
                      ? "bg-orange-100 text-orange-800 border-orange-200"
                      : "bg-slate-50 text-slate-600 border-slate-200";

              return (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/leaderboard/${u.userId}`, { state: { profile: u } })
                    }
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#ebf1fc]/60 ${
                      isMe ? "bg-[#ebf1fc]/50" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold tabular-nums ${rankBadge}`}
                      >
                        {rank}
                      </span>

                      {u.photoURL ? (
                        <img
                          src={u.photoURL}
                          alt={u.displayName}
                          className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-500">
                          <User size={16} />
                        </div>
                      )}

                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#17295c]">
                          {u.displayName || "Student"}
                          {isMe && (
                            <span className="ml-1.5 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-[#1f8f8b]">
                              You
                            </span>
                          )}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {u.totalSets || 0} sets · {accuracyOf(u)}% accuracy
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <div className="text-right">
                        <p className="text-sm font-extrabold tabular-nums text-[#17295c]">
                          {tab === "totalMarks"
                            ? `${u.totalMarks ?? 0} pts`
                            : `${u.totalAttempted ?? 0} Qs`}
                        </p>
                        <p className="text-[11px] tabular-nums text-slate-500">
                          {tab === "totalMarks"
                            ? `${u.totalAttempted ?? 0} attempted`
                            : `${u.totalMarks ?? 0} pts`}
                        </p>
                      </div>
                      <ChevronRight size={16} className="text-slate-400" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}