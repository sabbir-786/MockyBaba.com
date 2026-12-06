import { useEffect, useRef } from "react";

/**
 * Saves window scroll position when the page unmounts and restores it once
 * the content is ready (data loaded), so Back lands on the exact same spot.
 *
 * key     sessionStorage key
 * ready   true when the page content has rendered (e.g. !loading)
 * restore true only on Back navigation (see usePersistedState)
 */
export default function useScrollRestore(key, ready, restore = true) {
  const lastY = useRef(0);
  const readyRef = useRef(false);
  const restored = useRef(false);

  readyRef.current = ready;

  // Track scroll; save on unmount (cleanup runs before the next page mounts)
  useEffect(() => {
    const onScroll = () => {
      lastY.current = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (!readyRef.current) return; // never overwrite with 0 from an unloaded page
      try {
        sessionStorage.setItem(key, String(lastY.current));
      } catch {
        /* ignore */
      }
    };
  }, [key]);

  // Restore once, after content exists. Two frames lets layout settle first.
  useEffect(() => {
    if (!ready || restored.current) return;
    restored.current = true;
    if (!restore) return;

    let y = 0;
    try {
      y = Number(sessionStorage.getItem(key)) || 0;
    } catch {
      /* ignore */
    }
    if (!y) return;

    requestAnimationFrame(() =>
      requestAnimationFrame(() => window.scrollTo(0, y))
    );
  }, [ready, restore, key]);
}