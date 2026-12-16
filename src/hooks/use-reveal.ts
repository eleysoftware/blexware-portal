import { useEffect, useRef } from "react";

/**
 * Fades an element up the first time it scrolls into view.
 * Content stays visible without JavaScript, when it is already on screen at
 * load, and for visitors who prefer reduced motion.
 */
export function useReveal<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;

    el.dataset["reveal"] = "pending";
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          el.dataset["reveal"] = "shown";
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      delete el.dataset["reveal"];
    };
  }, [enabled]);

  return ref;
}

/** Working screens (portals, payments, sign-in) stay still. */
export function isMarketingPath(pathname: string) {
  return !/^\/(admin|portal|invoice|proposal|checkout|auth)(\/|$)/.test(pathname);
}
