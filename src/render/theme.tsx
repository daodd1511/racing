import { createContext, useSyncExternalStore } from "react";

export const THEMES = [
  {
    id: "factory",
    name: "Arcade Factory",
    sky: "#afced2",
    floor: "#647e89",
    ink: "#21364d",
    accent: "#e85627",
    trim: "#ffc443",
  },
  {
    id: "neon",
    name: "Neon Rush",
    sky: "#151532",
    floor: "#202144",
    ink: "#251953",
    accent: "#f157be",
    trim: "#36f4ed",
  },
  {
    id: "toybox",
    name: "Toybox",
    sky: "#ffddaf",
    floor: "#b2c97c",
    ink: "#304c96",
    accent: "#ed5242",
    trim: "#ffcf3b",
  },
  {
    id: "sky",
    name: "Sky Circuit",
    sky: "#95d3e6",
    floor: "#95d3e6",
    ink: "#366998",
    accent: "#4faeb9",
    trim: "#fff9e6",
  },
  {
    id: "carnival",
    name: "Midnight Carnival",
    sky: "#302146",
    floor: "#412953",
    ink: "#462451",
    accent: "#d93461",
    trim: "#ffcb62",
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export const ThemeContext = createContext<ThemeId>("factory");

const motion =
  typeof window === "undefined"
    ? undefined
    : window.matchMedia?.("(prefers-reduced-motion: reduce)");
function subscribe(change: () => void) {
  motion?.addEventListener("change", change);
  return () => motion?.removeEventListener("change", change);
}
function reduced() {
  return motion?.matches ?? false;
}
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, reduced, reduced);
}
