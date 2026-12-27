import { ThemeContext, THEMES, useReducedMotion } from "../../render/theme";
import { useContext, memo, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Shape, Path, Color, Object3D, type InstancedMesh, type MeshStandardMaterial } from "three";
import type { Course } from "../types";
import type { Vector3 } from "../../race/types";

interface Piece {
  position: Vector3;
  size: Vector3;
  color: string;
  tilt?: number;
}

const cream = "#ffefc6";
const palette = ["#e6422c", cream, "#4b8ece", "#ffbe28", "#2bb09d", "#eb718c", "#233854"];

function scenery(course: Course, theme: (typeof THEMES)[number]) {
  const { ink: navy, accent: coral, trim: yellow, id } = theme;
  const wheels: Piece[] = [];
  const blocks: Piece[] = [],
    crowd: Piece[] = [],
    round: Piece[] = [],
    peaks: Piece[] = [],
    flags: Piece[] = [];

  const panel = (position: Vector3, size: Vector3, color: string, tilt = 0) =>
    blocks.push({ position, size, color, tilt });
  const sphere = (position: Vector3, r: number, color: string) =>
    round.push({ position, size: [r, r, r], color });
  for (const { spec, slotIndex } of course.modules) {
    const { bounds, entry, exit } = spec.footprint;
    const x = (bounds.min[0] + bounds.max[0]) / 2;
    const y = (entry.position[1] + exit.position[1]) / 2;
    const z = bounds.min[2] - 0.42;
    const accent = [coral, navy, yellow][slotIndex % 3];
    const width = Math.min(1.64, bounds.max[0] - bounds.min[0] - 0.14);
    for (const sign of [-1, 1]) {
      panel([x + sign * width * 0.4, y - 0.028, z - 0.15], [0.055, 0.56, 0.07], navy);
      panel([x + sign * width * 0.4, y - 0.29, z + 0.18], [0.055, 0.048, 0.74], navy);
      panel([x + sign * width * 0.47, y + 0.3, z - 0.28], [0.014, 0.84, 0.014], cream);
      panel([x + sign * width * 0.47, y + 0.525, z - 0.28], [0.016, 0.39, 0.016], navy);
      sphere([x + sign * width * 0.47, y + 0.725, z - 0.28], 0.021, yellow);
    }
    for (let tier = 0; tier < 3; tier++) {
      const h = y + 0.03 + tier * 0.105,
        d = z - 0.115 * tier;
      panel([x, h, d], [width, 0.115, 0.126], tier === 1 ? cream : accent);
      const seats = Math.floor(width / 0.098);
      for (let i = 0; i < seats; i++) {
        const seed = slotIndex * 17 + tier * 13 + i * 7;
        if (seed % 11 === 0) continue;
        const cx = x + (i - (seats - 1) / 2) * 0.098;
        const r = 0.033 + 0.003 * (seed % 4);
        crowd.push({
          position: [cx, h + 0.057 + r, d],
          size: [r, r, r],
          color: palette[(seed + i * 3) % palette.length],
        });
      }
    }
    panel([x, y - 0.064, z + 0.024], [width, 0.085, 0.085], navy);
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14;
      const slope = (-0.085 * Math.PI * Math.cos(t * Math.PI)) / (width * 0.94);
      panel(
        [x + width * 0.94 * (t - 0.5), y + 0.71 - 0.085 * Math.sin(t * Math.PI), z - 0.28],
        [((width * 0.94) / 14) * Math.hypot(1, slope), 0.005, 0.005],
        navy,
        Math.atan(slope),
      );
      flags.push({
        position: [
          x + width * 0.94 * (t - 0.5),
          y + 0.66 - 0.085 * Math.sin(t * Math.PI),
          z - 0.28,
        ],
        size: [width * 0.061, 0.103, 0.012],
        color: [coral, cream, yellow, accent][i % 4],
      });
      for (let j = 0; j < 2; j++)
        panel(
          [x + width * (t - 0.5), y - 0.08 + j * 0.034, z + 0.069],
          [width / 14, 0.034, 0.007],
          (i + j) % 2 ? navy : cream,
        );
    }

    for (const side of [-1, 1]) {
      const px = x + side * (width / 2 + 0.18);
      const py = y + 0.36,
        pz = z - 0.6;
      if (id === "factory" || id === "carnival") {
        panel([px, y - 0.12, pz - 0.06], [0.08, 1, 0.07], navy);
        wheels.push({
          position: [px, py, pz],
          size: [0.25, 0.25, 0.05],
          color: side > 0 ? yellow : coral,
        });
        sphere([px, py, pz + 0.025], 0.055, navy);
        if (id === "factory") {
          panel([px, y - 0.04, pz - 0.16], [0.2, 1.38, 0.16], navy);
          panel([px, y + 0.57, pz - 0.16], [0.215, 0.055, 0.17], coral);
        } else {
          for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI) / 5;
            sphere(
              [px + 0.245 * Math.cos(a), py + 0.245 * Math.sin(a), pz],
              0.033,
              i % 2 ? cream : yellow,
            );
          }
        }
      } else if (id === "sky") {
        for (let j = -1; j <= 1; j++)
          round.push({
            position: [px + j * 0.16, py, pz],
            size: [0.2, j === 0 ? 0.2 : 0.118, 0.15],
            color: cream,
          });
      } else if (id === "toybox") {
        for (let j = 0; j < 4; j++) {
          const h = y - 0.17 + j * 0.23;
          panel([px, h, pz], [0.23, 0.22, 0.23], [coral, yellow, navy, "#39b990"][j]);
          sphere([px, h + 0.11, pz], 0.054, cream);
        }
      } else {
        for (let j = 0; j < 3; j++) {
          const tx = px + side * j * 0.133;
          const top = y + 0.8 - j * 0.18;
          panel([tx, top - 0.63, pz], [0.12, 1.26, 0.14], navy);
          panel([tx, top, pz], [0.12, 0.024, 0.14], j % 2 ? coral : yellow);
        }
      }
    }
  }
  const base = (-course.board.bayHeight * course.board.rows) / 2 - 0.7;
  for (let i = 0; i < 54; i++) {
    const angle = (2 * Math.PI * i) / 54;
    const x = 26 * Math.cos(angle),
      z = 20 * Math.sin(angle);
    const height = 11 + Math.sin(i * 7.4) * 4.3;
    if (id === "sky")
      peaks.push({
        position: [x, base + height / 2, z],
        size: [5, height, 5],
        color: ["#518997", "#689e9c", "#47858c"][i % 3],
      });
    if (id === "sky")
      peaks.push({
        position: [x, base + height * 0.9, z],
        size: [1.03, height * 0.205, 1.03],
        color: "#fff9ed",
      });
    if (id !== "sky") {
      panel([x, base + height / 2, z], [4, height, 4], i % 2 ? navy : theme.floor);
      panel([x, base + height, z], [4, 0.16, 4], yellow);
    }
    if (id === "sky" && i % 3 === 0)
      for (let j = 0; j < 3; j++)
        round.push({
          position: [x * 0.78 + j * 0.85, 6 + (i % 5) * 1.3 + 0.3 * (j % 2), z * 0.78],
          size: [1.25, 0.55 + (j % 2) * 0.33, 0.82],
          color: "#fffcf1",
        });
  }
  return { blocks, crowd, round, peaks, flags, wheels };
}

