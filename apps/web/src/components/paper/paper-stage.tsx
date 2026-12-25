"use client";

/* The desk itself: draws a scene from lib/paper-scene.ts and moves the paper
   when the scene changes. Every item is a normal element that keeps its id
   between steps, so paper moves and gets shorter instead of being redrawn.

   Movement lives in the CSS: this component only decides where things end up
   and how each new piece arrives. With reduced motion everything is simply
   there. The server draws the first scene in percentages, so it is on the page
   before any JavaScript runs. */

import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";

import type { Source } from "@/lib/lesson-scenes/types";
import {
  chipOutside,
  evidenceMark,
  freeBeside,
  layoutScene,
  placeLabel,
  rulerMarks,
  type Box,
  type Evidence,
  type Geometry,
  type Scene,
  type SceneItem,
  type SceneUnit,
  type StageSize,
  type StripItem,
} from "@/lib/paper-scene";

import styles from "./paper.module.css";
import { SourcePopover } from "./source-popover";
import { cardIsBelow } from "./steady-desk";

const CUT_TIME = 590;
const LEAVE_TIME = 320;
/** Room for the sheet’s shadow on a desk that is as high as the sheet. */
const SHADOW = 12;
/** A label under its own strip stays this far from the strips of the next row. */
const BESIDE = 12;

const rulerText: Record<SceneUnit, (amount: number) => string> = {
  billions: (amount) => (amount ? `$${Math.round(amount / 1e8) / 10}B` : "0"),
  trillions: (amount) => (amount ? `$${Math.round(amount / 1e11) / 10}T` : "0"),
  dollars: (amount) => (amount ? `$${Math.round(amount * 100) / 100}` : "0"),
  percent: (amount) => `${amount}%`,
};

const keyOf = (item: SceneItem) => `${item.kind}:${item.id}`;
const calm = () => document.documentElement.dataset.motion === "reduce";

/* ---------------- what is on the desk ---------------- */

type Shown = {
  scene: Scene;
  /** Which change this is: a new number means a new step. */
  turn: number;
  /** Items that arrived with this change, by key. */
  fresh: Set<string>;
  /** Pieces this change cut something from: they shorten at once, under the scissors. */
  parents: Set<string>;
  leaving: SceneItem[];
  /** The scene they are leaving from. */
  last: Scene;
  play: boolean;
  /** The step is the same and only the learner's own amount moved. */
  live: boolean;
};

type Change = { type: "show"; scene: Scene; play: boolean; live: boolean } | { type: "left" };

function next(state: Shown, change: Change): Shown {
  if (change.type === "left") return state.leaving.length ? { ...state, leaving: [] } : state;
  const before = new Set(state.scene.items.map(keyOf));
  const now = new Set(change.scene.items.map(keyOf));
  const fresh = new Set([...now].filter((key) => !before.has(key)));
  const parents = new Set<string>();
  if (change.play) {
    for (const item of change.scene.items) if (item.kind === "strip" && item.cut && fresh.has(keyOf(item))) parents.add(`strip:${item.cut.of}`);
  }
  return {
    scene: change.scene,
    turn: change.live ? state.turn : state.turn + 1,
    fresh: change.live ? new Set([...state.fresh, ...fresh]) : fresh,
    parents: change.live ? state.parents : parents,
    leaving: state.scene.items.filter((item) => !now.has(keyOf(item))),
    last: state.scene,
    play: change.live ? state.play : change.play,
    live: change.live,
  };
}

/* ---------------- labels ---------------- */

function Mark({ ev }: { ev: Evidence }) {
  return <i className={styles.mark} aria-hidden="true">{evidenceMark[ev]}</i>;
}

function Value({ text, source, sources, marked }: { text: string; source?: string; sources: Record<string, Source>; marked?: boolean }) {
  const inner = marked ? <mark className={styles.marker}>{text}</mark> : text;
  const found = source ? sources[source] : undefined;
  return found ? <SourcePopover provenance={found}>{inner}</SourcePopover> : inner;
}

