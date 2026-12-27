import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MathUtils, Vector3 } from "three";
import { sampleMarble } from "../../race/interpolation";
import type { MarbleTransform, RaceFrameRef, RaceSnapshot } from "../../race/liveTypes";
import type { MarbleStyle } from "../../render/marbleStyles";

const LABEL_OFFSET = 34;

interface LabelBox {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  marbleY: number;
  visible: boolean;
}

export function layoutLabels(labels: LabelBox[], priority: number) {
  const placed: LabelBox[] = [];
  const tracked = labels.find((label) => label.index === priority);
  labels.sort(
    (a, b) =>
      Number(b.index === priority) - Number(a.index === priority) ||
      Number(b.visible) - Number(a.visible) ||
      a.index - b.index,
  );
  for (const label of labels) {
    // Require extra space before a hidden name returns at the edge of a cluster.
    const gap = label.visible ? 5 : 12;
    const coversTracked =
      tracked &&
      label !== tracked &&
      Math.abs(tracked.x - label.x) < label.width / 2 + 12 &&
      Math.abs(tracked.marbleY - label.y) < label.height / 2 + 12;
    label.visible =
      !coversTracked &&
      !placed.some(
        (other) =>
          Math.abs(other.x - label.x) < (other.width + label.width) / 2 + gap &&
          Math.abs(other.y - label.y) < (other.height + label.height) / 2 + gap,
      );
    if (label.visible) placed.push(label);
  }
}

interface MarbleLabelsProps {
  readonly favorite?: number | null;
  readonly names: readonly string[];
  readonly styles: readonly MarbleStyle[];
  readonly transforms: readonly MarbleTransform[];
  readonly frameRef?: RaceFrameRef;
  readonly snapshot: RaceSnapshot | null;
}

export function MarbleLabels({
  favorite,
  names,
  styles,
  transforms,
  frameRef,
  snapshot,
}: MarbleLabelsProps) {
  const elements = useRef<Array<HTMLSpanElement | null>>([]);
  const point = useRef(new Vector3());
  const boxes = useMemo(
    () =>
      names.map((_, index) => ({
        index,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        marbleY: 0,
        visible: false,
      })),
    [names],
  );

  useFrame(({ camera, size }) => {
    const current = frameRef?.current ?? snapshot;
    const candidates: LabelBox[] = [];
    camera.updateMatrixWorld();
    for (const box of boxes) {
      const element = elements.current[box.index];
      const marble = (current?.marbleTransforms ?? transforms)[box.index];
      if (!element || !marble || (favorite != null && favorite !== box.index)) {
        box.visible = false;
        continue;
      }
      const p = point.current;
      if (frameRef) sampleMarble(frameRef, marble, p);
      else p.set(...marble.position);
      p.project(camera);
      if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1) {
        box.visible = false;
        continue;
      }
      box.width = element.offsetWidth;
      box.height = element.offsetHeight;
      box.x = ((p.x + 1) * size.width) / 2;
      box.marbleY = ((1 - p.y) * size.height) / 2;
      box.y = box.marbleY - LABEL_OFFSET - box.height / 2;
      if (box.y < box.height / 2) box.y += 2 * LABEL_OFFSET + box.height;
      box.x = MathUtils.clamp(box.x, box.width / 2 + 3, size.width - box.width / 2 - 3);
      candidates.push(box);
    }
    layoutLabels(candidates, favorite ?? current?.decisiveMarbleIndex ?? -1);
    for (const box of boxes) {
      const element = elements.current[box.index];
      if (!element) continue;
      element.style.visibility = box.visible ? "visible" : "hidden";
      if (box.visible)
        element.style.transform = `translate3d(${box.x}px,${box.y}px,0) translate(-50%,-50%)`;
    }
  });

  // The screen overlay stays anchored to the viewport even when the world origin is behind the camera.
  return (
    <Html
      aria-hidden="true"
      calculatePosition={() => [0, 0]}
      onOcclude={() => {}}
      zIndexRange={[1, 0]}
      style={{ pointerEvents: "none" }}
    >
      {names.map((name, index) => (
        <span
          style={favorite === index ? { outline: "2px solid #fffb9c" } : undefined}
          className="marble-name-label"
          key={index}
          ref={(element) => {
            elements.current[index] = element;
          }}
        >
          <span
            className="marble-name-label__swatch"
            style={{ backgroundColor: styles[index]?.color }}
          />
          <span className="marble-name-label__text">{name}</span>
        </span>
      ))}
    </Html>
  );
}
