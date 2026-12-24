"use client";

import type { Source } from "@/lib/lesson-scenes/types";
import type { Scene } from "@/lib/paper-scene";

import { PaperStage } from "@/components/paper/paper-stage";

/** One drawing that doesn't change: no steps, no entrance. */
export function FlatYear({ scene, sources }: { scene: Scene; sources: Record<string, Source> }) {
  return <PaperStage scene={scene} play={false} still liveKey="flat" sources={sources} />;
}
