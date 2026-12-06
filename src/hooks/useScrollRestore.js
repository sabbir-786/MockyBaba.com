import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Remembers the scroll position of EVERY history entry and restores it on Back.
 *
 *  - Back / Forward / navigate(-1)  (POP)  -> jumps to the exact spot you left.
 *  - Opening something new          (PUSH) -> starts at the top.
 *
 * Works for page changes AND for query-string changes on the same page
 * (e.g. /statistics -> /statistics?subject=reasoning), because the key is
 * react-router's per-entry `location.key`.
 *
 * Usage:  useScrollRestore(!loading);
 * (The old form useScrollRestore(key, ready, restore) still works.)
 */
export default function useScrollRestore(a = true, b) {
  const ready = typeof a === "string" ? Boolean(b) : Boolean(a);

  const location = useLocation();
  const navType = useNavigationType();
  const key = `scroll:${location.key}`;

  const lastY = useRef(0);
  const armed = useRef(false); // true only after the restore step has run

  // Track the current scroll position
  useEffect(() => {
    const onScroll = () => {
      lastY.current = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // When the entry changes (or content becomes ready): restore, and on the way
  // out save the position of the entry we are leaving.
  useEffect(() => {
    if (!ready) return undefined;

    let y = 0;
    if (navType === "POP") {
      try {
        y = Number(sessionStorage.getItem(key)) || 0;
      } catch {
        /* storage blocked */
      }
    }

    let id1;
    let id2;
    id1 = requestAnimationFrame(() => {
      // two frames: let the freshly rendered content finish layout first
      id2 = requestAnimationFrame(() => {
        window.scrollTo(0, y);
        lastY.current = y;
        armed.current = true;
      });
    });

    return () => {
      cancelAnimationFrame(id1);
      cancelAnimationFrame(id2);
      // never overwrite a saved position with 0 before restore has happened
      if (armed.current) {
        try {
          sessionStorage.setItem(key, String(lastY.current));
        } catch {
          /* ignore */
        }
      }
      armed.current = false;
    };
  }, [key, ready, navType]);
}