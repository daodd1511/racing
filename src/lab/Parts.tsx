import { gold, ink, paper, teal } from "../modules/mechanisms";
import type { Prop, Zone } from "./experiments";

export function Cargo({
  prop: {
    kind,
    color,
    size: [w, h, l],
  },
}: {
  prop: Prop;
}) {
  if (kind === "bead")
    return (
      <mesh>
        <sphereGeometry args={[w / 2, 16, 12]} />
        <meshStandardMaterial color={color} />
      </mesh>
    );
  if (kind === "brick")
    return (
      <>
        <mesh>
          <boxGeometry args={[w, h, l]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0, h / 2, 0]}>
          <boxGeometry args={[w * 0.72, 0.001, l * 0.48]} />
          <meshStandardMaterial color={paper} />
        </mesh>
      </>
    );
  return (
    <>
      <mesh>
        <cylinderGeometry args={[h / 2, h / 2, w, 32]} />
        <meshStandardMaterial color={color} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, s * w * 0.39, 0]}>
          <cylinderGeometry args={[h * 0.51, h * 0.51, 0.02, 32]} />
          <meshStandardMaterial color={ink} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI) / 3, 0]}>
          <mesh position={[0, 0, h / 2]}>
            <boxGeometry args={[0.012, w * 0.63, 0.002]} />
            <meshStandardMaterial color={gold} />
          </mesh>
        </group>
      ))}
    </>
  );
}
export function Mark({ zone: { kind, power, width, length } }: { zone: Zone }) {
  if (kind === "honey")
    return (
      <mesh>
        <cylinderGeometry args={[0.048, 0.048, 0.002, 6]} />
        <meshStandardMaterial color={gold} />
      </mesh>
    );
  if (kind === "vent")
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.021, 0.038, 24]} />
        <meshBasicMaterial color={teal} />
      </mesh>
    );
  if (kind === "magnet")
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.215, 0.22, 48]} />
        <meshBasicMaterial color={paper} transparent opacity={0.5} />
      </mesh>
    );
  const wind = kind === "wind";
  return (
    <group rotation={[0, (wind ? Math.PI / 2 : 0) + (power < 0 ? Math.PI : 0), 0]}>
      {Array.from({ length: 5 }, (_, i) => (
        <group key={i} position={[0, 0, ((i - 2) * (wind ? width : length)) / 6]}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.028, 0, 0]} rotation={[0, side * 0.54, 0]}>
              <boxGeometry args={[0.071, 0.001, 0.014]} />
              <meshBasicMaterial color={paper} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
