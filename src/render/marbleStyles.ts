export type MarblePattern = "stripe" | "band" | "check";

export interface MarbleStyle {
  readonly color: string;
  readonly accentColor: string;
  readonly pattern: MarblePattern;
}

const MARBLE_DESIGNS: readonly MarbleStyle[] = [
  { color: "#df3f43", accentColor: "#fff1c7", pattern: "stripe" },
  { color: "#2d6fd2", accentColor: "#f9d95b", pattern: "band" },
  { color: "#f4b52f", accentColor: "#20314d", pattern: "check" },
  { color: "#228c70", accentColor: "#f5f3df", pattern: "stripe" },
  { color: "#7445a8", accentColor: "#8ce5de", pattern: "band" },
  { color: "#e75991", accentColor: "#2b1d4c", pattern: "check" },
  { color: "#159fa4", accentColor: "#ffdf70", pattern: "stripe" },
  { color: "#e86f24", accentColor: "#f7f1d8", pattern: "band" },
  { color: "#6d8e31", accentColor: "#ff7e59", pattern: "check" },
  { color: "#384875", accentColor: "#f18e46", pattern: "stripe" },
  { color: "#ad3f38", accentColor: "#8fd9ee", pattern: "band" },
  { color: "#266892", accentColor: "#ffb7c7", pattern: "check" },
  { color: "#c7861b", accentColor: "#45305f", pattern: "stripe" },
  { color: "#3f7e58", accentColor: "#ffd4a0", pattern: "band" },
  { color: "#7b507a", accentColor: "#d3ef87", pattern: "check" },
];

export function marbleStripeBackground(style: MarbleStyle): string {
  if (style.pattern === "band")
    return `linear-gradient(0deg, ${style.color} 35%, ${style.accentColor} 35% 65%, ${style.color} 65%)`;
  if (style.pattern === "check")
    return `repeating-conic-gradient(${style.color} 0 25%, ${style.accentColor} 25% 50%) center / 10px 10px`;
  return `repeating-linear-gradient(135deg, ${style.color} 0 7px, ${style.accentColor} 7px 11px, ${style.color} 11px 18px)`;
}

export function createMarbleStyles(count: number): MarbleStyle[] {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError("Marble style count must be a non-negative safe integer");
  }

  return Array.from({ length: count }, (_, index) => {
    return MARBLE_DESIGNS[index % MARBLE_DESIGNS.length];
  });
}
