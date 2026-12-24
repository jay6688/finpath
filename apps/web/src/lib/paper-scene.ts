// The paper desk, as data and arithmetic. A scene lists pieces of paper measured
// in money (whole dollars, or dollars out of $100, or percent). This module turns
// money into pixels; components/paper/paper-stage.tsx draws and moves the result.
// Nothing here formats, rounds or invents a figure.

export type Evidence = "reported" | "calculated" | "yours" | "none";

/** The mark in front of a name. Always kept, whatever the paper looks like. */
export const evidenceMark: Record<Evidence, string> = { reported: "■", calculated: "▲", yours: "●", none: "○" };

/** What the ruler counts in. */
export type SceneUnit = "billions" | "trillions" | "dollars" | "percent";

export type Tear = "both" | "left" | "right" | "none";
export type LabelPlace = "inside" | "right" | "left" | "above" | "below";
export type Entrance = "unroll" | "drop" | "grow";

type Base = { id: string; delay?: number; faded?: boolean };

/** One strip of paper: its length is `amount`, starting at `from`. */
export type StripItem = Base & {
  kind: "strip";
  row: number;
  from: number;
  amount: number;
  ev: Evidence;
  name?: string;
  value?: string;
  /** Key into the lesson's sources: tapping the value opens it. */
  source?: string;
  /** Marked with the highlighter: the one number this lesson is about. */
  marked?: boolean;
  tear?: Tear;
  tilt?: number;
  look?: "folds" | "chopped" | "slips" | "chalk";
  /** For "slips": the length of one slip. */
  each?: number;
  enter?: Entrance;
  /** Cut from another strip: which one, and where along the scale. */
  cut?: { of: string; at: number; row?: number };
  /** Fixed label place, when the general rules can't know better. */
  label?: LabelPlace;
  /** Name and value on one line. */
  inline?: boolean;
  /** A shorter name for narrow phones, where the full one would be dropped to keep the figure. */
  phoneName?: string;
  /** Leave room on the left: tape covers this strip's start. */
  afterTape?: boolean;
  /** Drawn closer to the strip above (owned / owed pairs). */
  snug?: boolean;
  /** Its name is spoken in the hidden list, but not drawn (a strip that only repeats another). */
  silent?: boolean;
};

export type SceneItem =
  | StripItem
  | (Base & { kind: "tape"; row: number; at: number })
  /** "?" where the filing gives no split. */
  | (Base & { kind: "join"; row: number; at: number })
  /** A roll that has not been unrolled yet: no amount is shown. */
  | (Base & { kind: "waiting"; row: number; name: string })
  /** Nobody has checked this figure: a short dashed outline with the reason. */
  | (Base & { kind: "unchecked"; row: number; name: string; reason: string })
  /** A small calculated figure printed at a strip's right end. */
  | (Base & { kind: "chip"; row: number; at: number; value: string; ev: Evidence; source?: string; name: string })
  | (Base & {
      kind: "caption";
      row: number;
      at: number;
      place: "under" | "middle";
      big?: boolean;
      ev?: Evidence;
      value?: string;
      source?: string;
      marked?: boolean;
      text: string;
    })
  /** The learner's flag on the $100 strip, with its pin. */
  | (Base & { kind: "flag"; at: number; place: "above" | "beside"; text: string })
  | (Base & { kind: "pin"; at: number })
  /** One ticket per kind of payer (lesson 1). Not to scale. */
  | (Base & { kind: "ticket"; row: number; name: string; detail: string })
  /** The learner's price on a sticky note (lesson 13). Not to scale. */
  | (Base & { kind: "note"; row: number; name: string; value: string })
  /** One of the three statements (lesson 11). Not to scale. */
  | (Base & {
      kind: "sheet";
      index: number;
      title: string;
      detail: string;
      lines: Array<{ name: string; value: string; source?: string; marked?: boolean; onPhone?: boolean }>;
    })
  /** One slip picked off the pile (lesson 12). Not to scale. */
  | (Base & { kind: "slip"; ev: Evidence; name: string; value: string; source?: string })
  | (Base & { kind: "back"; index: number })
  /** The checkup sheet; its lines are drawn by the caller. */
  | (Base & { kind: "report"; tilt?: number; /** Shrink to show all of it. */ whole?: boolean; /** Read all of it: on a phone the desk scrolls. */ read?: boolean; focusLine?: number });

