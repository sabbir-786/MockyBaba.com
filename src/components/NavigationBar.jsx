import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  FileText,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  Target,
  Trophy,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { path: "/", label: "Home", icon: Home },
  { path: "/statistics", label: "Statistics", icon: BarChart3 },
  { path: "/scorecards", label: "Score Cards", icon: FileText },
  { path: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

export default function NavigationBar() {
  const { userProfile, currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const wrapperRef = useRef(null);

  const displayName =
    userProfile?.displayName ||
    currentUser?.displayName ||
    currentUser?.email?.split("@")[0] ||
    "Aspirant";

  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "A";

  const targetExam = userProfile?.targetExam || "SBI PO / Clerk";

  const isActive = (path) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  // Close menu on route change
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Close menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleNavigate = (path) => {
    setMenuOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-slate-50/90 backdrop-blur-md supports-[backdrop-filter]:bg-slate-50/80">
      <div
        ref={wrapperRef}
        className="relative mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8"
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleNavigate("/")}
          className={`flex min-w-0 items-center gap-3 rounded-xl text-left ${focusRing}`}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600/90 text-white">
            <GraduationCap size={22} strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold tracking-tight text-slate-800 sm:text-base">
              Bank Exam Practice
            </span>
            <span className="hidden text-xs font-medium text-slate-500 lg:block">
              Practice, improve, succeed
            </span>
          </span>
        </button>

        {/* Desktop navigation */}
        <nav
          aria-label="Main"
          className="hidden items-center gap-1 rounded-2xl border border-slate-200 bg-white/70 p-1 md:flex"
        >
          {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
            const active = isActive(path);
            return (
              <button
                key={path}
                type="button"
                onClick={() => handleNavigate(path)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors motion-reduce:transition-none ${focusRing} ${
                  active
                    ? "bg-emerald-100/70 text-emerald-900"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon
                  size={16}
                  className={active ? "text-emerald-700" : "text-slate-400"}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right side */}
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="hidden max-w-44 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-900 xl:flex">
            <Target size={14} className="shrink-0 text-emerald-700" aria-hidden="true" />
            <span className="truncate">{targetExam}</span>
          </span>

          {/* Mobile: hamburger */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className={`flex size-11 items-center justify-center rounded-xl border transition-colors motion-reduce:transition-none md:hidden ${focusRing} ${
              menuOpen
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>

          {/* Desktop: avatar */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Account menu"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className={`hidden size-10 items-center justify-center rounded-full border text-xs font-bold transition-colors motion-reduce:transition-none md:flex ${focusRing} ${
              menuOpen
                ? "border-emerald-300 bg-emerald-100 text-emerald-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            {initials}
          </button>
        </div>

        {/* Dropdown: full-width panel on mobile, compact card on desktop */}
        {menuOpen && (
          <div
            role="menu"
            aria-label="Navigation menu"
            className="absolute inset-x-3 top-full z-50 mt-2 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/5 sm:inset-x-6 md:inset-x-auto md:right-6 md:w-72 lg:right-8"
          >
            {/* User info */}
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-sm font-bold text-emerald-800">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">{displayName}</p>
                <p className="flex items-center gap-1.5 truncate text-xs text-emerald-800">
                  <Target size={12} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{targetExam}</span>
                </p>
              </div>
            </div>

            {/* Links (mobile only; desktop has inline nav) */}
            <div className="mt-2 space-y-1 md:hidden">
              {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
                const active = isActive(path);
                return (
                  <button
                    key={path}
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate(path)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors motion-reduce:transition-none ${focusRing} ${
                      active
                        ? "bg-emerald-100/70 text-emerald-900"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon
                      size={18}
                      className={active ? "text-emerald-700" : "text-slate-400"}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Logout */}
            <div className="mt-2 border-t border-slate-100 pt-2">
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
              >
                <LogOut size={18} aria-hidden="true" />
                <span>Log out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}