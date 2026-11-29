import React from "react";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200/80 bg-white/80">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:px-6 lg:px-8">
        <span>© {new Date().getFullYear()} Bank Exam Practice</span>
        <span>Made for focused exam preparation</span>
      </div>
    </footer>
  );
}