export type Scene = {
  unit: SceneUnit;
  /** Largest amount the ruler reaches, the labelled step and the fine grid. */
  max: number;
  step: number;
  minor: number;
  /** A phone needs more room beside the paper for labels. */
  maxPhone?: number;
  rows: number;
  rowsPhone?: number;
  gap?: number;
  gapPhone?: number;
  rowHeight?: number;
  /** Extra space above the first row, for a label. */
  topSpace?: number;
  middle?: boolean;
  /** Not drawn to scale: no ruler. */
  noRuler?: boolean;
  items: SceneItem[];
};

export type StageSize = {
  width: number;
  height: number;
  /** "desk" is the small, unlabelled drawing on lesson lists. */
  mode?: "stage" | "desk";
  /** The first step is asking for a guess, so a phone has less room. */
  asking?: boolean;
};

export type Geometry = {
  width: number;
  height: number;
  phone: boolean;
  desk: boolean;
  max: number;
  left: number;
  right: number;
  bottom: number;
  /** Pixels per unit of money. */
  scale: number;
  rowHeight: number;
  gap: number;
  x: (amount: number) => number;
  length: (amount: number) => number;
  y: (row: number) => number;
};

export type Box = { x: number; y: number; w: number; h: number; tilt: number; z: number; opacity: number };

const PHONE_BELOW = 560;
const heights = {
  tall: [0, 196, 186, 166, 134, 108, 92],
  short: [0, 170, 156, 138, 120, 98, 84],
  phone: [0, 92, 82, 72, 64, 54, 46],
} as const;
const gaps = { tall: [0, 0, 48, 42, 28, 18, 14], short: [0, 0, 40, 34, 26, 16, 12] } as const;

export function measureScene(scene: Scene, size: StageSize): Geometry {
  const { width, height } = size;
  const desk = size.mode === "desk";
  const phone = !desk && width < PHONE_BELOW;
  const tall = height > 690;
  const printed = scene.items.some((item) => item.kind === "report");

  const left = desk ? width * 0.06 : phone ? 2 : 4;
  const right = width - (desk ? width * 0.05 : phone ? 4 : printed ? 4 : 18);
  const top = desk ? height * 0.1 : (phone ? (scene.noRuler ? 10 : 30) : 44) + (scene.topSpace ?? 0);

  const rows = phone && size.asking && scene.rows > 2 ? Math.max(2, ...scene.items.map((item) => ("row" in item ? item.row + 1 : 0))) : phone && scene.rowsPhone ? scene.rowsPhone : scene.rows;
  // Words under the last row need their own room, or a low desk would hide them.
  const under = phone && scene.items.some((item) => item.kind === "caption" && item.place === "under" && item.row === rows - 1) ? 36 : 0;
  const bottom = desk ? height * 0.08 : phone ? 6 + under : 14;
  const at = Math.min(rows, 6);
  const gap = desk
    ? height * 0.045
    : phone
      ? (scene.gapPhone ?? 10)
      : (scene.gap ?? (tall ? gaps.tall : gaps.short)[at] ?? 12);
  const wanted = desk
    ? height * 0.3
    : phone
      ? (heights.phone[at] ?? 46)
      : (scene.rowHeight ?? (tall ? heights.tall : heights.short)[at] ?? 84);
  const rowHeight = Math.max(8, Math.min(wanted, (height - top - bottom - gap * (rows - 1)) / rows));

  const max = phone && scene.maxPhone ? scene.maxPhone : scene.max;
  const scale = max > 0 ? Math.max(0, right - left) / max : 0;
  const used = rows * rowHeight + (rows - 1) * gap;
  const start = top + (desk || scene.middle ? Math.max(0, (height - top - bottom - used) / 2) : 0);

  return {
    width,
    height,
    phone,
    desk,
    max,
    left,
    right,
    bottom,
    scale,
    rowHeight,
    gap,
    x: (amount) => left + amount * scale,
    length: (amount) => amount * scale,
    y: (row) => start + row * (rowHeight + gap),
  };
}

