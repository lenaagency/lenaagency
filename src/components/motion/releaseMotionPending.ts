/** Let the hero title and lead animate after the pre-paint hide. */
export function releaseMotionPending() {
  if (typeof document === "undefined") return;
  document.documentElement.classList.remove("motion-pending");
}