const jumpHeight = 0.053;

function CrowdMaterial() {
  const reduced = useReducedMotion();
  const time = useMemo(() => ({ value: -1 }), []);
  const compile = useMemo<MeshStandardMaterial["onBeforeCompile"]>(
    () => (shader) => {
      shader.uniforms.crowdTime = time;
      shader.vertexShader =
        "uniform float crowdTime;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
      if (crowdTime >= 0.0) {
        float wave = sin(crowdTime * 3.0 - instanceMatrix[3].x * 4.0);
        float lift = smoothstep(0.55, 1.0, wave);
        // Convert the jump from track units to the unit sphere before instance scaling.
        transformed.y += ${jumpHeight} * lift / instanceMatrix[1].y;
      }`,
        );
    },
    [time],
  );

  useFrame(({ clock }) => {
    time.value = reduced ? -1 : clock.elapsedTime;
  });

  return <meshStandardMaterial roughness={0.75} flatShading onBeforeCompile={compile} />;
}

function Batch({
  pieces,
  children,
  wave = false,
  spin = false,
}: {
  pieces: Piece[];
  children: ReactNode;
  wave?: boolean;
  spin?: boolean;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const obj = new Object3D(),
      color = new Color();
    pieces.forEach(({ position, size, color: tint, tilt }, index) => {
      obj.position.set(...position);
      obj.scale.set(...size);
      obj.rotation.z = tilt ?? 0;
      obj.updateMatrix();
      mesh.setMatrixAt(index, obj.matrix);
      mesh.setColorAt(index, color.set(tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (wave && mesh.boundingSphere) mesh.boundingSphere.radius += jumpHeight;
  }, [pieces, wave]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!spin || reduced || !mesh) return;
    const a = clock.elapsedTime * 0.42;
    const sine = Math.sin(a),
      cosine = Math.cos(a);
    const data = mesh.instanceMatrix.array;
    for (let i = 0; i < pieces.length; i++) {
      const r = pieces[i].size[0],
        offset = i * 16;
      const sin = sine * r * (i % 2 ? 1 : -1);
      data[offset] = data[offset + 5] = cosine * r;
      data[offset + 1] = sin;
      data[offset + 4] = -sin;
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pieces.length]}>
      {children}
      {wave ? <CrowdMaterial /> : <meshStandardMaterial roughness={0.75} flatShading />}
    </instancedMesh>
  );
}

function wheelShape(gear: boolean) {
  const outline = new Shape();
  if (gear) {
    for (let i = 0; i < 48; i++) {
      const angle = (i * Math.PI) / 24;
      const r = i % 4 < 2 ? 1 : 0.81;
      if (i === 0) outline.moveTo(r, 0);
      else outline.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    outline.closePath();
  } else outline.absarc(0, 0, 1, 0, Math.PI * 2);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const hole = new Path();
    hole.absarc(0.51 * Math.cos(a), 0.51 * Math.sin(a), 0.193, 0, 2 * Math.PI, true);
    outline.holes.push(hole);
  }
  return outline;
}

export const Festival = memo(function Festival({ course }: { course: Course }) {
  const id = useContext(ThemeContext);
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
  const { blocks, crowd, round, peaks, flags, wheels } = useMemo(
    () => scenery(course, theme),
    [course, theme],
  );
  return (
    <group name="trackside-festival">
      <Batch pieces={blocks}>
        <boxGeometry />
      </Batch>
      <Batch pieces={crowd} wave>
        <icosahedronGeometry args={[1, 1]} />
      </Batch>
      <Batch pieces={round}>
        <icosahedronGeometry args={[1, 1]} />
      </Batch>
      {wheels.length > 0 && (
        <Batch pieces={wheels} spin={id === "factory"}>
          <extrudeGeometry
            args={[
              wheelShape(id === "factory"),
              { depth: 1, bevelEnabled: false, curveSegments: 12 },
            ]}
          />
        </Batch>
      )}
      {peaks.length > 0 && (
        <Batch pieces={peaks}>
          <coneGeometry args={[1, 1, 8]} />
        </Batch>
      )}
      <Batch pieces={flags}>
        <cylinderGeometry args={[0.5, 0, 1, 4]} />
      </Batch>
    </group>
  );
});
