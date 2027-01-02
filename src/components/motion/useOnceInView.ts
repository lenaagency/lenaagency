"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Observe the mounted node after motion is armed. Survives SSR → client swaps. */
export function useOnceInView(enabled: boolean, threshold = 0.1) {
  const nodeRef = useRef<HTMLElement | null>(null);
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);

  const setRef = useCallback((next: HTMLElement | null) => {
    nodeRef.current = next;
    setNode(next);
  }, []);

  useEffect(() => {
    if (!enabled || inView || !node) return;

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
  }, [enabled, inView, node, threshold]);

  return { ref: setRef, inView };
}
