"use client";

import { useEffect, useRef, useState } from "react";

/** Observe the mounted node after motion is armed. Survives SSR → client swaps. */
export function useOnceInView(enabled: boolean, threshold = 0.1) {
  const ref = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  const setRef = (node: HTMLElement | null) => {
    ref.current = node;
  };

  useEffect(() => {
    if (!enabled || inView) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, inView, threshold]);

  return { ref: setRef, inView };
}
