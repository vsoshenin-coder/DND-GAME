import {
  BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide,
  ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, Shape, ShapeGeometry, TorusGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const timber = "#845034";
const darkWood = "#54392b";
const trim = "#ad7045";
const brass = "#dfa355";
const plaster = "#cda47d";
const lamp = "#ffbd63";
const roofColors = ["#2a7478", "#35868a", "#428c8b", "#24646e", "#4f9391"];
const deckColors = ["#976346", "#a87350", "#87593f", "#ae7e54", "#805539"];

function surface(points, triangles) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(
    triangles.flatMap((index) => points[index]), 3,
  ));
  geometry.computeVertexNormals();
  return geometry;
}

function silhouette(points) {
  const shape = new Shape();
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  return shape;
}

function addBuilding(add, box, beam) {
  const profile = [
    [-1.41, 1.52], [-1.11, 1.75], [-0.74, 2.19], [-0.38, 2.43],
    [0.02, 2.48], [0.41, 2.29], [0.75, 1.99], [1.14, 1.55],
  ];
  box([-0.14, 0.9, -0.48], [2.24, 1.28, 1.79], plaster);
  const upperWall = new ExtrudeGeometry(
    silhouette([[-1.26, 1.51], ...profile.slice(1, -1), [0.95, 1.51]]),
    { depth: 1.79, bevelEnabled: false },
  );
  add(upperWall.translate(0, 0, -1.38), "#b98961");

  for (const z of [-1.5, 0.53]) {
    for (let index = 0; index < profile.length - 1; index += 1) {
      const [x1, y1] = profile[index];
      const [x2, y2] = profile[index + 1];
      beam([x1, y1, z], [x2, y2, z], 0.095, darkWood);
    }
  }
  for (let row = 0; row < 13; row += 1) {
    const z1 = -1.57 + row * 0.167;
    const z2 = z1 + 0.169;
    const lip = 0.015 * Math.cos(row * 2.1);
    for (let index = 0; index < profile.length - 1; index += 1) {
      const [x1, y1] = profile[index];
      const [x2, y2] = profile[index + 1];
      const tint = roofColors[(row * 7 + index * 3) % roofColors.length];
      add(surface([
        [x1, y1 + lip, z1], [x2, y2 + lip, z1],
        [x2, y2 + lip, z2], [x1, y1 + lip, z2],
      ], [0, 3, 1, 1, 3, 2]), tint);
    }
    if (row === 2 || row === 9) {
      for (let index = 0; index < profile.length - 1; index += 1) {
        const [x1, y1] = profile[index];
        const [x2, y2] = profile[index + 1];
        beam([x1, y1 + 0.03, z1], [x2, y2 + 0.03, z1], 0.044, "#815743");
      }
    }
  }

  for (const x of [-1.24, 0.94]) {
    for (const z of [-1.37, 0.44]) box([x, 0.89, z], [0.155, 1.3, 0.15], darkWood);
  }
  box([-0.16, 1.48, 0.46], [2.23, 0.12, 0.14], darkWood);
  box([-0.16, 0.42, 0.46], [2.23, 0.13, 0.14], timber);
  beam([-1.16, 1.33, 0.49], [-0.86, 1.49, 0.49], 0.08, timber);
  beam([0.63, 1.46, 0.49], [0.91, 1.27, 0.49], 0.08, timber);
  for (const y of [0.61, 0.81, 1.01, 1.21, 1.4]) {
    box([0.972, y, -0.47], [0.04, 0.154, 1.79], y === 0.81 || y === 1.21 ? "#a27b57" : "#b18a60");
  }

  const arch = [[-0.32, 0], [0.32, 0], [0.32, 0.61], [0.22, 0.79], [0, 0.88], [-0.22, 0.79], [-0.32, 0.61]];
  add(new ShapeGeometry(silhouette(arch)).translate(-0.15, 0.38, 0.481), trim);
  add(new ShapeGeometry(silhouette(arch)).scale(0.75, 0.89, 1).translate(-0.15, 0.39, 0.495), "#334b46");
  box([-0.1, 0.83, 0.523], [0.025, 0.69, 0.02], "#283933");
  add(new IcosahedronGeometry(0.035, 0).translate(0.005, 0.79, 0.545), brass);

  for (const x of [-0.78, 0.5]) {
    box([x, 1.037, 0.47], [0.44, 0.49, 0.095], darkWood);
    add(new BoxGeometry(0.3, 0.345, 0.02).translate(x, 1.04, 0.525), lamp, true);
    box([x, 1.04, 0.542], [0.031, 0.36, 0.019], timber);
    box([x, 1.04, 0.542], [0.319, 0.036, 0.019], timber);
    box([x + 0.247, 1.03, 0.505], [0.065, 0.43, 0.052], "#528986");
    box([x - 0.247, 1.03, 0.505], [0.065, 0.43, 0.052], "#528986");
  }
  box([1.002, 1.04, -0.5], [0.06, 0.52, 0.5], darkWood);
  add(new BoxGeometry(0.018, 0.36, 0.32).translate(1.04, 1.04, -0.5), "#eeb369", true);
  box([1.055, 1.04, -0.5], [0.016, 0.37, 0.039], timber);
  box([1.055, 1.04, -0.5], [0.016, 0.035, 0.33], timber);

  add(new CircleGeometry(0.185, 10).translate(-0.08, 1.93, 0.424), "#355f5e");
  add(new TorusGeometry(0.185, 0.035, 5, 12).translate(-0.08, 1.93, 0.445), brass);
  beam([-0.22, 1.93, 0.45], [0.065, 1.93, 0.45], 0.024, brass);
  beam([-0.08, 1.79, 0.45], [-0.08, 2.07, 0.45], 0.024, brass);
  box([0.58, 2.27, -1.07], [0.35, 0.93, 0.4], "#87624e", 0.12);
  box([0.53, 2.74, -1.07], [0.45, 0.13, 0.49], "#a77a5e", 0.08);
  box([0.53, 2.815, -1.07], [0.23, 0.025, 0.23], "#4b3930", 0.08);
}

