import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useMemo, useRef } from "react";
import * as THREE from "three";
import { venue, type Vec } from "../venues/terrace";
import { useStore } from "../state/store";
import { engine } from "../audio/engine";
import { director } from "../production/director";
import { Crowd } from "./Crowd";
import { LaserRig, Screens, MovingLights, DropEffects } from "./Production";
import { Bloom } from "./effects";
function Box({
  at,
  size,
  color = "#242d2b",
  ...rest
}: {
  at: Vec;
  size: Vec;
  color?: string;
  rotation?: Vec;
}) {
  return (
    <mesh position={at} {...rest}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} metalness={0.25} />
    </mesh>
  );
}
function Conductor() {
  const settings = useStore((s) => s.production);
  const { scene } = useThree();
  const sample = useRef(0),
    frames = useRef(0);
  useFrame((_, dt) => {
    director.settings = settings;
    if (engine.media && director.source === "file")
      director.sample(engine.media.currentTime, !engine.media.paused);
    director.update(Math.min(dt, 0.1));
    if (!engine.context || engine.context.state !== "running")
      director.music = { ...director.music, rms: 0, energy: 0 };
    director.frameSamples[director.frameCursor++ % 240] = dt * 1000;
    sample.current += dt;
    frames.current++;
    if (sample.current > 2) {
      director.frameMs = (sample.current * 1000) / frames.current;
      const sorted = director.frameSamples
        .slice(0, Math.min(240, director.frameCursor))
        .sort();
      director.p95FrameMs = sorted[Math.floor((sorted.length - 1) * 0.95)] || 0;
      sample.current = 0;
      frames.current = 0;
    }
    if (scene.fog instanceof THREE.FogExp2)
      scene.fog.density = Math.min(
        0.027,
        0.016 +
          settings.haze * 0.018 +
          Math.sin(director.elapsed * 0.09) * 0.0012,
      );
  }, -2);
  return null;
}
function Camera() {
  const { camera } = useThree();
  const id = useStore((s) => s.position),
    yaw = useStore((s) => s.settings.yaw);
  const desired = useMemo(
    () => new THREE.Vector3(...venue.positions.find((p) => p.id === id)!.point),
    [id],
  );
  const look = useMemo(() => new THREE.Vector3(), []),
    forward = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    camera.position.lerp(desired, 1 - Math.exp(-dt * 2.7));
    forward.set(
      Math.sin((yaw * Math.PI) / 180),
      0,
      -Math.cos((yaw * Math.PI) / 180),
    );
    look.copy(camera.position).addScaledVector(forward, 12);
    look.y = camera.position.y + 0.8;
    camera.lookAt(look);
  }, -1);
  return null;
}
function Architecture() {
  return (
    <>
      <Box
        at={[0, -0.2, 0]}
        size={[venue.width, 0.4, venue.depth]}
        color="#252c29"
      />

      <Box at={[-9, 2, 0]} size={[0.35, 4, 28]} />
      <Box at={[9, 2, 0]} size={[0.35, 4, 28]} />
      <Box at={[0, 2, -14]} size={[18, 4, 0.3]} />
      <Box at={[0, 0.45, -12]} size={[10, 0.9, 3]} color="#151b18" />
      <Box at={[0, 1.2, -11.3]} size={[6, 1.1, 1]} color="#3b433c" />
      {[-2, 0, 2].map((x) => (
        <Box
          key={x}
          at={[x, 1.8, -11.3]}
          size={[1.2, 0.12, 0.6]}
          color="#0c100e"
        />
      ))}
      {[-8, 8].flatMap((x) =>
        [-10, -3, 4, 11].map((z) => (
          <group key={`${x}${z}`}>
            <Box at={[x, 3, z]} size={[0.22, 6, 0.22]} />
            <Box at={[0, 5.8, z]} size={[16, 0.16, 0.18]} />
            <Box at={[0, 5.5, z]} size={[16, 0.08, 0.08]} />
          </group>
        )),
      )}
      {[-8.5, 8.5].map((x) => (
        <group key={x}>
          {[-6, 1, 8].map((z) => (
            <group key={z}>
              <mesh position={[x, 0.8, z]}>
                <cylinderGeometry args={[0.55, 0.4, 1.6, 7]} />
                <meshStandardMaterial color="#29342d" />
              </mesh>
              <mesh position={[x, 1.9, z]}>
                <icosahedronGeometry args={[0.85, 0]} />
                <meshStandardMaterial color="#274938" />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}
function Speakers() {
  return (
    <>
      {venue.speakers
        .filter((s) => s.enabled)
        .map((s) => (
          <group key={s.id} position={s.position}>
            <Box
              at={[0, 0, 0]}
              size={s.type === "sub" ? [1.6, 1.1, 1.1] : [1.15, 2, 1]}
              color="#101713"
            />
            {(s.type === "sub" ? [0] : [-0.55, 0.1, 0.65]).map((y) => (
              <mesh
                key={y}
                position={[0, y, 0.51]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry
                  args={[
                    s.type === "sub" ? 0.43 : 0.34,
                    s.type === "sub" ? 0.43 : 0.34,
                    0.05,
                    16,
                  ]}
                />
                <meshStandardMaterial color="#222e26" metalness={0.6} />
              </mesh>
            ))}
            <Box
              at={[0, s.type === "sub" ? -0.4 : -0.85, 0.53]}
              size={[0.4, 0.025, 0.02]}
              color="#b5e8a5"
            />
          </group>
        ))}
    </>
  );
}

function Details() {
  return (
    <>
      {[-8.7, 8.7].map((x) => (
        <group key={x}>
          {[-8, -2, 4, 10].map((z) => (
            <mesh key={z} position={[x, 0.32, z]}>
              <boxGeometry args={[0.035, 0.025, 3.5]} />
              <meshBasicMaterial color="#705f37" toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      {[-3, 3].map((x) => (
        <group key={x}>
          <mesh position={[x, 1.8, -11.25]} rotation={[-0.13, 0, 0]}>
            <boxGeometry args={[0.8, 0.06, 0.45]} />
            <meshStandardMaterial color="#0a1012" />
          </mesh>
          <mesh position={[x, 1.85, -11.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.13, 0.13, 0.025, 16]} />
            <meshStandardMaterial color="#526367" metalness={0.8} />
          </mesh>
        </group>
      ))}
      <group position={[0, 0.95, -12]}>
        <mesh position={[0, 0.64, 0]}>
          <boxGeometry args={[0.5, 0.8, 0.3]} />
          <meshStandardMaterial color="#161c23" />
        </mesh>
        <mesh position={[0, 1.2, 0]}>
          <sphereGeometry args={[0.18, 8, 6]} />
          <meshStandardMaterial color="#b0927c" />
        </mesh>
      </group>
    </>
  );
}
export const Venue = memo(function Venue() {
  const quality = useStore((s) => s.quality);
  return (
    <Canvas
      dpr={quality === "low" ? 1 : quality === "high" ? 1.6 : 1.2}
      camera={{ position: [0, 1.65, 1], fov: 76, near: 0.1, far: 65 }}
      gl={{
        antialias: quality !== "low",
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.1,
      }}
    >
      <color attach="background" args={["#070b10"]} />
      <fogExp2 attach="fog" args={["#10151e", 0.025]} />
      <hemisphereLight args={["#74899a", "#161216", 0.8]} />
      <Conductor />
      <Camera />
      <pointLight
        position={[0, 4, 6]}
        intensity={65}
        color="#667d94"
        distance={22}
        decay={2}
      />
      <Architecture />
      <Details />
      <Speakers />
      <Screens />
      <Crowd />
      <LaserRig />
      <MovingLights />
      <DropEffects />
      <Bloom />
    </Canvas>
  );
});
