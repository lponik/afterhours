import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Vector2 } from "three";
import { useStore } from "../state/store";
import { director } from "../production/director";
export function Bloom() {
  const { gl, scene, camera, size } = useThree(),
    quality = useStore((s) => s.quality);
  const pipeline = useMemo(() => {
    if (quality === "low") return null;
    const composer = new EffectComposer(gl),
      bloom = new UnrealBloomPass(
        new Vector2(size.width, size.height),
        0.35,
        0.35,
        0.85,
      );
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    const output = new OutputPass();
    composer.addPass(output);
    return { composer, bloom, output };
  }, [gl, scene, camera, quality]);
  useEffect(() => {
    pipeline?.composer.setSize(size.width, size.height);
    return () => {};
  }, [size, pipeline]);
  useEffect(
    () => () => {
      pipeline?.bloom.dispose();
      pipeline?.output.dispose();
      pipeline?.composer.dispose();
    },
    [pipeline],
  );
  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);
  useFrame((_, dt) => {
    gl.info.reset();
    if (pipeline) {
      pipeline.bloom.strength =
        director.settings.bloom * (quality === "high" ? 0.7 : 0.45);
      pipeline.composer.render(dt);
    } else gl.render(scene, camera);
    director.drawCalls = gl.info.render.calls;
    director.triangles = gl.info.render.triangles;
  }, 1);
  return null;
}
