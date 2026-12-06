import { useEffect, useState } from "react";

/**
 * useState that survives leaving the page and coming back (same tab).
 *
 * `restore` should be true only when the user is coming BACK to the page
 * (router navigation type "POP": browser Back, navigate(-1), refresh).
 * On a fresh visit (navbar click, PUSH) pass false so old filters
 * do not reappear. The value is still written, so it is ready for the next Back.
 */
export default function usePersistedState(key, initial, restore = true) {
  const [value, setValue] = useState(() => {
    if (restore) {
      try {
        const raw = sessionStorage.getItem(key);
        if (raw != null) return JSON.parse(raw);
      } catch {
        /* storage blocked or bad JSON: fall through to initial */
      }
    }
    return typeof initial === "function" ? initial() : initial;
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore quota / private mode errors */
    }
  }, [key, value]);

  return [value, setValue];
}