"use client";

import { motion } from "motion/react";
import {
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";
import { useMotionReady } from "./useMotionReady";
import { useOnceInView } from "./useOnceInView";

type FadeContentProps = {
  children: ReactNode;
  className?: string;
  as?: ElementType;
  duration?: number;
  delay?: number;
  y?: number;
  threshold?: number;
  once?: boolean;
  style?: CSSProperties;
};

const MotionArticle = motion.article;
const MotionDiv = motion.div;

/** React Bits Fade Content timing, motion/react instead of GSAP. */
export default function FadeContent({
  children,
  className = "",
  as = "div",
  duration = 0.5,
  delay = 0,
  y = 12,
  threshold = 0.1,
  once = true,
  style,
}: FadeContentProps) {
  const { animate } = useMotionReady();
  const { ref, inView } = useOnceInView(animate && once, threshold);
  const [done, setDone] = useState(false);
  const Tag = as;
  const MotionTag = as === "article" ? MotionArticle : MotionDiv;

  if (!animate) {
    return (
      <Tag ref={ref} className={className} style={style}>
        {children}
      </Tag>
    );
  }

  return (
    <MotionTag
      ref={ref}
      className={className}
      initial={{ opacity: 0, y }}
      animate={inView || done ? { opacity: 1, y: 0 } : { opacity: 0, y }}
      transition={{ duration, delay, ease: [0.215, 0.61, 0.355, 1] }}
      onAnimationComplete={() => setDone(true)}
      style={done ? { ...style, transform: "none" } : style}
    >
      {children}
    </MotionTag>
  );
}