/** Everything written on or beside one item. */
function Writing({ item, sources, report }: { item: SceneItem; sources: Record<string, Source>; report?: ReactNode }) {
  switch (item.kind) {
    case "strip": {
      if (item.silent || (!item.name && !item.value)) return null;
      return (
        <div className={styles.label} data-label="">
          {item.name ? <span className={styles.name} data-name=""><Mark ev={item.ev} />{item.phoneName ? <><span className={styles.fullName}>{item.name}</span><span className={styles.phoneName}>{item.phoneName}</span></> : item.name}</span> : null}
          {item.value ? (
            <span className={styles.value} data-value="">
              <i className={styles.valueMark} aria-hidden="true">{evidenceMark[item.ev]}</i>
              <Value text={item.value} source={item.source} sources={sources} marked={item.marked} />
            </span>
          ) : null}
        </div>
      );
    }
    case "waiting":
      return <div className={styles.label} data-label=""><span className={styles.name} data-name="">{item.name}</span></div>;
    case "unchecked":
      return (
        <div className={styles.label} data-label="">
          <span className={styles.name} data-name=""><Mark ev="none" />{item.name}</span>
          <span className={styles.reason} data-value="">{item.reason}</span>
        </div>
      );
    case "chip":
      return <b className={styles.chip}><Value text={item.value} source={item.source} sources={sources} /></b>;
    case "caption":
      return (
        <p className={styles.caption} data-size={item.big ? "big" : undefined}>
          {item.ev && !item.value ? <Mark ev={item.ev} /> : null}
          {item.value ? (
            <b><i className={styles.captionMark} aria-hidden="true">{item.ev ? evidenceMark[item.ev] : ""}</i><Value text={item.value} source={item.source} sources={sources} marked={item.marked} /> </b>
          ) : null}
          <span>{item.text}</span>
        </p>
      );
    case "join":
      return <b className={styles.join}><span aria-hidden="true">?</span></b>;
    case "flag":
      return <span className={styles.hand}>{item.text}</span>;
    case "ticket":
      return <div className={styles.ticket}><b>{item.name}</b><span>{item.detail}</span></div>;
    case "note":
      return <div className={styles.hand}><span><Mark ev="yours" />{item.name}</span><b>{item.value}</b></div>;
    case "slip":
      return (
        <div className={styles.one}>
          <span><Mark ev={item.ev} />{item.name}</span>
          <b><Value text={item.value} source={item.source} sources={sources} marked /></b>
        </div>
      );
    case "sheet":
      return (
        <div className={styles.statement}>
          <p className={styles.statementHead}><b>{item.title}</b> <span>{item.detail}</span></p>
          {item.lines.map((line) => (
            <p key={line.name} className={styles.statementLine} data-phone={line.onPhone || undefined}>
              <span>{line.name}</span>
              <b><Value text={line.value} source={line.source} sources={sources} marked={line.marked} /></b>
            </p>
          ))}
        </div>
      );
    case "report":
      return report;
    default:
      return null;
  }
}

const Scissors = () => (
  <>
    <i className={styles.cutLine} data-cut-line="" aria-hidden="true" />
    <svg className={styles.scissors} data-scissors="" viewBox="0 0 62 112" aria-hidden="true">
      <g>
        <path d="M33 52 24 4c-3 8-3 18-1 27l6 24z" fill="#dfe5ea" />
        <path d="M24 4c-3 8-3 18-1 27l2 9z" fill="#aab4bd" />
        <path fillRule="evenodd" fill="#4c566a" d="M31 50c5 6 10 14 15 20 9 4 13 15 9 25-4 11-14 16-21 12-7-5-9-16-4-27 2-5 2-9 0-14l-6-10zm9 28c-3 3-6 9-5 15 0 6 4 7 8 4 5-4 7-12 5-17-2-4-5-4-8-2z" />
      </g>
      <g>
        <path d="M29 52 38 4c3 8 3 18 1 27l-6 24z" fill="#f4f7f9" />
        <path fillRule="evenodd" fill="#69748a" d="M31 50c-5 6-10 14-15 20-9 4-13 15-9 25 4 11 14 16 21 12 7-5 9-16 4-27-2-5-2-9 0-14l6-10zM22 78c3 3 6 9 5 15 0 6-4 7-8 4-5-4-7-12-5-17 2-4 5-4 8-2z" />
      </g>
      <circle cx="31" cy="53" r="3.6" fill="#5d666f" />
    </svg>
  </>
);

