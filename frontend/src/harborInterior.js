import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import layout from "./harborLayout.json";

export const harborWaterHeight = -0.61;

export function buildHarbor() {
  const room = new Group();
  const shell = new Group();
  const rim = new Group();
  const batches = new Map();
  const matte = (color) => new MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  const stones = ["#adb0a0", "#bcb29a", "#c6b69b", "#a49c8a"].map(matte);
  const foundations = matte("#596d6c");
  const cobble = matte("#888e83");
  const planks = ["#a17a56", "#b88d60", "#957052", "#c3976a"].map(matte);
  const timber = matte("#5f4e44");
  const rope = matte("#be9f77");
  const plaster = matte("#ded0ab");
  const ochre = matte("#c99e67");
  const roofs = [matte("#a4584d"), matte("#53746d")];
  const iron = matte("#35494c");
  const light = new MeshBasicMaterial({ color: "#ffca7c", toneMapped: false });
  const foam = new MeshBasicMaterial({ color: "#88b6b0", transparent: true, opacity: 0.58, depthWrite: false });
  const shade = new MeshBasicMaterial({ color: "#344548", transparent: true, opacity: 0.23, depthWrite: false });
  let seed = 4657;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function add(material, geometry, x, y, z, yaw = 0, roll = 0) {
    geometry.rotateZ(roll).rotateY(yaw).translate(x, y, z);
    const expanded = geometry.index ? geometry.toNonIndexed() : geometry;
    if (expanded !== geometry) geometry.dispose();
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(expanded);
  }

  function box(material, x, y, z, width, height, depth, yaw = 0, roll = 0) {
    add(material, new BoxGeometry(width, height, depth), x, y, z, yaw, roll);
  }

  function column(material, x, y, z, radius, height, sides = 8) {
    add(material, new CylinderGeometry(radius, radius, height, sides), x, y, z, 0.23);
  }

  function paving(x, z, width, depth) {
    box(foundations, x, -0.55, z, width, 1, depth);
    box(cobble, x, -0.13, z, width, 0.23, depth);
    const rows = Math.ceil(depth / 0.8);
    const columns = Math.ceil(width / 1.3);
    for (let row = 0; row < rows; row++) {
      const step = width / columns;
      let left = x - width / 2;
      for (let col = 0; col <= columns; col++) {
        const right = Math.min(x + width / 2, x - width / 2 + (col + (row % 2 ? 0.5 : 1)) * step);
        if (right - left < 0.06) break;
        box(stones[Math.floor(random() * stones.length)], (left + right) / 2, -0.035,
          z - depth / 2 + (row + 0.5) * depth / rows, right - left - 0.037, 0.07, depth / rows - 0.037);
        left = right;
      }
    }
  }

  const docks = layout.surfaces.filter(({ kind }) => kind === "dock").map(({ rect: [left, right, back, front], vertical }) =>
    vertical ? { x: (left + right) / 2, z: back, length: front - back, width: right - left, vertical }
      : { x: left, z: (back + front) / 2, length: right - left, width: front - back });

  function dockContains({ x, z, length, width, vertical }, px, pz) {
    const along = vertical ? pz - z : px - x;
    const across = vertical ? px - x : pz - z;
    return along >= -0.24 && along <= length + 0.24 && Math.abs(across) <= width / 2 + 0.24;
  }

  function pier(section) {
    const { x, z, length, width, vertical } = section;
    const yaw = vertical ? -Math.PI / 2 : 0;
    const at = (offset, side = 0) => vertical ? [x + side, z + offset] : [x + offset, z + side];
    const count = Math.ceil(length / 0.44);
    const step = length / count;
    for (let index = 0; index < count; index++) {
      const [px, pz] = at((index + 0.5) * step);
      box(planks[Math.floor(random() * planks.length)], px, -0.065, pz, step - 0.024, 0.13, width, yaw);
    }
    for (const side of [-1, 1]) {
      const [beamX, beamZ] = at(length / 2, side * (width / 2 - 0.16));
      box(timber, beamX, -0.23, beamZ, length, 0.27, 0.22, yaw);
      const posts = Math.ceil(length / 2);
      for (let index = 0; index < posts; index++) {
        const [px, pz] = at((index + 0.5) * length / posts, side * width / 2);
        if (docks.some((other) => other !== section && dockContains(other, px, pz))) continue;
        column(timber, px, -0.26, pz, 0.15, 1.52, 7);
        column(rope, px, 0.33, pz, 0.156, 0.11, 7);
      }
    }
  }

  function building(x, z, width, depth, height, roof) {
    box(foundations, x, 0.19, z, width + 0.1, 0.38, depth + 0.1);
    box(shade, x + 0.31, 0.003, z - 0.18, width + 0.68, 0.005, depth + 0.37);
    box(plaster, x, height / 2 + 0.18, z, width, height, depth);
    const rise = 0.75;
    const slope = Math.atan2(rise, width / 2 + 0.23);
    for (const direction of [-1, 1]) {
      box(roof, x + direction * (width / 4 + 0.115), height + 0.18 + rise / 2, z,
        Math.hypot(width / 2 + 0.23, rise), 0.14, depth + 0.46, 0, -direction * slope);
      box(timber, x + direction * (width / 2 + 0.03), height + 0.18, z, 0.13, 0.16, depth + 0.38);
    }
    const gable = new CylinderGeometry(rise, rise, depth, 3, 1, false, 0);
    gable.rotateX(-Math.PI / 2).scale(width / (Math.sqrt(3) * rise), 2 / 3, 1);
    add(plaster, gable, x, height + 0.18 + rise / 3, z);
    const front = x + width / 2;
    for (const side of [-1, 1]) box(timber, front + 0.025, 0.98, z + side * (depth / 2 - 0.13), 0.12, 1.96, 0.15);
    box(timber, front + 0.035, 0.88, z, 0.12, 1.76, 0.95);
    box(planks[0], front + 0.106, 0.83, z, 0.025, 1.55, 0.69);
    box(iron, front + 0.136, 0.8, z + 0.22, 0.04, 0.055, 0.085);
    box(stones[2], front + 0.22, 0.075, z, 0.47, 0.15, 1.08);
    for (const offset of [-1.05, 1.05]) {
      box(timber, front + 0.035, 1.37, z + offset, 0.1, 0.67, 0.53);
      box(light, front + 0.095, 1.37, z + offset, 0.04, 0.48, 0.34);
      box(timber, front + 0.12, 1.37, z + offset, 0.05, 0.49, 0.035);
      box(stones[1], front + 0.14, 1.038, z + offset, 0.22, 0.075, 0.62);
    }
  }

  function crate(x, z, size, yaw) {
    box(planks[1], x, size / 2, z, size, size, size, yaw);
    box(timber, x, size / 2, z, size * 1.04, 0.07, size * 1.04, yaw);
    for (const direction of [-1, 1]) {
      box(planks[3], x, size / 2 + direction * (size / 2 - 0.055), z, size * 1.05, 0.09, size * 1.05, yaw);
    }
  }

  function lantern(x, z) {
    column(timber, x, 1.28, z, 0.082, 2.56, 7);
    box(iron, x, 2.34, z, 0.37, 0.19, 0.37, 0.13);
    box(light, x, 2.55, z, 0.25, 0.29, 0.25, 0.13);
    add(iron, new CylinderGeometry(0, 0.31, 0.29, 4), x, 2.83, z, Math.PI / 4 + 0.13);
  }

  for (const { rect: [left, right, back, front] } of layout.surfaces.filter(({ kind }) => kind === "stone")) {
    paving((left + right) / 2, (back + front) / 2, right - left, front - back);
  }
  docks.forEach(pier);
  for (const z of [-14.3, -12.6, -10.9, -9.4, -8.15, -4.5, -3.1, -0.45, 1.05, 2.55, 3.75, 6.6, 8.2, 12.8, 14.25]) {
    box(stones[2], -2.57, 0.07, z, 0.36, 0.19, 0.75);
  }
  for (const [z, xs] of [[-7.65, [-1.1, 0.75, 2.6, 4.45, 6.8, 8.7, 10.15]],
    [-5.35, [-1.1, 0.75, 2.6, 4.45, 6.8, 8.7, 10.15]], [11.92, [0.25, 2.6, 5, 7.4, 9.7]]]) for (const x of xs) {
    column(iron, x, 0.15, z, 0.13, 0.31, 7);
    column(iron, x, 0.31, z, 0.18, 0.07, 7);
  }
  for (const { rect: [left, right, back, front], height, roof } of layout.obstacles.filter(({ kind }) => kind === "building")) {
    building((left + right) / 2, (back + front) / 2, right - left, front - back, height, roofs[roof]);
  }
  box(roofs[1], -12.18, 2.38, 1.75, 1.8, 0.13, 3.47, 0, -0.12);
  for (const z of [0.14, 3.36]) column(timber, -11.49, 1.12, z, 0.075, 2.26, 7);
  for (let index = 0; index < 5; index++) {
    box(index % 2 ? plaster : ochre, -5.29, 2.08, -1.77 + index * 0.27, 0.99, 0.07, 0.275, 0, -0.21);
  }
  box(timber, -5.73, 2.29, -1.23, 0.075, 0.1, 1.68);
  box(ochre, -5.665, 2.62, -1.23, 0.085, 0.36, 0.78);
  box(timber, -5.612, 2.62, -1.23, 0.017, 0.085, 0.45);
  for (const [x, z, size, yaw] of [[-5.5, -3.55, 0.68, 0.13], [-5.96, -3.74, 0.49, -0.2],
    [-6.82, 4.19, 0.77, 0.15], [-6.16, 4.44, 0.55, 0.27], [5.8, -7.27, 0.55, -0.1],
    [6.45, 4.25, 0.48, 0.17], [-4.95, 9.94, 0.72, -0.15], [-12.3, 2.7, 0.75, 0.16],
    [-12.35, 0.84, 0.63, -0.15], [-11.87, 0.58, 0.45, 0.05], [-12.45, 6.37, 0.63, 0.23],
    [14.8, -0.46, 0.42, 0.11], [4, 1.58, 0.43, -0.19], [7.33, 11.48, 0.5, -0.18]]) crate(x, z, size, yaw);
  for (const [x, z] of [[-2.94, 8.2], [-2.95, -3.9], [9.98, -7.26], [7.22, 5.91],
    [-11.35, 3.07], [11.19, -2], [15.58, -0.34], [11.5, 13.65]]) lantern(x, z);
  for (const x of [-5.4, -5.0, -4.6]) box(ochre, x, 2.18, -3.72, 0.39, 0.1, 1.18, 0, -0.06);
  for (const x of [-5.94, -4.49]) column(timber, x, 1.07, -3.72, 0.064, 2.14, 7);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const paint = canvas.getContext("2d");
  const wash = paint.createLinearGradient(0, 512, 512, 0);
  wash.addColorStop(0, "#548d8a");
  wash.addColorStop(0.53, "#386f79");
  wash.addColorStop(1, "#2a535f");
  paint.fillStyle = wash;
  paint.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 630; i++) {
    const x = random() * 512, y = random() * 512;
    const length = 1.2 + random() * 8.6;
    paint.strokeStyle = i % 3 === 0 ? "rgba(226,238,205,.19)" : "rgba(144,200,191,.16)";
    paint.lineWidth = 0.55 + random() * 1.3;
    paint.beginPath();
    paint.moveTo(x, y);
    paint.quadraticCurveTo(x + length * 0.5, y - 1.8, x + length, y - 0.3);
    paint.stroke();
  }
  const waterTexture = new CanvasTexture(canvas);
  waterTexture.colorSpace = SRGBColorSpace;
  waterTexture.anisotropy = 4;
  const water = new Mesh(new PlaneGeometry(126, 126), new MeshBasicMaterial({ map: waterTexture, toneMapped: false }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(8, harborWaterHeight, 0);
  room.add(water, shell, rim);
  const shore = [[-2.25, 0, 30, Math.PI / 2], [3.95, -4.91, 12.4, 0], [3.95, -8.11, 12.4, 0],
    [4.45, 9.3, 13.7, 0], [4.8, 12.29, 13.7, 0]];
  for (const { x, z, length, width, vertical } of docks) {
    const edge = width / 2 + 0.25;
    for (const side of [-1, 1]) {
      shore.push(vertical ? [x + side * edge, z + length / 2, length, Math.PI / 2]
        : [x + length / 2, z + side * edge, length, 0]);
    }
  }
  for (const [x, z, length, yaw] of shore) {
    for (let offset = -length / 2; offset < length / 2; offset += 0.4 + random() * 0.62) {
      const drift = random() * 0.25;
      box(foam, x + Math.cos(yaw) * offset + Math.sin(yaw) * drift, -0.593,
        z + Math.sin(yaw) * offset + Math.cos(yaw) * drift, 0.16 + random() * 0.48, 0.004, 0.024 + random() * 0.023, yaw + random() * 0.19);
    }
  }
  const headland = new MeshBasicMaterial({ color: "#3e6169" });
  for (const [x, z, width, height] of [[2, -41, 8, 2.9], [12, -42, 12, 4], [25, -38, 15, 3.4], [-22, -34, 16, 2.8]]) {
    const rock = new Mesh(new IcosahedronGeometry(1), headland);
    rock.scale.set(width, height, 4.5);
    rock.position.set(x, -1.7, z);
    shell.add(rock);
  }
  for (const [material, geometries] of batches) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach((item) => item.dispose());
    room.add(new Mesh(geometry, material));
  }

  return {
    room, shell, rim,
    dispose() {
      const materials = new Set();
      room.traverse((item) => {
        if (!item.isMesh) return;
        item.geometry.dispose();
        materials.add(item.material);
      });
      materials.forEach((material) => material.dispose());
      waterTexture.dispose();
    },
  };
}
