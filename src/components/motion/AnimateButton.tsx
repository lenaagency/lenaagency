"use client";

import { motion, useReducedMotion } from "motion/react";
import {
  Children,
  isValidElement,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";

type AnimateButtonProps = {
  children: ReactNode;
  hoverScale?: number;
  tapScale?: number;
};

const motionCache = new Map<ComponentType<unknown> | string, ReturnType<typeof motion.create>>();

function motionFor(type: ComponentType<unknown> | string) {
  const cached = motionCache.get(type);
  if (cached) return cached;
  const created = motion.create(type);
  motionCache.set(type, created);
  return created;
}

/** Animate UI Button hover/tap scale on the actual link or button. */
export default function AnimateButton({
  children,
  hoverScale = 1.02,
  tapScale = 0.97,
}: AnimateButtonProps) {
  const reduce = useReducedMotion();
  const child = Children.only(children);

  if (reduce || !isValidElement(child)) {
    return <>{children}</>;
  }

  const element = child as ReactElement<Record<string, unknown>>;
  const MotionChild = motionFor(element.type as ComponentType<unknown> | string);

  return (
    <MotionChild
      {...element.props}
      whileHover={{ scale: hoverScale }}
      whileTap={{ scale: tapScale }}
      transition={{ duration: 0.15 }}
    />
  );
}
