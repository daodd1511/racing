import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { gold, ink, teal, paper, coral } from "../mechanisms";
import { eye, ferry, sweetSpot, type Ride } from "../rides";

export function RideVisuals({ ride, time }: { ride: Ride; time: () => number }) {
  const root = useRef<Group>(null);
  useFrame(() => {
    const group = root.current;
    if (!group) return;
    const t = time();
    if (ride === "Ferryman") group.children.forEach((boat, i) => (boat.position.z = ferry(t, i).z));
    if (ride === "Tornado") {
      const { x, z } = eye(t);
      group.position.set(x, 0.003, z);
      group.rotation.y = t * 8;
    }
    if (ride === "Catapult") group.position.x = sweetSpot(t);
    if (ride === "Black Ice")
      group.children.forEach(
        (disc, i) => (disc.rotation.y = (i ? 1 : -1) * (5 * t - 0.6 * Math.cos(t * 5))),
      );
  });
  if (ride === "Ferryman")
    return (
      <group ref={root}>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.137, 0, 0.65]}>
            <mesh position={[0, -0.014, 0]}>
              <boxGeometry args={[0.254, 0.028, 0.22]} />
              <meshStandardMaterial color={s < 0 ? coral : gold} />
            </mesh>
            {[-1, 0, 1].map((i) => (
              <mesh key={i} position={[0, 0.0006, 0.057 * i]}>
                <boxGeometry args={[0.219, 0.002, 0.014]} />
                <meshStandardMaterial color={ink} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    );
  if (ride === "Tornado")
    return (
      <group ref={root}>
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={i} position={[0, i * 0.012, 0]} rotation={[-Math.PI / 2, 0, i * 0.55]}>
            <torusGeometry args={[0.021 + i * 0.012, 0.004, 6, 36, 4.4]} />
            <meshBasicMaterial
              color={i % 2 ? paper : "#bb88ff"}
              transparent
              opacity={0.86 - i * 0.045}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    );
  if (ride === "Catapult")
    return (
      <group ref={root} position={[0, 0.003, 0.532]}>
        {[0.06, 0.041, 0.021].map((r, i) => (
          <mesh key={r} position={[0, i * 0.0006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[r, 32]} />
            <meshBasicMaterial color={[gold, ink, paper][i]} />
          </mesh>
        ))}
      </group>
    );
  if (ride === "Black Ice")
    return (
      <group ref={root}>
        {[0.61, 1.19].map((z) => (
          <group key={z} position={[0, 0.002, z]}>
            {Array.from({ length: 8 }, (_, i) => (
              <group key={i} rotation={[0, (i * Math.PI) / 4, 0]}>
                <mesh position={[0, 0, 0.184]}>
                  <boxGeometry args={[0.009, 0.001, 0.124]} />
                  <meshBasicMaterial color={paper} />
                </mesh>
                <mesh position={[0, 0, 0.09]} rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.012, 6]} />
                  <meshBasicMaterial color={teal} />
                </mesh>
              </group>
            ))}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.246, 0.256, 48]} />
              <meshBasicMaterial color={paper} />
            </mesh>
          </group>
        ))}
      </group>
    );
  return null;
}
