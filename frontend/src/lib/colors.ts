import { useMemo, useRef } from "react";
import { useMediaQuery } from "./media";

// Categorical palette (validated for colour-vision deficiencies in both modes).
// Slots are assigned in fixed order and stay with the country, never with its rank. The orange-red comes fifth and the
// greens sixth and eighth, so the first four countries never wear a colour near hostile red or cooperative green.
// The first four are told apart pair by pair in both modes, not only from their neighbours: dark plum is a deeper
// purple (#8858b0) so it never reads as the pink beside it (all four ΔE ≥ 8.6 for colour-blind eyes, ≥ 15 for others).
export const PALETTE = {
  light: ["#2a78d6", "#e87ba4", "#eda100", "#8f3f71", "#eb6834", "#1baf7a", "#6250d6", "#008300"],
  dark: ["#3987e5", "#d55181", "#c98500", "#8858b0", "#d95926", "#199e70", "#9085e9", "#008300"],
};
export const AVERAGE_COLOR = { light: "#898781", dark: "#a3a29b" };

export type Scheme = "light" | "dark";

export function useColorScheme(): Scheme {
  return useMediaQuery("(prefers-color-scheme: dark)") ? "dark" : "light";
}

/** Keep each key's colour slot while keys are added or removed (colour follows the entity). */
export function assignSlots(previous: Record<string, number>, keys: string[], slots = 8): Record<string, number> {
  const next: Record<string, number> = {};
  for (const key of keys) if (key in previous) next[key] = previous[key];
  for (const key of keys) {
    if (key in next) continue;
    const used = new Set(Object.values(next));
    let slot = 0;
    while (used.has(slot) && slot < slots - 1) slot += 1;
    next[key] = slot;
  }
  return next;
}

export function useStableSlots(keys: string[]): Record<string, number> {
  const memory = useRef<Record<string, number>>({});
  memory.current = assignSlots(memory.current, keys);
  return memory.current;
}

/** Each country's chart colour. The same object while the countries and theme stay the same, so the 3D views do not
 *  redraw needlessly. */
export function useCountryColors(countries: string[]): Record<string, string> {
  const scheme = useColorScheme();
  const slots = useStableSlots(countries);
  const key = countries.map((c) => `${c}=${PALETTE[scheme][slots[c] ?? 0]}`).join(",");
  return useMemo(() => Object.fromEntries(key.split(",").filter(Boolean).map((pair) => pair.split("="))), [key]);
}
