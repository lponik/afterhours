import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useStore } from "../state/store";
import { venue } from "../venues/terrace";
import { director } from "../production/director";
import { dancePose, type DancePose } from "../production/crowd";
export function Crowd() {
  const density = useStore((s) => s.settings.crowd),
    quality = useStore((s) => s.quality);
  const refs = useRef<THREE.InstancedMesh[]>([]),
    last = useRef(0);
  const count = Math.floor(
    density * (quality === "low" ? 100 : quality === "high" ? 310 : 200),
  );
  const people = useMemo(
    () =>
      Array.from({ length: 310 }, (_, i) => {
        const rand = (n: number) => {
          const v = Math.sin((i + 1) * n) * 43758.5453;
          return v - Math.floor(v);
        };
        let x = (rand(12.9) - 0.5) * 14,
          z = -7 + rand(8.5) * 19;
        for (const p of venue.positions) {
          if (Math.hypot(x - p.point[0], z - p.point[2]) < 0.95) x += 1.15;
        }
        return {
          x,
          z,
          h: 1.42 + rand(5.4) * 0.38,
          w: 0.27 + rand(3.2) * 0.11,
          color: new THREE.Color(
            [
              "#53586d",
              "#4e665f",
              "#343f58",
              "#987f6b",
              "#47605c",
              "#72586c",
              "#a29978",
            ][i % 7],
          ),
          skin: new THREE.Color(i % 3 ? "#aa8b75" : "#715846"),
        };
      }),
    [],
  );
  const object = useMemo(() => new THREE.Object3D(), []);
  const pose = useMemo<DancePose>(
    () => ({ bob: 0, lean: 0, step: 0, arms: 0, nod: 0, state: "idle" }),
    [],
  );
  useEffect(() => {
    refs.current.forEach((mesh, part) => {
      mesh.count = count;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < count; i++)
        mesh.setColorAt(
          i,
          part === 1
            ? people[i].skin
            : part >= 4
              ? new THREE.Color("#20282e")
              : people[i].color,
        );
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [count, people]);
  useFrame(() => {
    const now = director.elapsed;
    if (now - last.current < (quality === "low" ? 1 / 24 : 1 / 40)) return;
    last.current = now;
    for (let i = 0; i < count; i++) {
      const p = people[i];
      dancePose(
        i,
        director.state,
        now,
        director.settings.crowdResponse,
        pose,
        director.danceBeat,
      );
      for (let part = 0; part < 6; part++) {
        object.position.set(p.x + pose.step, 0, p.z);
        object.rotation.set(0, 0, pose.lean);
        const leg = p.h * 0.46,
          torso = p.h * 0.34;
        if (part === 0) {
          object.position.y = leg + torso * 0.5 + pose.bob;
          object.scale.set(p.w, torso, 0.23);
        } else if (part === 1) {
          object.position.y = p.h * 0.9 + pose.bob;
          object.scale.set(0.14, 0.17, 0.14);
          object.rotation.x = pose.nod;
        } else if (part < 4) {
          const side = part === 2 ? -1 : 1,
            armLength = p.h * 0.32,
            angle = pose.arms + (side > 0 ? pose.nod : 0);
          object.position.x +=
            side * (p.w * 0.6 + Math.sin(angle) * armLength * 0.35);
          object.position.y =
            leg + torso * 0.8 - Math.cos(angle) * armLength * 0.4 + pose.bob;
          object.scale.set(0.085, armLength, 0.085);
          object.rotation.z = side * angle + pose.lean;
        } else {
          const side = part === 4 ? -1 : 1;
          object.position.x += side * p.w * 0.28;
          object.position.y = leg * 0.5 + pose.bob;
          object.scale.set(0.1, leg, 0.12);
          object.rotation.x =
            Math.sin(
              director.state.music.beatPhase * Math.PI * 2 +
                (side > 0 ? Math.PI : 0),
            ) *
            0.12 *
            director.state.intensity;
        }
        object.updateMatrix();
        refs.current[part]?.setMatrixAt(i, object.matrix);
      }
    }
    refs.current.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
  });
  return (
    <>
      {Array.from({ length: 6 }, (_, part) => (
        <instancedMesh
          key={part}
          ref={(r) => {
            if (r) refs.current[part] = r;
          }}
          args={[undefined, undefined, 310]}
          frustumCulled={false}
        >
          {part === 1 ? <sphereGeometry args={[1, 7, 6]} /> : <boxGeometry />}
          <meshStandardMaterial roughness={0.85} metalness={0.05} />
        </instancedMesh>
      ))}
    </>
  );
}
