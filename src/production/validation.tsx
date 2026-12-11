/// <reference types="vite/client" />
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { LaserRig, DropEffects } from "../scene/Production";
import { director } from "./director";
import { silence } from "./music";
let impact = -100,
  id = 0;
function Driver({ rear }: { rear: boolean }) {
  const camera = useThree((s) => s.camera);
  useFrame((_, dt) => {
    camera.position.set(
      ...((rear ? [7, 3, 10] : [0, 3, -3]) as [number, number, number]),
    );
    camera.lookAt(0, 2.5, -10);
    director.music = {
      ...silence(director.elapsed),
      rms: 0.1,
      energy: 0.8,
      confidence: 0.95,
      beatConfidence: 0.9,
      bpm: 124,
      beat: Math.floor((director.elapsed * 124) / 60),
      section: director.elapsed - impact < 3 ? "drop" : "groove",
      dropId: id,
      dropTime: impact,
    };
    director.update(Math.min(0.1, dt));
  });
  return null;
}
function Validation() {
  const [rear, setRear] = useState(false);
  return (
    <>
      <button
        onClick={() => {
          impact = director.elapsed;
          id++;
        }}
      >
        Trigger test drop
      </button>
      <button onClick={() => setRear((x) => !x)}>Change test camera</button>
      <p>
        Development-only synthetic scene. No audio output. Drop event has a
        12-second cannon cooldown.
      </p>
      <Canvas
        camera={{ position: rear ? [7, 3, 10] : [0, 3, -3], fov: 65 }}
        style={{ height: "85vh" }}
      >
        <Driver rear={rear} />
        <ambientLight intensity={0.4} />
        <LaserRig />
        <DropEffects />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -6]}>
          <planeGeometry args={[18, 28]} />
          <meshStandardMaterial color="#20282b" />
        </mesh>
      </Canvas>
    </>
  );
}
if (import.meta.env.DEV)
  createRoot(document.getElementById("root")!).render(<Validation />);
