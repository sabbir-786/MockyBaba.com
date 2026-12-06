import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  FileText,
  Home,
  LogOut,
  Menu,
  Target,
  Trophy,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import logo from "../assets/logo.png";

const NAV_ITEMS = [
  { path: "/", label: "Home", icon: Home },
  { path: "/statistics", label: "Statistics", icon: BarChart3 },
  { path: "/scorecards", label: "Score Cards", icon: FileText },
  { path: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";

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
    <header className="sticky top-0 z-40 w-full border-b border-brand-navy/10 bg-white/85 backdrop-blur-md supports-[backdrop-filter]:bg-white/75">
      <div
        ref={wrapperRef}
        className="relative flex w-full items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8 2xl:px-12"
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleNavigate("/")}
          className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-xl text-left ${focusRing}`}
        >
          <img
            src={logo}
            alt=""
            className="size-11 shrink-0 rounded-xl object-contain ring-1 ring-brand-navy/10"
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold tracking-tight text-brand-navy sm:text-base">
              MockBaba
            </span>
            <span className="hidden text-xs font-medium text-slate-500 lg:block">
              Practice, improve, succeed
            </span>
          </span>
        </button>

        {/* Desktop navigation */}
        <nav
          aria-label="Main"
          className="hidden items-center gap-1 rounded-2xl border border-brand-navy/10 bg-brand-bg p-1 md:flex"
        >
          {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
            const active = isActive(path);
            return (
              <button
                key={path}
                type="button"
                onClick={() => handleNavigate(path)}
                aria-current={active ? "page" : undefined}
                className={`flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors motion-reduce:transition-none ${focusRing} ${
                  active
                    ? "bg-white text-brand-blue shadow-sm ring-1 ring-brand-blue/15"
                    : "text-slate-600 hover:bg-brand-soft hover:text-brand-navy"
                }`}
              >
                <Icon
                  size={16}
                  className={active ? "text-brand-blue" : "text-slate-400"}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right side */}
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="hidden max-w-44 items-center gap-2 rounded-full border border-brand-blue/20 bg-brand-soft px-3 py-1.5 text-xs font-medium text-brand-navy xl:flex">
            <Target
              size={14}
              className="shrink-0 text-brand-blue"
              aria-hidden="true"
            />
            <span className="truncate">{targetExam}</span>
          </span>

          {/* Mobile: hamburger */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className={`flex size-11 cursor-pointer items-center justify-center rounded-xl border transition-colors motion-reduce:transition-none md:hidden ${focusRing} ${
              menuOpen
                ? "border-brand-blue/30 bg-brand-soft text-brand-blue"
                : "border-brand-navy/10 bg-white text-slate-600 hover:bg-brand-soft"
            }`}
          >
            {menuOpen ? (
              <X size={20} aria-hidden="true" />
            ) : (
              <Menu size={20} aria-hidden="true" />
            )}
          </button>

          {/* Desktop: avatar */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Account menu"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className={`hidden size-10 cursor-pointer items-center justify-center rounded-full border text-xs font-bold transition-colors motion-reduce:transition-none md:flex ${focusRing} ${
              menuOpen
                ? "border-brand-blue/40 bg-brand-blue/15 text-brand-blue"
                : "border-brand-blue/20 bg-brand-soft text-brand-blue hover:bg-brand-blue/15"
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
            className="absolute inset-x-3 top-full z-50 mt-2 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border border-brand-navy/10 bg-white p-2 shadow-lg shadow-brand-navy/5 sm:inset-x-6 md:inset-x-auto md:right-6 md:w-72 lg:right-8 2xl:right-12"
          >
            {/* User info */}
            <div className="flex items-center gap-3 rounded-xl bg-brand-bg px-3 py-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-brand-blue/20 bg-brand-soft text-sm font-bold text-brand-blue">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-brand-navy">
                  {displayName}
                </p>
                <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                  <Target
                    size={12}
                    className="shrink-0 text-brand-blue"
                    aria-hidden="true"
                  />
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
                    className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors motion-reduce:transition-none ${focusRing} ${
                      active
                        ? "bg-brand-soft text-brand-blue"
                        : "text-slate-700 hover:bg-brand-bg"
                    }`}
                  >
                    <Icon
                      size={18}
                      className={active ? "text-brand-blue" : "text-slate-400"}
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
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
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