/* ---------------- one item ---------------- */

const px = (value: number) => `${Math.round(value * 100) / 100}px`;
const percent = (part: number, whole: number) => `${Math.round((part / whole) * 1e4) / 100}%`;

/** Before the browser has measured the stage: percentages of two usual sizes. */
const usual = { desk: { width: 940, height: 760 }, phone: { width: 362, height: 230 } };
function serverBoxes(scene: Scene, asking: boolean) {
  const desk = layoutScene(scene, usual.desk).boxes;
  const phone = layoutScene(scene, { ...usual.phone, asking }).boxes;
  return (id: string): CSSProperties => {
    const vars: Record<string, string> = {};
    for (const [suffix, boxes, size] of [["", desk, usual.desk], ["-p", phone, usual.phone]] as const) {
      const box = boxes.get(id);
      if (!box) continue;
      vars[`--l${suffix}`] = percent(box.x, size.width);
      vars[`--w${suffix}`] = percent(box.w, size.width);
      vars[`--t${suffix}`] = px(box.y);
      vars[`--h${suffix}`] = px(box.h);
      vars["--tilt"] = `${box.tilt}deg`;
      vars["--z"] = String(box.z);
    }
    return vars as CSSProperties;
  };
}

function boxStyle(item: SceneItem, box: Box, geo: Geometry): CSSProperties {
  const style: Record<string, string | number> = {
    transform: `translate(${px(box.x)}, ${px(box.y)}) rotate(${box.tilt}deg)`,
    width: box.w ? px(box.w) : "auto",
    height: px(box.h),
    zIndex: box.z,
    opacity: box.opacity,
    "--d": `${Math.round(Math.max(700, Math.min(1700, box.w * 2.1)))}ms`,
  };
  if (item.kind === "caption") style.maxWidth = px(Math.max(80, geo.width - box.x - 2));
  if (item.delay) style["--delay"] = `${item.delay}ms`;
  if (item.kind === "strip") {
    if (item.cut) style["--drop"] = px(geo.y(item.cut.row ?? 0) - box.y);
    if (item.each) {
      const each = geo.length(item.each);
      style["--each"] = px(each);
      style["--between"] = px(Math.max(0.8, Math.min(2, each / 3)));
    }
    if (item.look === "folds") style["--fold"] = px(geo.scale);
  }
  return style as CSSProperties;
}

const entrance = (item: SceneItem): string => {
  if (item.kind === "strip") return item.cut ? "cut" : (item.enter ?? "fade");
  return item.kind === "report" || item.kind === "sheet" || item.kind === "slip" || item.kind === "back" || item.kind === "ticket" || item.kind === "note" ? "drop" : "fade";
};

/* ---------------- fitting the labels ---------------- */

type Measured = { node: HTMLElement; item: SceneItem & { row: number }; box: Box; name: number; value: number };

/** A strip too low for its name and its figure on two lines. Phones use smaller type, so they need less. */
const onOneLine = (item: SceneItem, box: Box, phone: boolean) => (item.kind === "strip" && Boolean(item.inline)) || box.h < (phone ? 40 : 46);

