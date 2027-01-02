"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

type AnimateButtonProps = {
  children: ReactNode;
  className?: string;
  hoverScale?: number;
  tapScale?: number;
};

/** Animate UI Button hover/tap scale, wrapping the existing control. */
export default function AnimateButton({
  children,
  className = "",
  hoverScale = 1.02,
  tapScale = 0.97,
}: AnimateButtonProps) {
  const reduce = useReducedMotion();

  if (reduce) {
    return <>{children}</>;
  }

  return (
    <motion.span
      className={`motion-scale${className ? ` ${className}` : ""}`}
      whileHover={{ scale: hoverScale }}
      whileTap={{ scale: tapScale }}
      transition={{ duration: 0.15 }}
    >
      {children}
    </motion.span>
  );
}
