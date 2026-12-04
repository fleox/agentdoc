// Holds the features of this build (registered once by main.tsx from
// src/features/index.ts) and aggregates their routes, nav items and
// slots (mirror of AgentCRM src/app/featureRegistry.ts, without modules).

import { useSyncExternalStore } from "react";
import { registerI18nNamespace } from "../i18n";
import type { Feature, FeatureSlots, SlotName } from "../features/types";

let features: Feature[] = [];
let version = 0;
const listeners = new Set<() => void>();

export function registerFeatures(list: Feature[]): void {
  features = list;
  for (const f of list) registerI18nNamespace(f.id, f.i18n);
  version++;
  for (const l of [...listeners]) l();
}

export function getFeatures(): Feature[] {
  return features;
}

type SlotItem<K extends SlotName> = NonNullable<FeatureSlots[K]> extends Array<infer T> ? T : NonNullable<FeatureSlots[K]>;

// Every feature's contributions to a slot, ordered by `order`.
export function getSlot<K extends SlotName>(name: K): SlotItem<K>[] {
  const out: SlotItem<K>[] = [];
  for (const f of features) {
    const v = f.slots?.[name];
    if (v === undefined) continue;
    if (Array.isArray(v)) out.push(...(v as SlotItem<K>[]));
    else out.push(v as SlotItem<K>);
  }
  return out.sort((a, b) => ((a as { order?: number }).order ?? 100) - ((b as { order?: number }).order ?? 100));
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useFeatures(): Feature[] {
  useSyncExternalStore(subscribe, () => version, () => version);
  return features;
}

export function useSlot<K extends SlotName>(name: K): SlotItem<K>[] {
  useSyncExternalStore(subscribe, () => version, () => version);
  return getSlot(name);
}