function addShore(add) {
  const water = [
    [1.3, -1.57], [1.69, -1.37], [2.12, -1.06], [2.5, -0.66], [2.72, -0.12],
    [2.64, 0.43], [2.29, 0.98], [1.99, 1.39], [1.5, 1.69], [1.02, 1.89],
    [0.64, 1.9], [0.92, 1.33], [1.22, 0.87], [1.53, 0.43], [1.67, -0.02],
    [1.59, -0.47], [1.39, -0.85], [1.17, -1.18],
  ];
  function patch(points, height, tint) {
    add(new ShapeGeometry(silhouette(points.map(([x, z]) => [x, -z])))
      .rotateX(-Math.PI / 2).translate(0, height, 0), tint);
  }
  patch(water, 0.177, "#4a9f9c");
  const tide = [...water.slice(9), water[0]];
  patch([
    ...tide,
    ...[...tide].reverse().map(([x, z]) => [x + 0.15 * (1 - Math.abs(z) / 3), z + 0.018]),
  ], 0.183, "#88cab6");
  for (let index = 1; index < tide.length - 1; index += 2) {
    const [x1, z1] = tide[index];
    const [x2, z2] = tide[index + 1];
    add(surface([
      [x1, 0.188, z1], [x2, 0.188, z2], [x2 + 0.039, 0.188, z2], [x1 + 0.054, 0.188, z1],
    ], [0, 1, 2, 0, 2, 3]), "#c7e0bf");
  }
}