const box = (x: number, y: number, w: number, h: number, more: Partial<Box> = {}): Box => ({
  x,
  y,
  w,
  h,
  tilt: 0,
  z: 1,
  opacity: 1,
  ...more,
});

/** On a short strip there is no room for a chip next to the figure: it goes behind the end. */
export const chipOutside = (geo: Geometry, at: number) => geo.phone && geo.length(at) < 212;

/** Where one item sits when the scene is finished. */
export function placeItem(item: SceneItem, geo: Geometry, scene: Scene): Box {
  const { phone, desk, width: W, height: H } = geo;
  const small = phone || desk;
  const faded = item.faded ? { opacity: 0.28 } : {};
  switch (item.kind) {
    case "strip":
      return box(
        geo.x(item.from),
        geo.y(item.row) - (item.snug ? geo.gap * 0.72 : 0),
        // Under one pixel it is drawn one pixel wide; the sentence says it is too small to see.
        Math.max(1, geo.length(item.amount)),
        geo.rowHeight,
        { tilt: desk ? 0 : (item.tilt ?? 0), z: item.cut ? 1 : item.afterTape ? 4 : 3, ...faded },
      );
    case "tape": {
      const w = desk ? W * 0.028 : phone ? 22 : 34;
      const over = desk ? H * 0.025 : 7;
      return box(geo.x(item.at) - w / 2, geo.y(item.row) - over, w, geo.rowHeight + 2 * over, { tilt: 1.5, z: 6 });
    }
    case "join":
      return box(geo.x(item.at) - 14, geo.y(item.row) + geo.rowHeight / 2 - 14, 28, 28, { z: 7 });
    case "waiting":
      return box(geo.x(0) + (desk ? 0 : 4), geo.y(item.row), desk ? W * 0.12 : phone ? 46 : 76, geo.rowHeight, { z: 2 });
    case "unchecked":
      // Short and at the left edge, so it never looks like an amount.
      return box(geo.x(0), geo.y(item.row), desk ? W * 0.22 : phone ? 64 : 96, geo.rowHeight, { z: 2 });
    case "chip":
      return box(geo.x(item.at) + (chipOutside(geo, item.at) ? 6 : phone ? -6 : -12), geo.y(item.row) + geo.rowHeight / 2 - 15, 0, 30, { z: 6 });
    case "caption":
      return box(
        geo.x(item.at),
        item.place === "under" ? geo.y(item.row) + geo.rowHeight + (phone ? 10 : 18) : geo.y(item.row) + geo.rowHeight / 2 - (phone ? 20 : 26),
        0,
        phone ? 30 : 44,
        { z: 6 },
      );
    case "pin":
      return box(geo.x(item.at) - 1.5, geo.y(0) - 20, 3, geo.rowHeight + 20, { z: 6 });
    case "flag": {
      const w = phone ? 106 : 158;
      const h = phone ? 40 : 56;
      const flip = item.at > 72;
      const x = Math.min(Math.max(0, geo.x(item.at) - (flip ? w : 0)), Math.max(0, W - w));
      const y =
        item.place === "above"
          ? // On a low desk it hangs over the strip a little, so the ruler above stays readable.
            Math.max(geo.y(0) - (phone ? 50 : 74), phone && !scene.noRuler ? 20 : 0)
          : phone
            ? Math.min(geo.y(1) + geo.rowHeight + 8, H - h - 3)
            : geo.y(0) + (geo.rowHeight - h) / 2;
      return box(x, y, w, h, { tilt: flip ? 1.2 : -1.2, z: 7 });
    }
    case "ticket":
      return box(
        geo.x(0) + (small ? 0 : item.row * W * 0.05),
        geo.y(item.row),
        phone ? Math.min(322, W - 6) : desk ? W * 0.62 : Math.min(420, W * 0.74),
        geo.rowHeight,
        { tilt: desk ? 0 : ([-0.7, 0.5, -0.4, 0.6, -0.5, 0.4][item.row] ?? 0), z: 2 },
      );
    case "note": {
      const w = desk ? W * 0.34 : phone ? 142 : 208;
      const h = desk ? geo.rowHeight * 0.9 : phone ? Math.min(58, geo.rowHeight) : 86;
      return box(geo.x(0), geo.y(item.row) + Math.max(0, (geo.rowHeight - h) / 2), w, h, { tilt: -1.2, z: 4 });
    }
    case "sheet": {
      const between = phone ? 8 : desk ? 10 : 26;
      if (phone) {
        const parts = [2.1, 3.1, 2.1].map((part) => (part / 7.3) * (H - 10 - 2 * between));
        const y = 2 + parts.slice(0, item.index).reduce((sum, part) => sum + part + between, 0);
        return box(2, y, W - 4, parts[item.index] ?? parts[0], { z: 2 });
      }
      const w = Math.min(340, (W - 2 * between - 10) / 3);
      return box(
        item.index * (w + between) + 4,
        (desk ? H * 0.16 : 34) + item.index * (desk ? 6 : 18),
        w,
        Math.min(380, H * 0.62),
        { tilt: [-0.8, 0.5, -0.4][item.index] ?? 0, z: 2 },
      );
    }
    case "slip":
    case "back": {
      const w = desk ? W * 0.56 : phone ? Math.min(230, W - 60) : Math.min(380, W - 90);
      const h = desk ? H * 0.44 : phone ? Math.min(112, H - 60) : 176;
      const shift = item.kind === "back" ? item.index * (desk ? 6 : phone ? 9 : 16) : 0;
      return box((W - w) / 2 + shift, (H - h) / 2 - shift, w, h, { z: item.kind === "back" ? 5 - item.index : 6 });
    }
    case "report": {
      const w = phone ? W - 22 : Math.min(600, W * (desk ? 0.7 : 0.78));
      return box((W - w) / 2, desk ? H * 0.08 : phone ? 2 : 8, w, desk ? H : 200, { tilt: item.tilt ?? 0, z: 9 });
    }
  }
}