function fitLabels(stage: HTMLElement, scene: Scene, geo: Geometry, boxes: Map<string, Box>) {
  const nodes = [...stage.querySelectorAll<HTMLElement>("[data-label]")];
  const labels: Array<Omit<Measured, "name" | "value">> = [];
  for (const node of nodes) {
    const holder = node.parentElement as HTMLElement;
    const item = scene.items.find((one) => keyOf(one) === holder.dataset.item);
    const box = item && boxes.get(item.id);
    delete node.dataset.place;
    delete node.dataset.wrap;
    delete node.dataset.short;
    delete node.dataset.inline;
    delete node.dataset.tight;
    node.style.marginLeft = "";
    node.dataset.size = box && box.h >= 160 ? "huge" : box && box.h >= 112 ? "big" : box && box.h < 46 ? "low" : "";
    // One line has its own, smaller type: measure it that way.
    if (item && box && onOneLine(item, box, geo.phone)) node.dataset.inline = "";
    if (item && box && "row" in item) labels.push({ node, item, box });
  }
  // Read everything first, then write: one layout for the whole desk.
  const measured: Measured[] = labels.map((label) => ({
    ...label,
    name: label.node.querySelector<HTMLElement>("[data-name]")?.offsetWidth ?? 0,
    value: label.node.querySelector<HTMLElement>("[data-value]")?.offsetWidth ?? 0,
  }));
  const paper = scene.items.filter((item) => item.kind === "strip" || item.kind === "unchecked" || item.kind === "waiting");
  const lineHeight = geo.phone ? 26 : 36;
  const placeAll = (brief: boolean) => {
    // Labels already standing on the mat count as taken, so a later one can't cover them.
    const taken: Array<Pick<Box, "x" | "y" | "w" | "h">> = [];
    return measured.map(({ item, box, name, value }) => {
      const strips = paper.filter((one) => one.id !== item.id).map((one) => boxes.get(one.id) as Box);
      const others = [...strips, ...taken];
      const fit = placeLabel({
        nameWidth: name,
        valueWidth: value,
        strip: box,
        free: freeBeside(box, others, geo.width),
        belowFree: (width, lines) => {
          const y = box.y + box.h + 2;
          const x = Math.max(0, Math.min(box.x, geo.width - width));
          const high = lines * lineHeight;
          const clear = (one: Pick<Box, "x" | "y" | "w" | "h">, gap: number) => one.y >= y + high || one.y + one.h <= y || one.x >= x + width + gap || one.x + one.w <= x - gap;
          // Close beside another strip it would read as that strip’s name.
          return width <= geo.width && y + high <= geo.height && strips.every((one) => clear(one, BESIDE)) && taken.every((one) => clear(one, 0));
        },
        padding: (geo.phone ? (geo.width < 343 ? 10 : 18) : 28) + (item.kind === "strip" && item.afterTape ? 16 : 0),
        inline: onOneLine(item, box, geo.phone),
        brief,
        ...(item.kind === "strip" && item.label ? { fixed: item.label } : item.kind === "unchecked" || item.kind === "waiting" ? { fixed: "right" as const } : {}),
      });
      const line = fit.valueOnly ? value : fit.inline ? name + value + (name && value ? 9 : 0) : Math.max(name, value);
      if (fit.place === "below" || fit.place === "above") {
        const h = (fit.inline || fit.valueOnly ? 1 : 2) * lineHeight;
        taken.push({ x: Math.max(0, Math.min(box.x, geo.width - line)), y: fit.place === "below" ? box.y + box.h : box.y - h, w: line, h });
      } else if (fit.place === "left" || fit.place === "right") {
        const w = line + 14;
        taken.push({ x: fit.place === "right" ? box.x + box.w : box.x - w, y: box.y, w, h: box.h });
      }
      return { fit, line };
    });
  };
  let placed = placeAll(false);
  if (placed.some(({ fit }) => fit.lost)) {
    const brief = placeAll(true);
    if (!brief.some(({ fit }) => fit.lost)) placed = brief;
  }
  measured.forEach(({ node, box }, index) => {
    const { fit, line } = placed[index];
    node.dataset.place = fit.place;
    if (fit.wrap) node.dataset.wrap = "";
    if (fit.valueOnly) node.dataset.short = "";
    if (fit.inline) node.dataset.inline = "";
    else delete node.dataset.inline;
    if (fit.tight) node.dataset.tight = "";
    if (fit.place === "below" || fit.place === "above") {
      const over = box.x + line + 6 - geo.width;
      if (over > 0) node.style.marginLeft = px(-Math.min(over, box.x));
      else if (geo.phone && box.x > 4) node.style.marginLeft = px(5); // clear of the paper beside it
    }
  });
}

/**
 * The checkup sheet is as tall as its lines. Too tall for the desk: it feeds up, like a printer.
 * The finished sheet is shown whole: beside the card it shrinks to fit, above the card (phones) the desk grows to fit it.
 */
