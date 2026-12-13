import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Target,
  Trophy,
} from "lucide-react";
import { continueWithGoogle, getAuthErrorMessage } from "../firebase/auth";
import { useAuth } from "../context/AuthContext";

const EXAMS = ["SBI PO", "SBI Clerk", "IBPS PO", "IBPS Clerk", "RRB"];

const FEATURES = [
  {
    icon: BarChart3,
    title: "Track your progress",
    text: "Accuracy and speed for every subject and chapter.",
  },
  {
    icon: Target,
    title: "Fix weak topics",
    text: "See what to revise first and reattempt those sets.",
  },
  {
    icon: Trophy,
    title: "Climb the leaderboard",
    text: "Compare your score with other learners.",
  },
];

function Brand({ light = false }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${
          light ? "bg-white/10 text-white ring-1 ring-white/20" : "bg-[#17295c] text-white"
        }`}
      >
        <GraduationCap size={24} aria-hidden="true" />
      </span>
      <div>
        <p className={`text-lg font-extrabold leading-tight ${light ? "text-white" : "text-[#17295c]"}`}>
          MockBaba
        </p>
        <p className={`text-xs ${light ? "text-slate-300" : "text-slate-500"}`}>
          Practice, improve, succeed
        </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="size-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export default function AuthPage() {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const { currentUser, loading, authError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || "/";

  useEffect(() => {
    if (!loading && currentUser) {
      navigate(redirectTo, { replace: true });
    }
  }, [currentUser, loading, navigate, redirectTo]);

  const handleGoogleAuth = async () => {
    setErrorMsg("");
    setSubmitting(true);
    try {
      await continueWithGoogle();
      // Redirects automatically via useEffect once currentUser updates
    } catch (err) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = errorMsg || authError;
  const isBusy = submitting || loading;

  return (
    <main className="grid min-h-dvh w-full bg-white font-sans text-slate-900 antialiased lg:grid-cols-2">
      {/* Left panel (laptop only) */}
      <section className="relative isolate hidden flex-col justify-between gap-8 overflow-hidden bg-linear-to-br from-[#0d1629] via-[#17295c] to-[#19398f] p-10 text-white lg:flex xl:px-16">
        <div
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:44px_44px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-24 -top-24 -z-10 size-96 rounded-full bg-[#1f8f8b]/30 blur-3xl"
          aria-hidden="true"
        />

        <Brand light />

        <div className="max-w-lg">
          <h2 className="text-4xl font-black leading-tight tracking-tight xl:text-[2.75rem]">
            Crack your bank exam,
            <span className="block text-teal-300">one set at a time.</span>
          </h2>
          <ul className="mt-8 space-y-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li
                key={title}
                className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-4"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-teal-300">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold">{title}</p>
                  <p className="text-xs text-slate-300">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <ul className="flex flex-wrap gap-2" aria-label="Exams covered">
          {EXAMS.map((exam) => (
            <li
              key={exam}
              className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold"
            >
              {exam}
            </li>
          ))}
        </ul>
      </section>

      {/* Sign-in side */}
      <section className="flex min-w-0 flex-col items-center justify-center bg-[#f6f8fc] px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Brand />
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 text-center shadow-xl shadow-slate-900/5 sm:p-10">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#17295c] sm:text-3xl">
              Welcome
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Sign in to track your accuracy, speed, and chapter progress.
            </p>

            {/* Error Alert */}
            {displayError && (
              <div
                role="alert"
                className="mt-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-left text-xs font-medium text-rose-800 sm:text-sm"
              >
                <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{displayError}</span>
              </div>
            )}

            {/* Google Sign-In Button */}
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={isBusy}
              aria-busy={isBusy}
              className="mt-8 flex w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-4 text-sm font-bold text-slate-800 shadow-sm transition-all hover:border-[#354b9c] hover:bg-[#ebf1fc] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {isBusy ? (
                <Loader2 size={18} className="animate-spin text-[#354b9c]" aria-hidden="true" />
              ) : (
                <GoogleIcon />
              )}
              <span>
                {submitting
                  ? "Opening Google..."
                  : loading
                    ? "Checking session..."
                    : "Continue with Google"}
              </span>
            </button>

            {/* Footer Note */}
            <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <CheckCircle2 size={14} className="shrink-0 text-[#1f8f8b]" aria-hidden="true" />
              <span>New users are registered automatically on first sign-in.</span>
            </p>
          </div>

          {/* Exam pills (phones and tablets) */}
          <ul className="mt-6 flex flex-wrap justify-center gap-1.5 lg:hidden" aria-label="Exams covered">
            {EXAMS.map((exam) => (
              <li
                key={exam}
                className="rounded-full border border-[#354b9c]/15 bg-[#ebf1fc] px-2.5 py-1 text-[11px] font-semibold text-[#17295c]"
              >
                {exam}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}