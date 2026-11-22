import { Box3, Group, Vector3 } from "three";
import houseUrl from "./assets/sea-house.glb?url";
import { loadIslandGltf } from "./islandGltf.js";
import { createSeaHouseBase } from "./seaHouseBase.js";

export async function loadIslandModel(signal) {
  const model = await loadIslandGltf(houseUrl, signal);
  if (!model) return null;
  const mount = new Group();
  mount.add(model.scene);
  mount.rotation.y = Math.PI;

  const bounds = new Box3().setFromObject(mount);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const scale = 5.25 / Math.max(size.x, size.z);
  mount.scale.setScalar(scale);
  mount.position.set(-center.x * scale, 0.13 - bounds.min.y * scale, -center.z * scale);
  const island = new Group();
  island.add(mount, createSeaHouseBase());
  // The front door is baked into a combined mesh. Mark its opening in island coordinates.
  const entrance = new Box3(new Vector3(-0.15, 0.76, 0.62), new Vector3(0.1, 1.04, 0.62));
  return { object: island, entrance };
}
