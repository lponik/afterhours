import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { director } from "../production/director";
import { beamTarget } from "../production/patterns";
import { useStore } from "../state/store";
import type { Vec } from "../venues/terrace";
export const fixturePositions: Vec[] = [
  [-6, 4.8, -11],
  [-2, 5.1, -11],
  [2, 5.1, -11],
  [6, 4.8, -11],
  [-7, 5, 0],
  [7, 5, 0],
  [-7, 5, 7],
  [7, 5, 7],
];
export function LaserRig() {
  const settings = useStore((s) => s.production),
    quality = useStore((s) => s.quality);
  const core = useRef<THREE.InstancedMesh>(null),
    halo = useRef<THREE.InstancedMesh>(null);
  const capacity = 8 * 40;
  const scratch = useMemo(
    () => ({
      object: new THREE.Object3D(),
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      color: new THREE.Color(),
      target: [0, 0, 0] as Vec,
      previous: new Float32Array(capacity * 3),
      pattern: settings.pattern,
      fade: 1,
      motionTime: 0,
    }),
    [],
  );
  useFrame((_, dt) => {
    if (!core.current || !halo.current) return;
    const d = director.state,
      p = director.settings;
    scratch.motionTime += Math.min(dt, 0.1) * d.motion;
    const maxFixtures = quality === "low" ? 4 : quality === "medium" ? 6 : 8;
    const fixtures = p.fixtureGroups === "all" ? maxFixtures : 4;
    const density = p.density * director.sequencer.state.density;
    const beams = Math.max(
      3,
      Math.round(
        Math.min(
          quality === "low" ? 10 : quality === "high" ? 40 : 24,
          p.beamCount,
        ) * density,
      ),
    );
    if (scratch.pattern !== d.pattern) {
      scratch.pattern = d.pattern;
      scratch.fade = 0;
    }
    scratch.fade = Math.min(1, scratch.fade + dt / (0.12 + p.transition * 1.5));
    const active = p.lasers ? fixtures * beams : 0;
    core.current.count = active;
    halo.current.count = active;
    for (let i = 0; i < active; i++) {
      const fixture = Math.floor(i / beams),
        j = i % beams,
        actual = p.fixtureGroups === "overhead" ? 4 + (fixture % 4) : fixture;
      const pos = fixturePositions[actual];
      scratch.from.set(...pos);
      beamTarget(
        scratch.target,
        d.pattern,
        j / Math.max(1, beams - 1),
        scratch.motionTime,
        actual,
        0.7 + d.intensity * 0.6,
      );
      const k = (actual * 40 + j) * 3;
      for (let c = 0; c < 3; c++) {
        const previous = scratch.previous[k + c];
        scratch.previous[k + c] =
          previous +
          (scratch.target[c] - previous) *
            (1 - Math.exp(-dt * (2 + scratch.fade * 6)));
      }
      scratch.to.set(
        THREE.MathUtils.clamp(scratch.previous[k], -8.9, 8.9),
        THREE.MathUtils.clamp(scratch.previous[k + 1], 2.9, 5.9),
        THREE.MathUtils.clamp(scratch.previous[k + 2], -13.9, 13.9),
      );
      scratch.dir.subVectors(scratch.to, scratch.from);
      const len = scratch.dir.length();
      scratch.object.position
        .copy(scratch.from)
        .addScaledVector(scratch.dir, 0.5);
      scratch.object.quaternion.setFromUnitVectors(
        scratch.up,
        scratch.dir.normalize(),
      );
      const pulse = p.reducedFlash ? 1 : 0.85 + d.pulse * 0.15;
      const intensity =
        p.intensity *
        d.intensity *
        director.sequencer.state.fixtures[actual] *
        pulse;
      scratch.color.set(
        d.colors[
          (actual + Math.floor(d.music.beat / 8)) % 3 < 0
            ? 0
            : (actual + Math.floor(d.music.beat / 8)) % 3
        ],
      );
      scratch.color.multiplyScalar(intensity * 1.5);
      scratch.object.scale.set(0.006 * p.thickness, len, 0.006 * p.thickness);
      scratch.object.updateMatrix();
      core.current.setMatrixAt(i, scratch.object.matrix);
      core.current.setColorAt(i, scratch.color);
      scratch.object.scale.set(
        (0.035 + p.haze * 0.075) * p.thickness,
        len,
        (0.035 + p.haze * 0.075) * p.thickness,
      );
      scratch.object.updateMatrix();
      halo.current.setMatrixAt(i, scratch.object.matrix);
      halo.current.setColorAt(i, scratch.color);
    }
    core.current.instanceMatrix.needsUpdate =
      halo.current.instanceMatrix.needsUpdate = true;
    if (core.current.instanceColor)
      core.current.instanceColor.needsUpdate = true;
    if (halo.current.instanceColor)
      halo.current.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh
        ref={core}
        args={[undefined, undefined, capacity]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[1, 1, 1, 4]} />
        <meshBasicMaterial
          transparent
          opacity={0.8}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={halo}
        args={[undefined, undefined, capacity]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[1, 1, 1, 5]} />
        <meshBasicMaterial
          transparent
          opacity={quality === "low" ? 0 : 0.045 + settings.bloom * 0.035}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
      {fixturePositions.map((p, i) => (
        <group key={i} position={p}>
          <mesh>
            <boxGeometry args={[0.48, 0.25, 0.35]} />
            <meshStandardMaterial
              color="#222a2b"
              metalness={0.75}
              roughness={0.5}
            />
          </mesh>
          <mesh position={[0, -0.03, 0.19]}>
            <circleGeometry args={[0.045, 10]} />
            <meshBasicMaterial color="#97ffb0" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}
const vertex = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const fragment = `precision highp float;varying vec2 vUv;uniform float time,energy,pulse,impact,mode,previousMode,blend,complexity,brightness;uniform vec3 primary,secondary;float line(float x,float w){return 1.-smoothstep(w,w+.025,abs(x));}
float design(vec2 p,float m,float t){float r=length(p),a=atan(p.y,p.x),v=0.;if(m<.5){float ring=abs(fract(r*(3.+complexity*6.)-t)-.5);v=line(ring-.25,.02)+line(sin(a*(3.+floor(complexity*7.))+t*1.5)*.12,.012)*.5;}else if(m<1.5){vec2 q=p;for(int i=0;i<4;i++){q=abs(q)/max(dot(q,q),.18)-.8;v+=.04/(.07+abs(length(q)-.65));}v*=.4;}else if(m<2.5){v=line(sin(r*(10.+complexity*20.)-t*3.+impact*3.),.06)*(1.-r*.5);v+=line(sin(a*8.+t)*.12,.018)*.4;}else if(m<3.5){vec2 q=vec2(p.x/max(.18,p.y+.8),1./max(.18,p.y+.8));v=max(line(fract(q.x*(3.+complexity*6.)+t*.2)-.5,.025),line(fract(q.y*(2.+complexity*5.)+t)-.5,.025));}else if(m<4.5){float aa=abs(mod(a+time*.08,1.047)-.5235);v=line(sin(aa*12.+r*15.-t*3.),.06);v*=.6+.4*sin(r*9.-t);}else{v=line(sin(p.y*17.+sin(p.x*5.+t)*2.+t*2.),.08);v+=line(sin(p.x*10.-t),.04)*.3;}return clamp(v,0.,1.6);}
void main(){vec2 p=(vUv-.5)*vec2(1.85,1.);float r=length(p),a=atan(p.y,p.x),t=time*.25;float v=mix(design(p,previousMode,t),design(p,mode,t),smoothstep(0.,1.,blend));float dots=step(.4,sin(vUv.x*480.))*step(.4,sin(vUv.y*220.));float vignette=1.-smoothstep(.2,1.2,r);vec3 color=mix(primary,secondary,.5+.5*sin(a*2.+t));color*=(v+.05)*vignette*(.35+energy*.55+pulse*.12+impact*.3)*brightness;gl_FragColor=vec4(color*1.8*(.8+.2*dots)*(.65+complexity*.5),1.);}`;
export function Screens() {
  const settings = useStore((s) => s.production);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          time: { value: 0 },
          energy: { value: 0 },
          pulse: { value: 0 },
          impact: { value: 0 },
          mode: { value: 0 },
          previousMode: { value: 0 },
          blend: { value: 1 },
          complexity: { value: 0.6 },
          brightness: { value: 0.6 },
          primary: { value: new THREE.Color() },
          secondary: { value: new THREE.Color() },
        },
        toneMapped: false,
      }),
    [],
  );
  const colorA = useMemo(() => new THREE.Color(), []),
    colorB = useMemo(() => new THREE.Color(), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => {
    const d = director.state,
      s = director.settings,
      u = material.uniforms;
    u.time.value += dt * (0.3 + d.motion * (1 + d.anticipation));
    u.energy.value = d.intensity * s.screenSensitivity;
    u.pulse.value = d.pulse * (s.reducedFlash ? 0.12 : 0.5);
    u.impact.value =
      d.impact *
      s.screenDrop *
      (director.sequencer.state.section === "high-energy" ? 1 : 0.1);
    if (u.mode.value !== d.visual) {
      u.previousMode.value = u.mode.value;
      u.mode.value = d.visual;
      u.blend.value = 0;
    }
    u.blend.value = Math.min(
      1,
      u.blend.value + dt / (s.reducedFlash ? 1.2 : 0.35),
    );
    u.complexity.value = s.complexity;
    u.brightness.value = s.screens
      ? s.screenBrightness * Math.min(1, 0.1 + d.intensity * 1.1)
      : 0;
    u.primary.value.lerp(colorA.set(d.colors[0]), Math.min(1, dt * 2));
    u.secondary.value.lerp(colorB.set(d.colors[1]), Math.min(1, dt * 2));
  });
  return (
    <>
      {[
        [0, 3.5, -13.7, 10.8, 3.3],
        [-7.1, 3.1, -12, 1.15, 3.7],
        [7.1, 3.1, -12, 1.15, 3.7],
        [0, 0.95, -10.72, 5.8, 0.8],
      ].map(([x, y, z, w, h], i) => (
        <group key={i} position={[x, y, z]}>
          <mesh position={[0, 0, -0.1]}>
            <boxGeometry args={[w + 0.15, h + 0.15, 0.12]} />
            <meshStandardMaterial color="#090e0f" />
          </mesh>
          <mesh material={material}>
            <planeGeometry args={[w, h]} />
          </mesh>
        </group>
      ))}
      <mesh visible={settings.screens} position={[0, 3.5, -13.6]}>
        <planeGeometry args={[11, 3.4]} />
        <meshBasicMaterial
          color="#3b5349"
          transparent
          opacity={0.02}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
export function MovingLights() {
  const quality = useStore((s) => s.quality),
    settings = useStore((s) => s.production);
  const heads = useRef<THREE.Group[]>([]),
    beams = useRef<THREE.Mesh[]>([]),
    wash = useRef<THREE.PointLight[]>([]),
    blinders = useRef<THREE.Mesh[]>([]);
  const positions = useMemo(
    () =>
      Array.from(
        { length: 12 },
        (_, i) => [-7 + (i % 6) * 2.8, 5.35, i < 6 ? -9 : 4] as Vec,
      ),
    [],
  );
  const scratch = useMemo(
    () => ({
      target: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      color: new THREE.Color(),
    }),
    [],
  );
  useFrame((_, dt) => {
    const d = director.state,
      s = director.settings;
    const intensity = s.lighting * d.intensity;
    positions.forEach((p, i) => {
      const head = heads.current[i],
        beam = beams.current[i];
      if (!head || !beam) return;
      const side = i % 2 ? 1 : -1;
      scratch.target.set(
        Math.sin(director.elapsed * d.motion * 0.4 + i * 0.5) * 6,
        0,
        4 + side * Math.cos(director.elapsed * d.motion * 0.25 + i) * 7,
      );
      scratch.dir.copy(scratch.target);
      scratch.dir.x -= p[0];
      scratch.dir.y -= p[1];
      scratch.dir.z -= p[2];
      head.lookAt(scratch.target);
      const len = scratch.dir.length();
      beam.position.copy(scratch.dir).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(scratch.up, scratch.dir.normalize());
      beam.scale.set(
        0.25 + (1 - d.intensity) * 0.65,
        len,
        0.25 + (1 - d.intensity) * 0.65,
      );
      const mat = beam.material as THREE.MeshBasicMaterial;
      scratch.color.set(d.colors[Math.floor(i / 2) % 3]);
      mat.color.lerp(scratch.color, Math.min(1, dt * 2));
      const chase =
        0.5 +
        0.5 *
          Math.sin(
            (d.music.beat + d.music.beatPhase) * Math.PI * 0.5 - i * 1.2,
          );
      mat.opacity =
        (quality === "low" ? 0.015 : 0.035) *
        intensity *
        (0.6 + chase * 0.5) *
        (i % 2 ? 0.7 : 1);
    });
    wash.current.forEach((light, i) => {
      if (!light) return;
      light.color.lerp(scratch.color.set(d.colors[i % 3]), Math.min(1, dt * 2));
      light.intensity =
        90 * intensity * (0.7 + (s.reducedFlash ? 0 : d.pulse * 0.2)) +
        d.impact *
          (director.sequencer.state.section === "high-energy" ? 6 : 0.4);
    });
    blinders.current.forEach((mesh, i) => {
      if (!mesh) return;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const allowed = s.strobe && !s.reducedFlash && i % 2 === Math.floor(director.danceBeat / 2) % 2;
      mat.color
        .set("#e7eef4")
        .multiplyScalar(
          (0.2 + d.intensity * 0.4) *
            (allowed ? director.sequencer.state.accent : 0),
        );
    });
  });
  return (
    <>
      {positions.map((p, i) => (
        <group position={p} key={i}>
          <mesh>
            <boxGeometry args={[0.5, 0.18, 0.5]} />
            <meshStandardMaterial
              color="#22252a"
              metalness={0.7}
              roughness={0.3}
            />
          </mesh>
          <group
            ref={(r) => {
              if (r) heads.current[i] = r;
            }}
          >
            <mesh>
              <sphereGeometry args={[0.24, 8, 6]} />
              <meshStandardMaterial color="#1c2528" metalness={0.7} />
            </mesh>
            <mesh position={[0, 0, 0.22]}>
              <circleGeometry args={[0.13, 12]} />
              <meshBasicMaterial color="#b9e6d8" toneMapped={false} />
            </mesh>
          </group>
          <mesh
            ref={(r) => {
              if (r) beams.current[i] = r;
            }}
          >
            <cylinderGeometry args={[1, 0.06, 1, 12, 1, true]} />
            <meshBasicMaterial
              color="#a9c5d8"
              transparent
              opacity={0.02}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}
      {[-5, 5].map((x, i) => (
        <pointLight
          ref={(r) => {
            if (r) wash.current[i] = r;
          }}
          key={x}
          position={[x, 3, -8]}
          intensity={10}
          distance={18}
          decay={2}
        />
      ))}
      {[-5, -3, -1, 1, 3, 5].map((x, i) => (
        <mesh
          key={x}
          ref={(r) => {
            if (r) blinders.current[i] = r;
          }}
          position={[x, 2, -13.35]}
        >
          <boxGeometry args={[0.7, 0.14, 0.12]} />
          <meshBasicMaterial color="#15221d" toneMapped={false} />
        </mesh>
      ))}
      <ambientLight
        intensity={0.3 + settings.lighting * 0.18}
        color="#8f9ca7"
      />
    </>
  );
}
const cannonPositions = [-5, -2, 2, 5] as const;
export function DropEffects() {
  const quality = useStore((s) => s.quality);
  const ref = useRef<THREE.InstancedMesh>(null);
  const object = useMemo(() => new THREE.Object3D(), []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { age: { value: 100 } },
        vertexShader: `varying vec2 vUv; varying float vFade; uniform float age;
 void main(){vUv=uv;vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float size=length(instanceMatrix[0].xyz);center.xy+=position.xy*size;gl_Position=projectionMatrix*center;vFade=max(0.,1.-age/5.5);}`,
        fragmentShader: `varying vec2 vUv;varying float vFade;void main(){float r=length(vUv-.5)*2.;float a=exp(-r*r*3.)*smoothstep(1.,.65,r)*vFade*.30;gl_FragColor=vec4(.91,.96,1.,a);}`,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    if (!ref.current) return;
    const age = director.elapsed - director.sequencer.state.cannonTime;
    const count = quality === "low" ? 32 : quality === "medium" ? 64 : 96;
    ref.current.count =
      director.settings.effects && age >= 0 && age < 5.5 ? count : 0;
    material.uniforms.age.value = age;
    for (let i = 0; i < ref.current.count; i++) {
      const seed = (Math.sin(i * 91.7) * 43758.5) % 1,
        delay =
          ((i % 24) / 24) * 0.55 +
          (director.sequencer.state.cannonMode === 2 ? (i % 4) * 0.22 : 0),
        t = Math.max(0, age - delay);
      const emitter = i % 4,
        x = cannonPositions[emitter];
      object.position.set(
        x + Math.sin(i * 2.17 + t * 2.2) * t * 0.27,
        Math.min(5.4, 0.4 + t * 3.6),
        -10 + Math.cos(i * 3.71 + t) * t * 0.25,
      );
      object.scale.setScalar(
        age < delay ||
          (director.sequencer.state.cannonMode === 1 &&
            emitter % 2 !== director.sequencer.state.cannonGroup)
          ? 0
          : (0.36 + t * 1.05) * (1 + Math.abs(seed) * 0.3),
      );
      object.updateMatrix();
      ref.current.setMatrixAt(i, object.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, 96]}
      material={material}
      frustumCulled={false}
    >
      <planeGeometry args={[1, 1]} />
    </instancedMesh>
  );
}
