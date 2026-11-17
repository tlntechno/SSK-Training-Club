/** Wall-clock time for event handlers and timers (kept out of render so components stay pure). */
export function currentTime() {
  return Date.now();
}
