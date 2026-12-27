import type { Spec } from "../modules/types";
import { SCALE } from "../race/scale";
import type { Vector3 } from "../race/types";
import { ARC, COURSE_COLUMNS } from "./arc";
import { CONNECTOR_EDGE_CLEARANCE, HAIRPIN_REACH_PER_DROP } from "./connectors";
import { COURSE_MODULES, courseParamValues } from "./courseModules";
import { buildFinishSpec, buildStartSpec } from "./startFinish";
import type { ArcSlot, BoardSpec } from "./types";

const SLOT_GAP = 7 * SCALE.cellPitch;
/** Matches the broadcast camera's trail, so the camera clears the last Module
 * before the marble it follows reaches the finish line. */
const FINISH_GAP = 20 * SCALE.cellPitch;
const SAME_ROW_CONNECTOR_GRADE = 0.12;
const connectorMargin = 2 * SCALE.cellPitch;

/** Travel and descent of the same-row connector that leads into a Slot. */
export function slotApproach(slot: ArcSlot): { readonly travel: number; readonly drop: number } {
  const travel = slot.kind === "finish" ? FINISH_GAP : SLOT_GAP;
  return { travel, drop: travel * SAME_ROW_CONNECTOR_GRADE };
}

function roundUpToCell(value: number): number {
  // Blender saves float32 frames; sub-micrometer roundoff must not add a whole Cell.
  return Math.ceil(value / SCALE.cellPitch - 1e-5) * SCALE.cellPitch;
}
function vector(x: number, y: number, z: number): Vector3 {
  return Object.freeze([x, y, z]);
}

interface ProjectedSize {
  readonly travel: number;
  readonly vertical: number;
  readonly depth: number;
  readonly minYFromEntry: number;
  readonly maxYFromEntry: number;
  readonly exitDrop: number;
}

function finiteSpan(min: number, max: number, moduleId: string, axis: string): number {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) {
    throw new Error(`Module ${moduleId} has invalid default ${axis} bounds`);
  }
  return max - min;
}

function projectedSpecSize(spec: Spec, id: string): ProjectedSize {
  const { min, max } = spec.footprint.bounds;
  if (![...spec.footprint.entry.position, ...spec.footprint.exit.position].every(Number.isFinite))
    throw new Error(`Module ${id} has non-finite Anchors`);
  return Object.freeze({
    travel: finiteSpan(min[2], max[2], id, "travel"),
    vertical: finiteSpan(min[1], max[1], id, "vertical"),
    depth: finiteSpan(min[0], max[0], id, "depth"),
    minYFromEntry: min[1] - spec.footprint.entry.position[1],
    maxYFromEntry: max[1] - spec.footprint.entry.position[1],
    exitDrop: spec.footprint.entry.position[1] - spec.footprint.exit.position[1],
  });
}

/** Specs follow the Arc's slot order, including Start and Finish. */
export function buildBoard(specs: readonly Spec[], arc: readonly ArcSlot[] = ARC): BoardSpec {
  const rows = arc.at(-1)!.row + 1;
  if (specs.length !== arc.length)
    throw new Error(`Board needs ${arc.length} configured Slot Specs`);
  const sizes = specs.map((spec, index) => projectedSpecSize(spec, `slot-${index}`));
  const modules = sizes.filter((_, i) => arc[i].kind === "module");

  let widestRow = 0;
  let rowSpan = 0;
  for (let row = 0; row < rows; row++) {
    let entryY = 0,
      minY = Infinity,
      maxY = -Infinity;
    const rowSlots = arc.filter((item) => item.row === row);
    let width = 0;
    for (const [index, slot] of rowSlots.entries()) {
      const size = sizes[slot.slotIndex];
      if (index > 0) {
        const approach = slotApproach(slot);
        width += approach.travel;
        entryY -= approach.drop;
      }
      width += size.travel;
      minY = Math.min(minY, entryY + size.minYFromEntry);
      maxY = Math.max(maxY, entryY + size.maxYFromEntry);
      entryY -= size.exitDrop;
    }
    widestRow = Math.max(widestRow, width);
    rowSpan = Math.max(rowSpan, maxY - minY);
  }
  const bayWidth = roundUpToCell((widestRow + connectorMargin * 2) / COURSE_COLUMNS);
  const bayHeight = roundUpToCell(rowSpan) + connectorMargin * 2;
  const maximumDrop = Math.max(...sizes.map((size) => size.exitDrop));
  const edgeMargin = roundUpToCell(
    CONNECTOR_EDGE_CLEARANCE +
      HAIRPIN_REACH_PER_DROP * bayHeight * 2 +
      maximumDrop +
      bayHeight / 2 +
      SCALE.marbleRadius * 2,
  );
  const width = COURSE_COLUMNS * bayWidth + edgeMargin * 2;
  const height = rows * bayHeight + edgeMargin * 2;
  const depth = roundUpToCell(Math.max(...modules.map((size) => size.depth))) + edgeMargin * 2;
  return Object.freeze({
    columns: COURSE_COLUMNS,
    rows,
    cellPitch: SCALE.cellPitch,
    bayWidth,
    bayHeight,
    edgeMargin,
    bounds: Object.freeze({
      min: vector(-width / 2, -height / 2, -depth / 2),
      max: vector(width / 2, height / 2, depth / 2),
    }),
  });
}

/** Compatibility Board for callers using the original Course defaults. */
export const BOARD = buildBoard(
  ARC.map((slot) => {
    if (slot.kind !== "module") return slot.kind === "start" ? buildStartSpec() : buildFinishSpec();
    const module = COURSE_MODULES.find((entry) => entry.id === slot.fixedModuleId);
    if (!module) throw new Error(`Unknown Module ${slot.fixedModuleId}`);
    return module.buildSpec(courseParamValues(module));
  }),
);
