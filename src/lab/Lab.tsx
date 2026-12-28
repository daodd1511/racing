import { solo } from "./solo";
import { RideVisuals } from "../modules/render/RideVisuals";
import { experiments } from "./experiments";
import { Cargo, Mark } from "./Parts";
import { cradleFrames } from "../modules/raceObstacles";
import { Pendulum } from "../modules/render/Pendulum";
import RAPIER from "@dimforge/rapier3d-compat";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import { Quaternion, Vector3, type Group, type Mesh } from "three";
import { SpecVisuals } from "../modules/render/ModuleColliders";
import { StaticSpecVisuals } from "../modules/render/StaticSpecVisuals";
import { KINEMATIC_FIXED_STEP_SECONDS as dt } from "../modules/kinematics";
import { createMarbleStyles } from "../render/marbleStyles";
import { marbleStripeTexture } from "../render/marbleSkin";
import { SCALE } from "../race/scale";
import { COUNT, LENGTH, prototypes, type Prototype } from "./prototypes";
import { createTrial, PITCH } from "./trial";
import "./lab.css";

const styles = createMarbleStyles(COUNT);
const ready = RAPIER.init();

function Rig({
  prototype,
  arrivalSeed,
  single,
  speed,
  report,
  replay,
}: {
  prototype: Prototype;
  arrivalSeed: number | undefined;
  single: boolean;
  speed: number;
  report: (order: number[], gains: number[]) => void;
  replay: () => void;
}) {
  const trial = useRef<ReturnType<typeof createTrial> | null>(null);
  const movingGroups = useRef<(Group | null)[]>([]);
  const bobCount = useMemo(() => cradleFrames([prototype.spec]).length * 3, [prototype]);
  const bodyPoses = useMemo(
    () =>
      Array.from({ length: bobCount + prototype.props.length }, () => ({
        position: new Vector3(),
        rotation: new Quaternion(),
      })),
    [prototype, bobCount],
  );
  const meshes = useRef<(Mesh | null)[]>([]);
  const shadows = useRef<(Mesh | null)[]>([]);
  const poses = useMemo(
    () => styles.map(() => ({ position: new Vector3(), rotation: new Quaternion() })),
    [],
  );
  const marks = useRef<(Group | null)[]>([]);
  const targetPoint = useMemo(() => new Vector3(), []);
  const target = useMemo(() => new Quaternion(), []);
  const elapsed = useRef(0);
  const pending = useRef(0);
  const finished = useRef(0);
  const { moving, fixed } = useMemo(() => {
    const { spec } = prototype;
    const ids = new Set(spec.colliders.filter((c) => c.kinematic).map((c) => c.id));
    return {
      moving: { ...spec, visuals: spec.visuals.filter((v) => ids.has(v.id)) },
      fixed: [{ ...spec, visuals: spec.visuals.filter((v) => !ids.has(v.id)) }],
    };
  }, [prototype]);
  useEffect(() => {
    const run = createTrial(prototype, arrivalSeed, single);
    trial.current = run;
    run.movingBodies.forEach((body, i) => bodyPoses[i].position.copy(body.translation()));
    run.marbles.forEach((body, i) => poses[i].position.copy(body.translation()));
    return () => {
      trial.current = null;
      run.world.free();
    };
  }, [prototype, poses, bodyPoses, arrivalSeed, single]);
  useFrame((_, delta) => {
    const run = trial.current;
    if (!run) return;
    pending.current += Math.min(0.08, delta) * speed;
    const before = run.order.length;
    while (pending.current >= dt) {
      run.marbles.forEach((body, i) => {
        poses[i].position.copy(body.translation());
        poses[i].rotation.copy(body.rotation());
      });
      run.movingBodies.forEach((body, i) => {
        bodyPoses[i].position.copy(body.translation());
        bodyPoses[i].rotation.copy(body.rotation());
      });
      run.advance();
      pending.current -= dt;
      elapsed.current += dt;
    }
    if (before !== run.order.length) report([...run.order], [...run.gains]);
    const alpha = pending.current / dt;
    run.movingBodies.forEach((body, i) => {
      const group = movingGroups.current[i];
      if (!group) return;
      const prop = prototype.props[i - bobCount];
      const scale =
        prop?.kind === "brick" ? Math.min(1, (0.32 - run.ages[i - bobCount]) / 0.12) : 1;
      group.visible = body.isEnabled() && body.translation().z < LENGTH + 0.05 && scale > 0;
      group.scale.setScalar(Math.max(0, scale));
      group.position.copy(bodyPoses[i].position).lerp(body.translation(), alpha);
      if (prop?.kind === "bead" && !body.isEnabled()) {
        const recoil = Math.min(1, (run.ages[0] - dt + pending.current) / 0.15);
        group.visible = recoil < 1;
        group.position.lerp(
          targetPoint.set(prop.position[0] < 0 ? -0.26 : 0.26, 0.028, prop.position[2]),
          1 - (1 - recoil) ** 2,
        );
        group.scale.setScalar(1 - recoil);
      }
      group.quaternion.copy(bodyPoses[i].rotation).slerp(target.copy(body.rotation()), alpha);
    });
    run.marbles.forEach((body, i) => {
      const mesh = meshes.current[i],
        shadow = shadows.current[i];
      if (!mesh || !shadow) return;
      mesh.position.copy(poses[i].position).lerp(body.translation(), alpha);
      mesh.quaternion.copy(poses[i].rotation).slerp(target.copy(body.rotation()), alpha);
      const { x, y, z } = mesh.position;
      mesh.visible = body.isEnabled() && z < LENGTH + 0.04 && y > -0.064;
      shadow.visible = body.isEnabled() && z < LENGTH && y > 0 && Math.abs(x) < 0.25;
      shadow.position.set(
        x,
        prototype.ride === "Trapdoor" ? Math.min(0.0025, y - 0.014) : 0.0025,
        z,
      );
      shadow.rotation.set(-Math.PI / 2, 0, 0);
    });
    const time = Math.max(0, elapsed.current - dt + pending.current);
    prototype.zones.forEach(({ kind, power, x, z }, i) => {
      const mark = marks.current[i];
      if (!mark) return;
      mark.visible = !run.spent[i];
      const offset = (((((time * 4) % 1) - 0.5) * 0.53) / 6) * Math.sign(power);
      mark.position.set(
        x + (kind === "wind" ? offset : 0),
        0.0013,
        z + (kind === "belt" ? offset : 0),
      );
      if (kind === "magnet")
        mark.scale.setScalar(0.55 + 0.4 * Math.sin(time * 8 * Math.sign(power)));
    });
    if (run.order.length === run.marbles.length || elapsed.current > 7) {
      if (speed) finished.current += delta;
      if (finished.current > 1.2) replay();
    }
  }, -1);
  return (
    <group rotation={[PITCH, 0, 0]}>
      <group position={[0, 0, -LENGTH / 2]}>
        <StaticSpecVisuals specs={fixed} />
        {prototype.ride && (
          <RideVisuals
            ride={prototype.ride}
            time={() => Math.max(0, elapsed.current - dt + pending.current)}
          />
        )}
        <SpecVisuals
          spec={moving}
          readTransforms={() => prototype.step(Math.max(0, elapsed.current - dt + pending.current))}
        />
        {Array.from({ length: bobCount }, (_, i) => (
          <group
            key={`bob-${i}`}
            ref={(group) => {
              movingGroups.current[i] = group;
            }}
          >
            <Pendulum index={i} />
          </group>
        ))}
        {prototype.props.map((prop, index) => (
          <group
            key={index}
            ref={(group) => {
              movingGroups.current[bobCount + index] = group;
            }}
          >
            <Cargo prop={prop} />
          </group>
        ))}
        {prototype.zones.map((zone, i) => (
          <group
            key={i}
            ref={(group) => {
              marks.current[i] = group;
            }}
          >
            <Mark zone={zone} />
          </group>
        ))}
        {styles.slice(0, single ? 1 : COUNT).map((style, i) => (
          <group key={i}>
            <mesh
              ref={(mesh) => {
                meshes.current[i] = mesh;
              }}
            >
              <sphereGeometry args={[SCALE.marbleRadius, 24, 16]} />
              <meshStandardMaterial map={marbleStripeTexture(style)} roughness={0.22} />
            </mesh>
            <mesh
              ref={(mesh) => {
                shadows.current[i] = mesh;
              }}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <circleGeometry args={[0.016, 16]} />
              <meshBasicMaterial color="#11253a" transparent opacity={0.32} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function View() {
  const size = useThree((state) => state.size);
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.zoom = Math.min(size.width / 2.03, (size.height - 112) / 0.74);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return (
    <OrbitControls makeDefault enablePan={false} target={[0, 0.078, 0]} maxPolarAngle={1.46} />
  );
}

const midRace = solo.length + experiments.findIndex((p) => p.midRace);
const raceStart = solo.length + experiments.length;
function section(index: number) {
  if (index < solo.length) return "New trials";
  if (index >= raceStart) return "Race obstacles";
  return experiments[index - solo.length].midRace ? "Mid-race" : "Opening";
}
function defaultMode(index: number) {
  if (index < solo.length) return "Solo";
  return section(index) === "Mid-race" ? "Staggered" : "Packed start";
}
export function Lab() {
  const [index, setIndex] = useState(() => {
    const requested = prototypes.findIndex(
      (p) => encodeURIComponent(p.name) === location.hash.slice(1),
    );
    return requested < 0 ? 0 : requested;
  });
  const [seed, setSeed] = useState(1);
  const [mode, setMode] = useState(() => defaultMode(index));
  const selected = prototypes[index];
  const prototype = useMemo(() => selected.build(), [selected]);
  const [run, setRun] = useState(0);
  const [order, setOrder] = useState<number[]>([]);
  const [gains, setGains] = useState<number[]>([]);
  const best = Math.max(0, ...order.map((id) => gains[id]));
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);
  const [status, setStatus] = useState("Loading physics…");
  useEffect(() => {
    ready.then(
      () => setStatus(""),
      () => setStatus("Could not start physics. Reload the page to retry."),
    );
  }, []);
  function replay() {
    setOrder([]);
    setGains([]);
    setRun((n) => n + 1);
    setPaused(false);
  }
  function selectPrototype(i: number) {
    if (section(i) !== section(index)) setMode(defaultMode(i));
    setIndex(i);
    history.replaceState(null, "", "#" + encodeURIComponent(prototypes[i].name));
    replay();
  }
  return (
    <main className="lab">
      <header>
        <a href="./">← Marble Mayhem</a>
        <div className="lab-options">
          {[0, midRace, solo.length, raceStart].map((i) => (
            <button
              key={i}
              className="lab-switch"
              aria-pressed={section(i) === section(index)}
              onClick={() => selectPrototype(i)}
            >
              {section(i)}
            </button>
          ))}
        </div>
      </header>
      <div className="lab-heading">
        <h1>Obstacle lab</h1>
        <div className="lab-options">
          {(["Solo", "Staggered", "Packed start"] as const).map((option) => (
            <button
              key={option}
              className="lab-switch"
              aria-pressed={mode === option}
              onClick={() => {
                setMode(option);
                replay();
              }}
            >
              {option}
            </button>
          ))}
          {mode !== "Packed start" && (
            <button
              className="lab-switch"
              onClick={() => {
                setSeed((n) => n + 1);
                replay();
              }}
            >
              Shuffle · {seed}
            </button>
          )}
        </div>
      </div>
      <nav
        aria-label="Obstacle prototypes"
        className={section(index) === "Mid-race" ? "shortlist" : ""}
      >
        {prototypes.map(
          (p, i) =>
            section(i) === section(index) && (
              <button key={p.name} aria-pressed={index === i} onClick={() => selectPrototype(i)}>
                <small>
                  0{i + 1 - (i >= raceStart ? raceStart : i >= solo.length ? solo.length : 0)}
                </small>
                {p.name}
              </button>
            ),
        )}
      </nav>
      <section className="rig" aria-label={selected.name}>
        <div className="rig-caption">
          <b>{selected.title}</b>
          <p>{selected.description}</p>
        </div>
        {status ? (
          <p role="status">{status}</p>
        ) : (
          <Canvas
            orthographic
            camera={{ position: [-2, 2.75, -0.15], zoom: 400, near: 0.05, far: 20 }}
            dpr={[1, 1.5]}
          >
            <hemisphereLight args={["#fff4db", "#aecdfb", 1.8]} />
            <directionalLight position={[-2, 4, -3]} intensity={2.4} />
            <View />
            <Rig
              key={run}
              prototype={prototype}
              arrivalSeed={mode !== "Packed start" ? seed : undefined}
              single={mode === "Solo"}
              speed={paused ? 0 : slow ? 0.25 : 0.65}
              report={(ids, places) => {
                setOrder(ids);
                setGains(places);
              }}
              replay={replay}
            />
          </Canvas>
        )}
        <span className="lab-hint">Drag to orbit · Scroll to zoom</span>
      </section>
      <footer>
        <div className="lab-controls">
          <button onClick={() => setPaused(!paused)}>{paused ? "Resume" : "Pause"}</button>
          <button onClick={replay}>Replay</button>
          <button aria-pressed={slow} onClick={() => setSlow(!slow)}>
            Slow motion
          </button>
        </div>
        <div className="lab-order">
          {best > 0 && (
            <strong className="lab-gain">
              M{gains.indexOf(best) + 1} +{best} {best === 1 ? "place" : "places"}
            </strong>
          )}
          Exited {order.length}/{mode === "Solo" ? 1 : COUNT}
          {order.slice(0, 3).map((id, i) => (
            <span key={id} style={{ borderColor: styles[id].color }}>
              #{i + 1} M{id + 1}
            </span>
          ))}
        </div>
      </footer>
    </main>
  );
}
