/* A lesson's desk seen from far away: the same paper, no words, no JavaScript.
   Used on lesson lists and on the link to the next lesson. */
import { Suspense, type CSSProperties } from "react";

import type { ConceptId } from "@/lib/lesson-catalog";
import { loadSmallScene } from "@/lib/lesson-scenes/build";
import { layoutScene, type Scene } from "@/lib/paper-scene";

import styles from "./paper.module.css";

const size = { width: 320, height: 200, mode: "desk" as const };
const part = (value: number, whole: number) => `${Math.round((value / whole) * 1e4) / 100}%`;

function Papers({ scene }: { scene: Scene }) {
  const { geo, boxes } = layoutScene(scene, size);
  return scene.items.map((item) => {
    if (item.kind === "caption" || item.kind === "join" || item.kind === "chip" || item.kind === "pin" || item.kind === "flag") return null;
    const box = boxes.get(item.id);
    if (!box) return null;
    const style: Record<string, string | number> = {
      left: part(box.x, size.width),
      top: part(box.y, size.height),
      width: part(box.w, size.width),
      height: part(box.h, size.height),
      zIndex: box.z,
      opacity: box.opacity,
      "--tilt": `${box.tilt}deg`,
      "--z": "2.5px",
    };
    if (item.kind === "strip" && item.each) style["--each"] = part(geo.length(item.each), box.w);
    return (
      <div
        key={item.id}
        className={styles.item}
        data-kind={item.kind}
        data-ev={"ev" in item ? item.ev : undefined}
        data-look={item.kind === "strip" ? item.look : undefined}
        data-tear={item.kind === "strip" ? item.tear : undefined}
        style={style as CSSProperties}
      >
        <div className={styles.lift}><div className={styles.paper} /></div>
        {item.kind === "report" || item.kind === "sheet" ? <i className={styles.ruled} /> : null}
      </div>
    );
  });
}

async function Loaded({ id, query }: { id: ConceptId; query?: string }) {
  const scene = await loadSmallScene(id, query);
  return scene ? <Papers scene={scene} /> : null;
}

export function SmallDesk({ id, query, plain = false }: { id: ConceptId; query?: string; plain?: boolean }) {
  return (
    <div className={styles.small} data-plain={plain || undefined} aria-hidden="true">
      <Suspense fallback={null}><Loaded id={id} query={query} /></Suspense>
    </div>
  );
}