function feedReport(stage: HTMLElement, scene: Scene, geo: Geometry, boxes: Map<string, Box>) {
  stage.style.height = "";
  const item = scene.items.find((one) => one.kind === "report");
  const box = item && boxes.get(item.id);
  const node = item && stage.querySelector<HTMLElement>(`[data-item="${keyOf(item)}"]`);
  if (!item || item.kind !== "report" || !box || !node) return;
  node.style.height = "auto";
  const tall = node.offsetHeight;
  const room = geo.height - geo.bottom - box.y;
  let { y } = box;
  let shrink = 1;
  const whole = item.whole || item.read;
  if (whole && cardIsBelow()) stage.style.height = px(box.y * 2 + tall + SHADOW);
  else if (tall > room) {
    if (whole) shrink = Math.max(0.42, room / tall);
    else {
      const row = item.focusLine === undefined ? null : node.querySelectorAll<HTMLElement>("[data-line]")[item.focusLine];
      y -= row ? Math.max(0, Math.min(tall - room, row.offsetTop + row.offsetHeight / 2 - room / 2)) : tall - room;
    }
  }
  node.style.transformOrigin = shrink < 1 ? "0 0" : "";
  node.style.transform = `translate(${px(box.x + (box.w * (1 - shrink)) / 2)}, ${px(y)}) rotate(${box.tilt}deg)${shrink < 1 ? ` scale(${shrink})` : ""}`;
}

/* ---------------- the stage ---------------- */

