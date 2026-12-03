"use client";

// Shared, presentation-only helpers for the redesign-v3 prototypes.
// All P/E arithmetic goes through the production domain function.
import { useMemo, useState } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";
import {
  deriveConceptState,
  type ConceptId,
  type ConceptProgressState,
} from "@/lib/learning-progress";
import { calculateEducationalPe, type EducationalPe } from "@/lib/pe-ratio-learning";

/** Read-only view of learning progress. Prototypes never write progress. */
export function useConceptStates(): {
  hydrated: boolean;
  stateOf: (id: ConceptId) => ConceptProgressState | "pending";
  exploredCount: number | null;
} {
  const { isHydrated, progress } = useLearningProgress();
  return {
    hydrated: isHydrated,
    stateOf: (id) => (isHydrated ? deriveConceptState(id, progress) : "pending"),
    exploredCount: isHydrated ? progress.exploredConceptIds.length : null,
  };
}

export type PeScenario = {
  priceInput: string;
  setPriceInput: (value: string) => void;
  result: EducationalPe | null;
  error: string | null;
};

export function useEducationalPe(dilutedEps: string, initialPrice = ""): PeScenario {
  const [priceInput, setPriceInput] = useState(initialPrice);
  const { result, error } = useMemo(() => {
    if (!priceInput.trim()) return { result: null, error: null };
    try {
      return { result: calculateEducationalPe(priceInput, dilutedEps), error: null };
    } catch (caught) {
      return {
        result: null,
        error: caught instanceof Error ? caught.message : "Enter a positive price.",
      };
    }
  }, [priceInput, dilutedEps]);
  return { priceInput, setPriceInput, result, error };
}

/** Derived P/E for a list of educational prices, skipping invalid ones. */
export function peLadder(prices: string[], dilutedEps: string): { price: string; ratio: string }[] {
  return prices.flatMap((price) => {
    try {
      return [{ price, ratio: calculateEducationalPe(price, dilutedEps).displayRatio }];
    } catch {
      return [];
    }
  });
}
