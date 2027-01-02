"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

type AnimatedFilterPillsProps = {
  layoutId: string;
  active: boolean;
  children: ReactNode;
  className?: string;
  onClick: () => void;
  ariaPressed: boolean;
};

/** Aceternity Tabs sliding background, 0.25s, without content motion. */
export default function AnimatedFilterPills({
  layoutId,
  active,
  children,
  className = "",
  onClick,
  ariaPressed,
}: AnimatedFilterPillsProps) {
  const reduce = useReducedMotion();

  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      aria-pressed={ariaPressed}
    >
      {active && !reduce ? (
        <motion.span
          layoutId={layoutId}
          className="pill-slide"
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
      {children}
    </button>
  );
}
