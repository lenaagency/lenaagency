"use client";

import {
  motion,
  type Transition,
  type UseInViewOptions,
  type Variant,
} from "motion/react";
import { useState, type ElementType, type ReactNode } from "react";
import { useMotionReady } from "./useMotionReady";
import { useOnceInView } from "./useOnceInView";

export type InViewProps = {
  children: ReactNode;
  variants?: {
    hidden: Variant;
    visible: Variant;
  };
  transition?: Transition;
  viewOptions?: UseInViewOptions;
  as?: ElementType;
  once?: boolean;
  className?: string;
};

const defaultVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

const MotionArticle = motion.article;
const MotionDiv = motion.div;

/** Motion Primitives In View. */
export function InView({
  children,
  variants = defaultVariants,
  transition,
  viewOptions,
  as = "div",
  once,
  className,
}: InViewProps) {
  const { animate } = useMotionReady();
  const threshold =
    typeof viewOptions?.amount === "number" ? viewOptions.amount : 0.1;
  const { ref, inView } = useOnceInView(animate, threshold);
  const [isViewed, setIsViewed] = useState(false);
  const Tag = as;
  const MotionComponent = as === "article" ? MotionArticle : MotionDiv;

  if (!animate) {
    return (
      <Tag ref={ref} className={className}>
        {children}
      </Tag>
    );
  }

  return (
    <MotionComponent
      ref={ref}
      className={className}
      initial="hidden"
      onAnimationComplete={() => {
        if (once) setIsViewed(true);
      }}
      animate={inView || isViewed ? "visible" : "hidden"}
      variants={variants}
      transition={transition}
    >
      {children}
    </MotionComponent>
  );
}
