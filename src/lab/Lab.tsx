import { roadmap } from "./roadmap";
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
  speed,
  report,
  replay,
}: {
  prototype: Prototype;
  speed: number;
  report: (order: number[]) => void;
  replay: () => void;
}) {
  const trial = useRef<ReturnType<typeof createTrial> | null>(null);
  const swings = useRef<(Group | null)[]>([]);
  const bobPoses = useMemo(
    () =>
      cradleFrames([prototype.spec]).flatMap(({ bobs }) =>
        bobs.map(() => ({ position: new Vector3(), rotation: new Quaternion() })),
      ),
    [prototype],
  );
  const meshes = useRef<(Mesh | null)[]>([]);
  const shadows = useRef<(Mesh | null)[]>([]);
  const poses = useMemo(
    () => styles.map(() => ({ position: new Vector3(), rotation: new Quaternion() })),
    [],
  );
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
    const run = createTrial(prototype);
    trial.current = run;
    run.bobs.forEach((bob, i) => bobPoses[i].position.copy(bob.translation()));
    run.marbles.forEach((body, i) => poses[i].position.copy(body.translation()));
    return () => {
      trial.current = null;
      run.world.free();
    };
  }, [prototype, poses, bobPoses]);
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
      run.bobs.forEach((bob, i) => {
        bobPoses[i].position.copy(bob.translation());
        bobPoses[i].rotation.copy(bob.rotation());
      });
      run.advance();
      pending.current -= dt;
      elapsed.current += dt;
    }
    if (before !== run.order.length) report([...run.order]);
    const alpha = pending.current / dt;
    run.bobs.forEach((bob, i) => {
      const swing = swings.current[i];
      if (!swing) return;
      swing.position.copy(bobPoses[i].position).lerp(bob.translation(), alpha);
      swing.quaternion.copy(bobPoses[i].rotation).slerp(target.copy(bob.rotation()), alpha);
    });
    run.marbles.forEach((body, i) => {
      const mesh = meshes.current[i],
        shadow = shadows.current[i];
      if (!mesh || !shadow) return;
      mesh.position.copy(poses[i].position).lerp(body.translation(), alpha);
      mesh.quaternion.copy(poses[i].rotation).slerp(target.copy(body.rotation()), alpha);
      const { x, y, z } = mesh.position;
      mesh.visible = z < LENGTH + 0.04 && y > -0.04;
      shadow.visible = z < LENGTH && y > 0 && Math.abs(x) < 0.25;
      shadow.position.set(x, 0.001, z);
    });
    if (run.order.length === COUNT || elapsed.current > 7) {
      if (speed) finished.current += delta;
      if (finished.current > 1.2) replay();
    }
  }, -1);
  return (
    <group rotation={[PITCH, 0, 0]}>
      <group position={[0, 0, -LENGTH / 2]}>
        <StaticSpecVisuals specs={fixed} />
        <SpecVisuals
          spec={moving}
          readTransforms={() => prototype.step(Math.max(0, elapsed.current - dt + pending.current))}
        />
        {bobPoses.map((_, i) => (
          <group
            key={i}
            ref={(group) => {
              swings.current[i] = group;
            }}
          >
            <Pendulum index={i} />
          </group>
        ))}
        {styles.map((style, i) => (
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
    camera.zoom = Math.min(size.width / 2.12, (size.height - 100) / 1.04);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return <OrbitControls makeDefault enablePan={false} maxPolarAngle={1.46} />;
}

export function Lab() {
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      prototypes.findIndex((p) => encodeURIComponent(p.name) === location.hash.slice(1)),
    ),
  );
  const previous = index >= roadmap.length;
  const start = previous ? roadmap.length : 0;
  const group = previous ? prototypes.slice(start) : prototypes.slice(0, roadmap.length);
  const selected = prototypes[index];
  const prototype = useMemo(() => selected.build(), [selected]);
  const [run, setRun] = useState(0);
  const [order, setOrder] = useState<number[]>([]);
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
    setRun((n) => n + 1);
    setPaused(false);
  }
  function selectPrototype(i: number) {
    setIndex(i);
    history.replaceState(null, "", "#" + encodeURIComponent(prototypes[i].name));
    replay();
  }
  return (
    <main className="lab">
      <header>
        <a href="./">← Marble Mayhem</a>
        <button
          className="lab-switch"
          onClick={() => selectPrototype(previous ? 0 : roadmap.length)}
        >
          {previous ? "View new prototypes" : "View earlier prototypes"}
        </button>
      </header>
      <div className="lab-heading">
        <h1>Obstacle lab</h1>
        <span>12 marbles · Same start every run</span>
      </div>
      <nav aria-label="Obstacle prototypes">
        {group.map((p, i) => (
          <button
            key={p.name}
            aria-pressed={index === start + i}
            onClick={() => selectPrototype(start + i)}
          >
            <small>0{i + 1}</small>
            {p.name}
          </button>
        ))}
      </nav>
      <section className="rig" aria-label={selected.name}>
        <div className="rig-caption">
          <b>{selected.title}</b>
          <p>{selected.description}</p>
        </div>
        {status ? (
          <p role="status">{status}</p>
        ) : (
          <Canvas orthographic camera={{ position: [-2, 2.75, -0.15], zoom: 400 }} dpr={[1, 1.5]}>
            <hemisphereLight args={["#fff4db", "#aecdfb", 1.8]} />
            <directionalLight position={[-2, 4, -3]} intensity={2.4} />
            <View />
            <Rig
              key={run}
              prototype={prototype}
              speed={paused ? 0 : slow ? 0.25 : 0.65}
              report={setOrder}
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
          Exited {order.length}/{COUNT}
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
