/** One cell of a half-circle dial, from `a` to `b` of the way round, left to right. */
export function arcPath(cx: number, cy: number, inner: number, outer: number, a: number, b: number): string {
  const at = (r: number, f: number) => `${(cx - Math.cos(f * Math.PI) * r).toFixed(2)} ${(cy - Math.sin(f * Math.PI) * r).toFixed(2)}`;
  return `M${at(inner, a)} L${at(outer, a)} A${outer} ${outer} 0 0 1 ${at(outer, b)} L${at(inner, b)} A${inner} ${inner} 0 0 0 ${at(inner, a)} Z`;
}
