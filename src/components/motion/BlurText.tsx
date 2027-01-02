"use client";

import { motion, type Transition } from "motion/react";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ElementType,
} from "react";
import { useMotionReady } from "./useMotionReady";
import { releaseMotionPending } from "./releaseMotionPending";

type Snapshot = Record<string, string | number>;

type BlurTextProps = {
  text?: string;
  delay?: number;
  className?: string;
  animateBy?: "words" | "letters";
  direction?: "top" | "bottom";
  threshold?: number;
  rootMargin?: string;
  animationFrom?: Snapshot;
  animationTo?: Snapshot[];
  easing?: (t: number) => number;
  onAnimationComplete?: () => void;
  stepDuration?: number;
  as?: ElementType;
  startIndex?: number;
};

const buildKeyframes = (
  from: Snapshot,
  steps: Snapshot[]
): Record<string, Array<string | number>> => {
  const keys = new Set([...Object.keys(from), ...steps.flatMap((s) => Object.keys(s))]);
  const keyframes: Record<string, Array<string | number>> = {};
  keys.forEach((k) => {
    keyframes[k] = [from[k], ...steps.map((s) => s[k])];
  });
  return keyframes;
};

/** React Bits Blur Text, motion/react path. */
export default function BlurText({
  text = "",
  delay = 80,
  className = "",
  animateBy = "words",
  direction = "top",
  threshold = 0.1,
  rootMargin = "0px",
  animationFrom,
  animationTo,
  easing = (t: number) => t,
  onAnimationComplete,
  stepDuration = 0.3,
  as: Tag = "span",
  startIndex = 0,
}: BlurTextProps) {
  const { animate } = useMotionReady();
  const elements = animateBy === "words" ? text.split(" ") : text.split("");
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (animate) releaseMotionPending();
  }, [animate]);

  useEffect(() => {
    if (!animate || !ref.current) return;
    const node = ref.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.unobserve(node);
        }
      },
      { threshold, rootMargin }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [animate, threshold, rootMargin]);

  const defaultFrom = useMemo(
    () =>
      direction === "top"
        ? { filter: "blur(6px)", opacity: 0 }
        : { filter: "blur(6px)", opacity: 0 },
    [direction]
  );

  const defaultTo = useMemo(
    () => [
      {
        filter: "blur(3px)",
        opacity: 0.5,
      },
      { filter: "blur(0px)", opacity: 1 },
    ],
    []
  );

  const fromSnapshot = animationFrom ?? defaultFrom;
  const toSnapshots = animationTo ?? defaultTo;
  const stepCount = toSnapshots.length + 1;
  const totalDuration = stepDuration * (stepCount - 1);
  const times = Array.from({ length: stepCount }, (_, i) =>
    stepCount === 1 ? 0 : i / (stepCount - 1)
  );

  if (!animate) {
    return <Tag className={className}>{text}</Tag>;
  }

  return (
    <Tag ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {elements.map((segment, index) => {
          const animateKeyframes = buildKeyframes(fromSnapshot, toSnapshots);
          const spanTransition: Transition = {
            duration: totalDuration,
            times,
            delay: ((startIndex + index) * delay) / 1000,
            ease: easing,
          };

          return (
            <Fragment key={`${segment}-${index}`}>
              <motion.span
                initial={fromSnapshot}
                animate={inView ? animateKeyframes : fromSnapshot}
                transition={spanTransition}
                onAnimationComplete={
                  index === elements.length - 1 ? onAnimationComplete : undefined
                }
                style={{
                  display: "inline-block",
                  willChange: "transform, filter, opacity",
                }}
              >
                {segment}
              </motion.span>
              {animateBy === "words" && index < elements.length - 1 ? " " : null}
            </Fragment>
          );
        })}
      </span>
    </Tag>
  );
}
