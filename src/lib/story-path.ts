/**
 * Procedural SVG path generator for Season story-map lanes.
 *
 * ViewBox: 0–1000 (x) × 0–86 (y). Nodes are spaced evenly along x;
 * y oscillates as a gentle sine wave for organic feel. Path is a smooth
 * cubic Bézier through the nodes.
 *
 * See docs/superpowers/specs/2026-05-10-season-ui.md §6.
 */

export interface PathPoint {
  x: number;
  y: number;
}

export interface StoryPath {
  /** Full path d-string through all visible nodes. */
  full: string;
  /** Path from start through node at activeIndex (inclusive). Empty if activeIndex < 0. */
  active: string;
  /** Visible-window node coordinates in viewBox units. */
  nodes: PathPoint[];
}

/** SVG viewBox for the procedural story-map. Exported so consumers
 *  (SeasonStoryLane) don't duplicate the numbers in their `viewBox=` attr. */
export const STORY_VIEWBOX = { width: 1000, height: 86 } as const;

const VIEW_W = STORY_VIEWBOX.width;
const VIEW_H = STORY_VIEWBOX.height;
const Y_MID = VIEW_H / 2;
const Y_AMP = 22;
const X_PADDING = 50;

export function computeStoryPath(
  questCount: number,
  activeIndex: number,
  windowSize = 6,
): StoryPath {
  const visible = Math.min(Math.max(0, questCount), windowSize);
  if (visible === 0) {
    return { full: '', active: '', nodes: [] };
  }

  const span = VIEW_W - 2 * X_PADDING;
  const step = visible === 1 ? 0 : span / (visible - 1);

  const nodes: PathPoint[] = [];
  for (let i = 0; i < visible; i++) {
    const x = X_PADDING + i * step;
    // Sine wave: alternates above/below midline; first node slightly above.
    const phase = (i / Math.max(1, visible - 1)) * Math.PI;
    const y = Y_MID - Math.sin(phase * 1.5) * Y_AMP;
    nodes.push({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
  }

  const full = pathThrough(nodes);
  const clampedActive = Math.min(activeIndex, visible - 1);
  const active = clampedActive < 0
    ? ''
    : pathThrough(nodes.slice(0, clampedActive + 1));

  return { full, active, nodes };
}

function pathThrough(pts: PathPoint[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) {
    return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
  }
  // Smooth cubic Bézier through points using Catmull-Rom-style control points.
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${round(c1x)} ${round(c1y)}, ${round(c2x)} ${round(c2y)}, ${round(p2.x)} ${round(p2.y)}`;
  }
  return d;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
