// Smooth track path representation with arc-length lookup and collision distance checks

/**
 * Generates gently rounded corner points from raw map waypoints so bloons turn smoothly.
 */
function smoothCorners(waypoints, cornerRadius = 26, stepsPerCorner = 5) {
  if (waypoints.length < 3) return waypoints.map((p) => ({ x: p.x, y: p.y }));
  const pts = [{ x: waypoints[0].x, y: waypoints[0].y }];

  for (let i = 1; i < waypoints.length - 1; i++) {
    const prev = waypoints[i - 1];
    const curr = waypoints[i];
    const next = waypoints[i + 1];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    const r = Math.min(cornerRadius, len1 * 0.4, len2 * 0.4);
    if (r < 2) {
      pts.push({ x: curr.x, y: curr.y });
      continue;
    }

    const pStart = { x: curr.x + (v1x / len1) * r, y: curr.y + (v1y / len1) * r };
    const pEnd = { x: curr.x + (v2x / len2) * r, y: curr.y + (v2y / len2) * r };

    for (let s = 0; s <= stepsPerCorner; s++) {
      const t = s / stepsPerCorner;
      const mt = 1 - t;
      const x = mt * mt * pStart.x + 2 * mt * t * curr.x + t * t * pEnd.x;
      const y = mt * mt * pStart.y + 2 * mt * t * curr.y + t * t * pEnd.y;
      pts.push({ x, y });
    }
  }

  const last = waypoints[waypoints.length - 1];
  pts.push({ x: last.x, y: last.y });
  return pts;
}

export class TrackPath {
  constructor(rawWaypoints, cornerRadius = 26) {
    this.rawWaypoints = rawWaypoints;
    this.points = smoothCorners(rawWaypoints, cornerRadius, 5);
    this.cumDist = [0];
    let total = 0;

    for (let i = 1; i < this.points.length; i++) {
      const dx = this.points[i].x - this.points[i - 1].x;
      const dy = this.points[i].y - this.points[i - 1].y;
      total += Math.hypot(dx, dy);
      this.cumDist.push(total);
    }
    this.totalLength = total;
  }

  sampleAtDistance(dist) {
    if (dist <= 0) {
      const p0 = this.points[0];
      const p1 = this.points[1] || p0;
      return { x: p0.x, y: p0.y, angle: Math.atan2(p1.y - p0.y, p1.x - p0.x) };
    }
    if (dist >= this.totalLength) {
      const n = this.points.length;
      const p0 = this.points[n - 2] || this.points[0];
      const p1 = this.points[n - 1];
      return { x: p1.x, y: p1.y, angle: Math.atan2(p1.y - p0.y, p1.x - p0.x) };
    }

    // Binary search for segment containing dist
    let lo = 0;
    let hi = this.cumDist.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.cumDist[mid] <= dist) lo = mid;
      else hi = mid - 1;
    }

    const segStart = this.cumDist[lo];
    const segLen = this.cumDist[lo + 1] - segStart;
    const t = segLen > 0 ? (dist - segStart) / segLen : 0;
    const a = this.points[lo];
    const b = this.points[lo + 1];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }

  distanceToPoint(x, y) {
    return distanceToPolyline(x, y, this.points);
  }
}

export function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

export function distanceToPolyline(px, py, pts) {
  let minD = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const d = distanceToSegment(px, py, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    if (d < minD) minD = d;
  }
  return minD;
}
