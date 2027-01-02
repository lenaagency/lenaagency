"use client";

import { motion } from "motion/react";
import { useLayoutEffect, type ReactNode } from "react";
import { useMotionReady } from "./useMotionReady";
import { releaseMotionPending } from "./releaseMotionPending";

type FadeInProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
};

/** Opacity-only fade used for the hero lead line. */
export default function FadeIn({
  children,
  className = "",
  delay = 0.3,
  duration = 0.5,
}: FadeInProps) {
  const { animate } = useMotionReady();

  useLayoutEffect(() => {
    if (animate) releaseMotionPending();
  }, [animate]);

  if (!animate) {
    return <p className={className}>{children}</p>;
  }

  return (
    <motion.p
      className={className}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration, delay, ease: [0.215, 0.61, 0.355, 1] }}
    >
      {children}
    </motion.p>
  );
}