export function layoutScene(scene: Scene, size: StageSize): { geo: Geometry; boxes: Map<string, Box> } {
  const geo = measureScene(scene, size);
  return { geo, boxes: new Map(scene.items.map((item) => [item.id, placeItem(item, geo, scene)])) };
}

/* ---------- the ruler ---------- */

/** Amounts to write on the ruler: every labelled step, or fewer when they would crowd. */
export function rulerMarks(scene: Scene, geo: Geometry): number[] {
  if (scene.noRuler || geo.scale <= 0) return [];
  let step = scene.step;
  while (step * geo.scale < (geo.phone ? 58 : 66)) step += scene.step;
  const marks: number[] = [];
  for (let value = 0; value <= geo.max * 1.0001; value += step) marks.push(value);
  return marks;
}

/**
 * A ruler for the largest amount in a scene: about 2 to 5 labelled steps, five
 * fine lines in each. `room` leaves space beside the longest strip for a label.
 */
export function scaleFor(largest: number, room = 1.04, roomPhone?: number): Pick<Scene, "max" | "step" | "minor" | "maxPhone"> {
  const safe = largest > 0 ? largest : 1;
  const power = 10 ** Math.floor(Math.log10(safe));
  const step = [0.2, 0.5, 1, 2, 5, 10].map((part) => part * power).find((part) => safe / part <= 5) ?? power * 10;
  const minor = step / 5;
  const upTo = (factor: number) => Math.ceil((safe * factor) / minor - 1e-9) * minor;
  return { max: upTo(room), step, minor, ...(roomPhone ? { maxPhone: upTo(roomPhone) } : {}) };
}

/* ---------- labels ---------- */

export type LabelFit = { place: LabelPlace; wrap: boolean; valueOnly: boolean; inline: boolean; /** Smaller, with almost no margin: the last way to keep a figure on narrow paper. */ tight?: boolean; /** Nothing fits: it will stick out over something. */ lost?: boolean };

type Rect = Pick<Box, "x" | "y" | "w" | "h">;