function addDeck(add, box, beam) {
  for (let row = 0; row < 8; row += 1) {
    const width = row > 4 ? 2.42 : 2.78;
    box([-0.13, 0.325, 0.32 + row * 0.137], [width, 0.08, 0.131], deckColors[row % deckColors.length]);
  }
  for (const x of [-1.37, 1.03]) {
    box([x, 0.23, 0.7], [0.13, 0.1, 1.14], darkWood);
    box([x, 0.19, 1.22], [0.11, 0.36, 0.11], darkWood);
  }
  for (let step = 0; step < 3; step += 1) {
    box([-0.2, 0.288 - step * 0.064, 1.32 + step * 0.127], [0.71, 0.085, 0.155], deckColors[step]);
  }
  for (let plank = 0; plank < 6; plank += 1) {
    box([1.13 + plank * 0.148, 0.31 - plank * 0.009, 0.68 + plank * 0.065],
      [0.156, 0.072, 0.55], deckColors[(plank + 1) % deckColors.length], 0, -0.37);
  }
  for (const [x, z] of [[-1.35, 1.22], [-0.72, 1.22], [0.42, 1.2], [1.08, 1.18], [1.87, 1.21]]) {
    box([x, 0.39, z], [0.105, 0.53, 0.105], darkWood);
    box([x, 0.665, z], [0.131, 0.075, 0.13], trim);
  }
  for (const [left, right] of [[-1.32, -0.73], [0.44, 1.01]]) {
    beam([left, 0.57, 1.22], [(left + right) / 2, 0.53, 1.22], 0.023, "#b3a16f");
    beam([(left + right) / 2, 0.53, 1.22], [right, 0.57, 1.22], 0.023, "#b3a16f");
  }
  const lantern = new CylinderGeometry(0.085, 0.062, 0.16, 6).translate(1.13, 0.79, 1.18);
  add(lantern, lamp, true);
  box([1.13, 0.89, 1.18], [0.164, 0.055, 0.164], "#3c4946");
}

function addPalms(add, beam) {
  function palm(x, z, scale, turn) {
    const trunk = [[0, 0.12, 0], [0, 0.52, 0.06], [0.075, 0.92, 0.12], [0.23, 1.29, 0.12], [0.43, 1.68, 0.06], [0.48, 1.86, 0]];
    const rootPoint = ([dx, y, dz]) => [x + dx * scale, y * scale, z + dz * scale];
    for (let joint = 0; joint < trunk.length - 1; joint += 1) {
      beam(rootPoint(trunk[joint]), rootPoint(trunk[joint + 1]), (0.15 - joint * 0.015) * scale,
        joint % 2 ? "#8c6340" : "#9d7450", true);
    }
    const [cx, cy, cz] = rootPoint(trunk.at(-1));
    const foliage = ["#68834a", "#809c5d", "#527f5b", "#74a079", "#618465"];
    for (let leaf = 0; leaf < 8; leaf += 1) {
      const angle = turn + leaf * Math.PI / 4;
      const length = (0.65 + (leaf * 7 % 5) * 0.082) * scale;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      const point = (t, width, lift) => [
        cx + dx * length * t - dz * width * scale,
        cy + lift * scale,
        cz + dz * length * t + dx * width * scale,
      ];
      const positions = [point(0, 0, 0), point(0.23, 0, 0.165), point(0.57, 0, 0.18), point(0.88, 0, -0.025), point(1, 0, -0.2)];
      for (const side of [-1, 1]) {
        const edge = [point(0.38, side * 0.13, 0.06), point(0.67, side * 0.18, 0.05), point(0.91, side * 0.09, -0.1)];
        add(surface([...positions, ...edge], [
          0, 1, 5, 1, 2, 5, 2, 3, 6, 2, 6, 5, 3, 4, 7, 3, 7, 6,
        ]), foliage[(leaf + (side > 0 ? 1 : 0)) % foliage.length]);
      }
    }
    add(new IcosahedronGeometry(0.105 * scale, 0).translate(cx, cy - 0.037, cz), "#ba995a");
  }
  palm(-2.12, 0.0, 1.13, 0.39);
  palm(1.34, -1.09, 0.88, 0.8);
}

