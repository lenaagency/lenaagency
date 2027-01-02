"use client";

import { motion } from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";
import { useMotionReady } from "./useMotionReady";
import { useOnceInView } from "./useOnceInView";
import { claimStaggerDelay } from "./staggerDelay";

type FadeContentProps = {
  children: ReactNode;
  className?: string;
  as?: ElementType;
  duration?: number;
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
  y = 12,
  threshold = 0.1,
  once = true,
  style,
}: FadeContentProps) {
  const { animate } = useMotionReady();
  const { ref, inView } = useOnceInView(animate && once, threshold);
  const nodeRef = useRef<HTMLElement | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [play, setPlay] = useState(false);
  const [stagger, setStagger] = useState(0);
  const Tag = as;
  const MotionTag = as === "article" ? MotionArticle : MotionDiv;

  const setRefs = (node: HTMLElement | null) => {
    nodeRef.current = node;
    ref(node);
  };

  useEffect(() => {
    if (!animate || !inView || play) return;
    const node = nodeRef.current;
    if (!node) {
      setPlay(true);
      return;
    }
    setStagger(claimStaggerDelay(node));
    setPlay(true);
  }, [animate, inView, play]);

  if (!animate) {
    return (
      <Tag ref={setRefs} className={className} style={style}>
        {children}
      </Tag>
    );
  }

  return (
    <MotionTag
      ref={setRefs}
      className={className}
      initial={{ opacity: 0, y }}
      animate={play ? { opacity: 1, y: 0 } : { opacity: 0, y }}
      transition={{ duration, delay: stagger, ease: [0.215, 0.61, 0.355, 1] }}
      onAnimationComplete={() => {
        if (play) setRevealed(true);
      }}
      style={revealed ? { ...style, transform: "none" } : style}
    >
      {children}
    </MotionTag>
  );
}
