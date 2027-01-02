const STEP = 0.06;
const MAX_DELAY = 0.3;

function isInView(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return rect.bottom > 0 && rect.top < window.innerHeight;
}

/** Cards that enter together restart at 0 / 0.06 / 0.12, capped at 0.3s. */
export function claimStaggerDelay(el: HTMLElement): number {
  const parent = el.parentElement;
  const group = parent
    ? [...parent.children].filter(
        (node): node is HTMLElement =>
          node instanceof HTMLElement && node.className === el.className
      )
    : [el];
  const visible = group.filter(isInView);
  const index = Math.max(0, visible.indexOf(el));
  return Math.min(index * STEP, MAX_DELAY);
}