export function PaperStage({
  scene,
  play,
  liveKey,
  sources,
  report,
  asking = false,
  still = false,
}: {
  scene: Scene;
  /** Show how the paper gets here. Off when going back or switching company. */
  play: boolean;
  /** Same value: the step did not change, only the learner's own amount. */
  liveKey: string;
  sources: Record<string, Source>;
  /** The checkup sheet, when the scene has one. */
  report?: ReactNode;
  asking?: boolean;
  /** Draw the first scene without its entrance. */
  still?: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<StageSize | null>(null);
  const [fonts, setFonts] = useState(false);
  const [shown, dispatch] = useReducer(next, null, () => ({
    scene,
    turn: 0,
    fresh: new Set(scene.items.map(keyOf)),
    parents: new Set<string>(),
    leaving: [],
    last: scene,
    play: !still,
    live: false,
  }));

  // Take the new scene, after the scissors when something is cut.
  const wanted = useRef({ scene, liveKey });
  const pending = useRef(0);
  useLayoutEffect(() => {
    if (wanted.current.scene === scene) return;
    const live = wanted.current.liveKey === liveKey;
    const busy = pending.current !== 0;
    window.clearTimeout(pending.current);
    pending.current = 0;
    wanted.current = { scene, liveKey };
    const element = stage.current;
    delete element?.dataset.cutting;
    const show = () => dispatch({ type: "show", scene, play: play && !live, live });
    const old = new Set(shown.scene.items.map(keyOf));
    const cut = scene.items.find((item): item is StripItem => item.kind === "strip" && Boolean(item.cut) && !old.has(keyOf(item)));
    // A press while the scissors are still moving goes straight on.
    if (!element || !cut?.cut || !play || live || busy || calm() || !size) {
      show();
      return;
    }
    const { geo } = layoutScene(shown.scene, size);
    const x = geo.x(cut.cut.at);
    const top = geo.y(cut.cut.row ?? 0);
    element.style.setProperty("--cut-x", px(x));
    element.style.setProperty("--cut-top", px(top));
    element.style.setProperty("--cut-height", px(geo.rowHeight));
    element.dataset.cutting = cut.cut.of;
    pending.current = window.setTimeout(() => {
      pending.current = 0;
      delete element.dataset.cutting;
      show();
    }, CUT_TIME);
  }, [scene, liveKey, play, shown.scene, size]);
  useEffect(() => () => window.clearTimeout(pending.current), []);

  useEffect(() => {
    if (!shown.leaving.length) return;
    const timer = window.setTimeout(() => dispatch({ type: "left" }), calm() ? 0 : LEAVE_TIME);
    return () => window.clearTimeout(timer);
  }, [shown.leaving]);

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () =>
      setSize((before) => {
        const { clientWidth: width, clientHeight: height } = element;
        if (!width || !height || (before?.width === width && before.height === height)) return before;
        // A new size is not a movement: put everything in place, then allow moving again.
        delete element.dataset.moves;
        requestAnimationFrame(() => requestAnimationFrame(() => (element.dataset.moves = "")));
        return { width, height };
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    let gone = false;
    // Label widths are only right once the fonts are in.
    document.fonts.ready.then(() => !gone && setFonts(true));
    return () => {
      gone = true;
      observer.disconnect();
    };
  }, []);

  const laid = size ? layoutScene(shown.scene, { ...size, asking }) : null;

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element || !size) return;
    const { geo, boxes } = layoutScene(shown.scene, { ...size, asking });
    fitLabels(element, shown.scene, geo, boxes);
    feedReport(element, shown.scene, geo, boxes);
    // The mat's grid is the ruler continued.
    const mat = element.closest("[data-desk]")?.querySelector<HTMLElement>("[data-mat]");
    if (mat) {
      const here = element.getBoundingClientRect();
      const there = mat.getBoundingClientRect();
      const step = Math.max(24, geo.length(shown.scene.step));
      const minor = geo.length(shown.scene.minor);
      mat.style.setProperty("--x0", px(here.left - there.left + geo.left));
      mat.style.setProperty("--y0", px(here.top - there.top + geo.y(0)));
      mat.style.setProperty("--major", px(step));
      mat.style.setProperty("--minor", px(minor < 7 ? step : minor));
      if (!mat.dataset.placed) requestAnimationFrame(() => (mat.dataset.placed = ""));
    }
  }, [shown, size, asking, fonts, report]);

  const was = size && shown.leaving.length ? layoutScene(shown.last, size) : null;
  const early = laid ? null : serverBoxes(shown.scene, asking);
  const { geo } = laid ?? layoutScene(shown.scene, usual.desk);
  const marks = rulerMarks(shown.scene, geo);

  return (
    <div
      ref={stage}
      className={styles.stage}
      data-stage=""
      data-ready={laid ? "" : undefined}
      data-play={shown.play ? "" : undefined}
      data-live={shown.live ? "" : undefined}
    >
      <div className={styles.ruler} aria-hidden="true">
        {marks.map((amount, index) => (
          <span
            key={index}
            data-edge={index === 0 ? "start" : geo.x(amount) > geo.width - 26 ? "end" : undefined}
            style={{ left: laid ? px(geo.x(amount)) : percent(geo.x(amount), geo.width) }}
          >
            {rulerText[shown.scene.unit](amount)}
          </span>
        ))}
      </div>
      {[...shown.scene.items, ...shown.leaving].map((item, index) => {
        const key = keyOf(item);
        const leaving = index >= shown.scene.items.length;
        const at = leaving ? was : laid;
        const box = at?.boxes.get(item.id);
        const fresh = !leaving && shown.fresh.has(key);
        return (
          <div
            key={key}
            className={styles.item}
            data-item={key}
            data-kind={item.kind}
            data-ev={"ev" in item ? item.ev : undefined}
            data-look={item.kind === "strip" ? item.look : undefined}
            data-tear={item.kind === "strip" ? item.tear : undefined}
            data-tape={item.kind === "strip" && item.afterTape ? "" : undefined}
            data-enter={fresh ? entrance(item) : undefined}
            data-parent={shown.parents.has(key) ? "" : undefined}
            data-edge={item.kind === "chip" ? (laid && chipOutside(laid.geo, item.at) ? "start" : "end") : undefined}
            data-leaving={leaving ? "" : undefined}
            style={box && at ? boxStyle(item, box, at.geo) : early?.(item.id)}
          >
            {item.kind === "caption" || item.kind === "join" || item.kind === "chip" ? null : (
              <div className={styles.lift} aria-hidden="true"><div className={styles.paper} /></div>
            )}
            {item.kind === "strip" && item.enter === "unroll" && fresh ? <i className={styles.roll} aria-hidden="true" /> : null}
            <Writing item={item} sources={sources} report={report} />
          </div>
        );
      })}
      <Scissors />
    </div>
  );
}
