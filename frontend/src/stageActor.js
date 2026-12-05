import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial } from "three";

export function makeActor(color, own) {
  const actor = new Group();
  const outfit = new MeshStandardMaterial({ color, roughness: 0.86 });
  const leather = new MeshStandardMaterial({ color: "#3b2c2e", roughness: 0.94 });
  const brass = new MeshStandardMaterial({ color: own ? "#d3b474" : "#6c6153", roughness: 0.72 });
  const skin = new MeshStandardMaterial({ color: "#b9795a", roughness: 0.93 });
  const piece = (geometry, material, x, y, z) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    actor.add(mesh);
  };
  piece(new CylinderGeometry(0.31, 0.34, 0.068, 16), brass, 0, 0.036, 0);
  piece(new CylinderGeometry(0.24, 0.29, 0.74, 7), outfit, 0, 0.71, 0);
  piece(new BoxGeometry(0.44, 0.14, 0.3), leather, 0, 0.71, 0.018);
  piece(new IcosahedronGeometry(0.19, 1), skin, 0, 1.23, 0.018);
  piece(new CylinderGeometry(0.12, 0.21, 0.2, 7), outfit, 0, 1.32, -0.035);
  for (const side of [-1, 1]) {
    piece(new BoxGeometry(0.12, 0.3, 0.15), leather, side * 0.124, 0.23, 0.015);
    piece(new BoxGeometry(0.14, 0.35, 0.18), outfit, side * 0.24, 0.855, 0.035);
  }
  return actor;
}