/** Free width on each side of a strip, up to other paper or the edge of the stage. */
export function freeBeside(strip: Rect, others: Rect[], stageWidth: number): { left: number; right: number } {
  const end = strip.x + strip.w;
  let left = strip.x;
  let right = stageWidth - end;
  for (const other of others) {
    if (other.y + other.h <= strip.y + 2 || other.y >= strip.y + strip.h - 2) continue;
    if (other.x >= end - 2) right = Math.min(right, other.x - end);
    else if (other.x + other.w <= strip.x + 2) left = Math.min(left, strip.x - other.x - other.w);
    else if (other.x + other.w > end) right = 0;
  }
  return { left, right };
}

/**
 * Labels go inside the paper. When they don't fit: wrap the name, then beside it
 * on the free side, then below. The name is dropped (the hidden list and the
 * sentence still have it) only when nothing else is left.
 */
export function placeLabel(label: {
  nameWidth: number;
  valueWidth: number;
  strip: Rect;
  free: { left: number; right: number };
  belowFree: (width: number, lines: number) => boolean;
  padding: number;
  inline?: boolean;
  fixed?: LabelPlace;
  /** Another label had no room: leave out this name rather than set it below. */
  brief?: boolean;
}): LabelFit {
  const { nameWidth: name, valueWidth: value, strip, free, padding } = label;
  const inline = Boolean(label.inline);
  const lineWidth = name + value + (name && value ? 9 : 0);
  const need = inline ? lineWidth : Math.max(name, value);
  const fit = (place: LabelPlace, more: Partial<LabelFit> = {}): LabelFit => ({
    place,
    wrap: false,
    valueOnly: false,
    inline: inline || place === "below" || place === "above",
    ...more,
  });
  if (label.fixed) return fit(label.fixed);
  if (need + padding <= strip.w) return fit("inside");
  // Slightly smaller, with less margin, rather than losing the name.
  if (inline && name && value && lineWidth * 0.94 + 8 <= strip.w && free.right < need + 14) return fit("inside", { tight: true });
  const roomToWrap = name <= 1.7 * (strip.w - padding) && strip.w - padding > 40;
  if (!inline && value && value + padding <= strip.w && roomToWrap && strip.h >= 52) return fit("inside", { wrap: true });
  const beside = need + 14;
  if (free.right >= beside) return fit("right");
  if (free.left >= beside) return fit("left");
  if (!value && roomToWrap && strip.h >= 40) return fit("inside", { wrap: true });
  if (label.brief && value && value + padding <= strip.w) return fit("inside", { valueOnly: true });
  if (label.belowFree(lineWidth, 1)) return fit("below");
  if (name && value && label.belowFree(Math.max(name, value), 2)) return fit("below", { inline: false });
  if (value) {
    if (value + padding <= strip.w) return fit("inside", { valueOnly: true });
    if (free.right >= value + 14) return fit("right", { valueOnly: true });
    if (free.left >= value + 14) return fit("left", { valueOnly: true });
    if (value * 0.9 + 8 <= strip.w) return fit("inside", { valueOnly: true, tight: true });
    if (label.belowFree(value, 1)) return fit("below", { valueOnly: true });
  } else if (roomToWrap) {
    return fit("inside", { wrap: true });
  }
  return fit(free.right >= free.left ? "right" : "left", { valueOnly: Boolean(value), lost: true });
}

/* ---------- checks used by the tests and by anyone adding a scene ---------- */

/** Everything that would make a scene lie: returned as sentences, empty when it is sound. */
export function sceneProblems(scene: Scene): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const strips = scene.items.filter((item): item is StripItem => item.kind === "strip");
  for (const item of scene.items) {
    if (ids.has(item.id)) problems.push(`${item.id}: used twice`);
    ids.add(item.id);
  }
  for (const strip of strips) {
    if (!Number.isFinite(strip.amount) || strip.amount < 0) problems.push(`${strip.id}: length ${strip.amount}`);
    if (!Number.isFinite(strip.from) || strip.from < 0) problems.push(`${strip.id}: starts at ${strip.from}`);
    if (strip.from + strip.amount > scene.max * 1.0001) problems.push(`${strip.id}: longer than the ruler`);
    if (strip.cut && Math.abs(strip.cut.at - strip.from) > 1e-6 * scene.max) {
      problems.push(`${strip.id}: cut at ${strip.cut.at}, but starts at ${strip.from}`);
    }
  }
  if (!(scene.max > 0)) problems.push("the ruler has no length");
  return problems;
}
