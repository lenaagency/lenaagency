"use client";

import { useLayoutEffect, useState } from "react";
import { useReducedMotion } from "motion/react";

/** Arm motion only after hydration so SSR/no-JS HTML stays fully visible. */
export function useMotionReady() {
  const reduce = useReducedMotion();
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    setReady(true);
  }, []);

  return {
    ready,
    reduce: Boolean(reduce),
    animate: ready && !reduce,
  };
}
