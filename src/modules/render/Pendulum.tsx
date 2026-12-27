import { bobRadius, stringLength } from "../raceObstacles";
import { gold, coral, ink, teal } from "../mechanisms";

export function Pendulum({ index }: { index: number }) {
  return (
    <>
      {" "}
      <mesh position={[0, stringLength / 2, 0]}>
        <cylinderGeometry args={[0.002, 0.002, stringLength, 8]} />
        <meshStandardMaterial color={ink} />
      </mesh>
      <mesh>
        <sphereGeometry args={[bobRadius, 24, 16]} />
        <meshStandardMaterial
          color={[coral, gold, teal][index % 3]}
          roughness={0.24}
          metalness={0.25}
        />
      </mesh>
    </>
  );
}
