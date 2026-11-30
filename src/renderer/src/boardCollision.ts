// Board items (groups + sticky notes) may never overlap. Given the element being
// placed and a proposed (x, y), return the nearest free spot beside whatever it
// hits, measured from LIVE rendered sizes (so auto-grown heights count).

export const BOARD_ITEM_SELECTOR = '.task-group-pos, .sticky-pos'
const GAP = 14

export function overlapsAny(el: HTMLElement, x: number, y: number): boolean {
  if (!el.parentElement) return false
  const w = el.offsetWidth, h = el.offsetHeight
  return (Array.from(el.parentElement.querySelectorAll(BOARD_ITEM_SELECTOR)) as HTMLElement[])
    .some(o => o !== el && x < o.offsetLeft + o.offsetWidth && x + w > o.offsetLeft && y < o.offsetTop + o.offsetHeight && y + h > o.offsetTop)
}

/**
 * Nearest position to (x, y) that overlaps NOTHING. Candidate x's are the
 * proposed x plus "just right of / just left of" every other item; candidate
 * y's likewise. Every combination is tested against every item, so the result
 * can't bounce between two neighbours the way a one-hit-at-a-time nudge can.
 */
export function resolveCollisions(el: HTMLElement | null, x: number, y: number): { x: number; y: number } {
  x = Math.max(0, x); y = Math.max(0, y)
  if (!el || !el.parentElement) return { x, y }
  const w = el.offsetWidth, h = el.offsetHeight
  const rects = (Array.from(el.parentElement.querySelectorAll(BOARD_ITEM_SELECTOR)) as HTMLElement[])
    .filter(o => o !== el)
    .map(o => ({ l: o.offsetLeft, t: o.offsetTop, r: o.offsetLeft + o.offsetWidth, b: o.offsetTop + o.offsetHeight }))
  const free = (cx: number, cy: number) => !rects.some(o => cx < o.r && cx + w > o.l && cy < o.b && cy + h > o.t)
  if (free(x, y)) return { x, y }

  const xs = [x, ...rects.flatMap(o => [o.r + GAP, o.l - w - GAP])].filter(v => v >= 0)
  const ys = [y, ...rects.flatMap(o => [o.b + GAP, o.t - h - GAP])].filter(v => v >= 0)
  let best: { x: number; y: number } | null = null, bestD = Infinity
  for (const cx of xs) for (const cy of ys) {
    const d = Math.hypot(cx - x, cy - y)
    if (d < bestD && free(cx, cy)) { best = { x: cx, y: cy }; bestD = d }
  }
  // Fallback (practically unreachable): below everything
  return best || { x, y: Math.max(0, ...rects.map(o => o.b)) + GAP }
}
