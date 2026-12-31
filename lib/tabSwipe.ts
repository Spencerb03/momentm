// Positive finger movement reveals the preceding tab. Never wrap at the ends.
export function swipeTarget(index:number, count:number, dx:number, dy:number, elapsed:number, width:number) {
  if (index < 0 || elapsed > 700 || Math.abs(dx) < Math.max(60, width * .18)
    || Math.abs(dx) < Math.abs(dy) * 2) return null;
  const next = index - Math.sign(dx);
  return next >= 0 && next < count ? next : null;
}
