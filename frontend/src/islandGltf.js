import { Box3, Group, LoadingManager, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export async function loadIslandGltf(url, signal, { draco = false } = {}) {
  const response = await fetch(url, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Island model download failed (${response.status})`);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const data = await response.arrayBuffer();
  if (!draco) return loader.parseAsync(data, "");

  const [{ DRACOLoader }, wrapper, wasm, fallback] = await Promise.all([
    import("three/addons/loaders/DRACOLoader.js"),
    import("three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url"),
    import("three/addons/libs/draco/gltf/draco_decoder.wasm?url"),
    import("three/addons/libs/draco/gltf/draco_decoder.js?url"),
  ]);
  signal?.throwIfAborted();
  const decoderFiles = {
    "draco_wasm_wrapper.js": wrapper.default,
    "draco_decoder.wasm": wasm.default,
    "draco_decoder.js": fallback.default,
  };
  const manager = new LoadingManager().setURLModifier((file) => decoderFiles[file] ?? file);
  const decoder = new DRACOLoader(manager).setWorkerLimit(1);
  try {
    return await loader.setDRACOLoader(decoder).parseAsync(data, "");
  } finally {
    decoder.dispose();
  }
}

export function fitIslandModel(scene, { yaw, extent, base }) {
  const mount = new Group();
  mount.add(scene);
  mount.rotation.y = yaw;
  const bounds = new Box3().setFromObject(mount);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const scale = extent / Math.max(size.x, size.y, size.z);
  mount.scale.setScalar(scale);
  mount.position.set(-center.x * scale, base - bounds.min.y * scale, -center.z * scale);
  return mount;
}
