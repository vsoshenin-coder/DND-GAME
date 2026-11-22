import { AnimationMixer } from "three";
import { fitIslandModel, loadIslandGltf } from "./islandGltf.js";

export async function loadIslandModel(signal) {
  const model = await loadIslandGltf("/api/local-preview/stronghold.glb", signal);
  if (!model) return null;
  const { scene, animations } = model;
  const mixer = animations.length ? new AnimationMixer(scene) : null;
  if (mixer) {
    mixer.clipAction(animations[0]).play();
    mixer.update(0);
  }
  scene.traverse((object) => {
    if (object.isSkinnedMesh) object.frustumCulled = false;
  });
  return { object: fitIslandModel(scene, { yaw: 0.35 - Math.PI / 2, extent: 6.4, base: -1.95 }), mixer };
}