function addSmallDetails(add, box, random) {
  function barrel(x, y, z, scale) {
    add(new CylinderGeometry(0.125 * scale, 0.14 * scale, 0.32 * scale, 8).translate(x, y + 0.16 * scale, z), timber);
    for (const height of [0.075, 0.25]) {
      add(new CylinderGeometry(0.142 * scale, 0.142 * scale, 0.035 * scale, 8)
        .translate(x, y + height * scale, z), "#574b41");
    }
  }
  barrel(-1.05, 0.39, 0.88, 1);
  barrel(0.8, 0.39, 0.81, 0.85);
  barrel(-1.66, 0.13, 0.49, 1.15);
  for (const [x, z] of [[-1.84, -0.42], [-2.3, 0.47], [-1.58, -1.16], [1.08, -1.13], [0.66, 1.72]]) {
    for (let tuft = 0; tuft < 4; tuft += 1) {
      const size = 0.08 + random() * 0.16;
      add(new IcosahedronGeometry(size, 0).scale(1.2, 0.63, 0.9)
        .translate(x + (random() - 0.5) * 0.34, 0.15, z + (random() - 0.5) * 0.34),
      tuft % 2 ? "#68835c" : "#8c975b");
    }
  }

  const outline = [[0.0, -0.42], [0.19, -0.17], [0.17, 0.28], [0.0, 0.42], [-0.17, 0.28], [-0.19, -0.17]];
  const place = (geometry) => geometry.rotateY(-0.63).translate(2.24, 0.21, 0.44);
  const top = outline.map(([x, z]) => [x, 0.135, z]);
  const bottom = outline.map(([x, z]) => [x * 0.68, 0, z * 0.78]);
  for (let index = 0; index < outline.length; index += 1) {
    const next = (index + 1) % outline.length;
    add(place(surface([top[index], top[next], bottom[next], bottom[index]], [0, 1, 2, 0, 2, 3])),
      index % 2 ? "#996a46" : "#ac8055");
  }
  add(place(new ShapeGeometry(silhouette(outline.map(([x, z]) => [x * 0.7, -z * 0.78])))
    .rotateX(-Math.PI / 2).translate(0, 0.025, 0)), darkWood);
  for (const z of [-0.13, 0.13]) {
    add(place(new BoxGeometry(0.33, 0.036, 0.07).translate(0, 0.105, z)), "#c1975f");
  }
}

export function addTavern(group, random) {
  const solid = [];
  const lit = [];
  const beamTransform = new Object3D();
  const up = new Vector3(0, 1, 0);
  function add(geometry, tint, emissive = false) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    part.deleteAttribute("uv");
    const color = new Color(tint);
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let offset = 0; offset < colors.length; offset += 3) color.toArray(colors, offset);
    part.setAttribute("color", new Float32BufferAttribute(colors, 3));
    (emissive ? lit : solid).push(part);
  }

  function box(position, dimensions, tint, tilt = 0, yaw = 0) {
    add(new BoxGeometry(...dimensions).rotateZ(tilt).rotateY(yaw).translate(...position), tint);
  }

  function beam(from, to, width, tint, round = false) {
    const start = new Vector3(...from);
    const end = new Vector3(...to);
    const delta = end.clone().sub(start);
    const geometry = round ? new CylinderGeometry(width * 0.47, width * 0.58, delta.length(), 6)
      : new BoxGeometry(width, delta.length() + width * 0.35, width);
    beamTransform.position.copy(start.add(end).multiplyScalar(0.5));
    beamTransform.quaternion.setFromUnitVectors(up, delta.normalize());
    beamTransform.updateMatrix();
    add(geometry.applyMatrix4(beamTransform.matrix), tint);
  }

  addShore(add);
  addDeck(add, box, beam);
  addBuilding(add, box, beam);
  addPalms(add, beam);
  addSmallDetails(add, box, random);

  for (const [parts, Material] of [[solid, MeshLambertMaterial], [lit, MeshBasicMaterial]]) {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    group.add(new Mesh(geometry, new Material({ vertexColors: true, side: DoubleSide })));
  }
}
