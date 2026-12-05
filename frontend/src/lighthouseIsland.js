import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Shape, ShapeGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { withPencilHatching } from "./pencilHatching.js";

export const lampPosition = new Vector3(1.05, 9.18, -1.65);

function randomFrom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function cliff(x, z, width, depth, height, seed) {
  const random = randomFrom(seed);
  const sides = 17;
  const strata = [[-0.8, 1.02], [0.12, 1], [height * .47, .93], [height * .83, .91], [height, .78]];
  const rings = strata.map(() => []);
  const stone = ["#514762", "#5a506b", "#494055", "#6c5e74", "#5e536a"].map((shade) => new Color(shade));
  const positions = [], colors = [];
  for (let side = 0; side < sides; side++) {
    const angle = side * Math.PI * 2 / sides;
    const jag = .88 + random() * .24;
    const tilt = Math.sin(angle * 2 + x) * .28;
    for (const [layer, [elevation, radius]] of strata.entries()) {
      const scale = radius * jag * (.94 + random() * .13);
      rings[layer].push([x + Math.cos(angle) * width * scale + layer * .13,
        elevation + (layer ? tilt : 0) + (random() - .5) * .24,
        z + Math.sin(angle) * depth * scale]);
    }
  }
  function face(a, b, c, color, value) {
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(color.r * value, color.g * value, color.b * value);
  }
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    for (let layer = 0; layer < rings.length - 1; layer++) {
      const a = rings[layer][i], b = rings[layer][next];
      const c = rings[layer + 1][i], d = rings[layer + 1][next];
      const color = stone[Math.floor(random() * stone.length)];
      const shade = .8 + random() * .28;
      face(a, c, b, color, shade);
      face(b, c, d, color, shade * (.81 + random() * .24));
    }
    face([x + .52, height + .07, z], rings.at(-1)[next], rings.at(-1)[i], stone[3], .83 + random() * .24);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildLighthouseIsland() {
  const island = new Group();
  const random = randomFrom(1403);
  const matte = (color, strength = .19) => withPencilHatching(new MeshLambertMaterial({ color }), strength);
  const cliffMaterial = withPencilHatching(new MeshLambertMaterial({ vertexColors: true, flatShading: true }), .26);
  const stone = matte("#72627b", .26);
  const darkStone = matte("#484059", .25);
  const mortar = matte("#40374d");
  const plaster = matte("#9c8699", .24);
  const worn = matte("#806981", .24);
  const agedMetal = matte("#584859", .23);
  const wood = matte("#68525e", .26);
  const darkWood = matte("#372a3e", .26);
  const moss = [matte("#655d72"), matte("#78657b")];
  const glow = new MeshBasicMaterial({ color: "#ffc786", toneMapped: false });
  const flame = new MeshBasicMaterial({ color: "#fff3c9", toneMapped: false });
  const batches = new Map();
  const a = new Vector3(), b = new Vector3();
  const up = new Vector3(0, 1, 0);
  const rotation = new Quaternion();

  function part(geometry, material, x = 0, y = 0, z = 0, yaw = 0) {
    geometry.rotateY(yaw).translate(x, y, z);
    const expanded = geometry.index ? geometry.toNonIndexed() : geometry;
    if (expanded !== geometry) geometry.dispose();
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(expanded);
  }
  function box(material, x, y, z, width, height, depth, yaw = 0) {
    part(new BoxGeometry(width, height, depth), material, x, y, z, yaw);
  }
  function round(material, x, y, z, top, base, height, sides = 12) {
    part(new CylinderGeometry(top, base, height, sides), material, x, y, z);
  }
  function stick(material, from, to, top, base, sides = 5) {
    a.set(...from);
    b.set(...to).sub(a);
    const length = b.length();
    const geometry = new CylinderGeometry(top, base, length, sides);
    geometry.applyQuaternion(rotation.setFromUnitVectors(up, b.divideScalar(length)));
    a.addScaledVector(b, length * .5);
    part(geometry, material, a.x, a.y, a.z);
  }

  part(cliff(-.1, -.8, 7.55, 6.7, 2.45, 93), cliffMaterial);
  part(cliff(-4, 3.4, 3.7, 3.2, 1.32, 427), cliffMaterial);
  part(cliff(4.6, -2.35, 3.8, 4.5, 1.9, 87), cliffMaterial);
  for (const [x, z, w, d, h] of [[-9.6, -1.9, 1.1, 1.65, 1.24], [8.8, -5.3, 1.15, 1.05, 1.8],
    [10.4, -5.8, .74, .94, .87], [-7.9, -6.5, .76, .9, .51], [6.9, 5, 1, 1.3, 1.08], [8.55, 5.2, .54, .7, .39]]) {
    part(cliff(x, z, w, d, h, Math.round(x * 381 + z * 79)), cliffMaterial);
  }
  for (let i = 0; i < 58; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 4.15 + random() * 3.9;
    const rock = .17 + random() * .52;
    const y = radius > 6.2 ? .05 + random() * .76 : 2.32 + random() * .26;
    part(new DodecahedronGeometry(rock).scale(1.2, .37 + random() * .66, 1.05),
      i % 4 === 0 ? moss[i % 2] : i % 3 === 0 ? stone : darkStone,
      Math.cos(angle) * radius, y, -.95 + Math.sin(angle) * radius * .87, angle);
  }

  for (const [x, z, radius, yaw] of [[-7.5, 6.0, .87, .39], [-6.65, 5.75, .53, 1.02],
    [6.12, 4.7, .8, -.83], [7.28, 4.0, .59, .93], [7.65, 2.2, .8, 1.52], [-7.46, 2.25, .72, .16]]) {
    part(new DodecahedronGeometry(radius).scale(1.34, .41, .81), darkStone, x, -.39, z, yaw);
  }

  // Stone steps follow the exposed slope from the landing to the door.
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const x = -4.25 + 5.3 * t - Math.sin(t * Math.PI) * .33;
    const z = 6.76 - 7.01 * t;
    const y = Math.min(2.57, .75 + t * 5.25);
    box(i % 3 ? stone : worn, x, y, z, .85 + random() * .22, .15, .41, -.68 + random() * .22);
  }

  for (let i = 0; i < 12; i++) {
    const z = 6.05 + i * .29;
    box(i % 3 ? wood : darkWood, -4.35, .59 + random() * .025, z, 1.55, .14, .26, (random() - .5) * .08);
  }
  for (const x of [-4.97, -3.72]) {
    box(darkWood, x, .48, 7.58, .12, .17, 3.5);
    for (const z of [6.3, 7.6, 9.04]) round(darkWood, x, .38, z, .088, .112, 1.31, 7);
    stick(wood, [x, .99, 6.32], [x, .99, 7.6], .032, .034);
  }
  const boat = new Shape();
  boat.moveTo(0, -1.8);
  boat.quadraticCurveTo(.83, -.75, .55, 1.08);
  boat.lineTo(.35, 1.36);
  boat.lineTo(-.35, 1.36);
  boat.lineTo(-.55, 1.08);
  boat.quadraticCurveTo(-.83, -.75, 0, -1.8);
  part(new ShapeGeometry(boat, 12).rotateX(-Math.PI / 2), darkWood, -6.05, .26, 8.92, -.06);
  for (const side of [-1, 1]) {
    const rail = [[0, .51, 1.8], [side * .42, .46, .96], [side * .62, .43, .14],
      [side * .54, .43, -.92], [side * .36, .44, -1.36]];
    for (let i = 1; i < rail.length; i++) {
      const world = ([x, y, z]) => [x - 6.05, y, z + 8.92];
      stick(wood, world(rail[i - 1]), world(rail[i]), .064, .076, 5);
    }
  }
  for (const z of [8.16, 8.92, 9.59]) box(wood, -6.05, .37, z, .93, .085, .21);

  const { x, z } = lampPosition;
  round(mortar, x, 2.58, z, 1.88, 2.06, .38);
  round(stone, x, 2.83, z, 1.73, 1.88, .22);
  round(plaster, x, 5.38, z, 1.1, 1.63, 5.05, 16);
  for (const [y, radius, height, material] of [[3.14, 1.63, .28, darkStone], [4.23, 1.5, .13, worn],
    [5.92, 1.32, .14, worn], [7.54, 1.15, .27, worn], [7.96, 1.67, .22, agedMetal],
    [8.09, 1.82, .13, darkStone], [8.28, 1.18, .24, mortar]]) {
    round(material, x, y, z, radius, radius + .035, height, 16);
  }
  for (let row = 0; row < 17; row++) {
    const y = 3.14 + row * .271;
    const radius = 1.63 - (y - 2.85) * .105;
    for (let i = 0; i < 5; i++) {
      const angle = random() * Math.PI * 2;
      box(i % 4 ? worn : stone, x + Math.sin(angle) * radius, y + random() * .09,
        z + Math.cos(angle) * radius, .19 + random() * .21, .035 + random() * .028, .028, angle);
    }
  }
  box(mortar, x, 3.49, z + 1.53, .83, 1.35, .14);
  round(mortar, x, 4.10, z + 1.48, .42, .42, .16, 12);
  box(darkWood, x, 3.47, z + 1.63, .64, 1.12, .1);
  for (let i = -1; i <= 1; i++) box(wood, x + i * .19, 3.47, z + 1.694, .15, 1.09, .022);
  box(agedMetal, x + .19, 3.44, z + 1.727, .065, .085, .07);
  for (const [angle, y] of [[.62, 5.82], [2.28, 6.77], [-1.12, 5.15]]) {
    const radius = 1.63 - (y - 2.85) * .105;
    const windowX = x + Math.sin(angle) * radius, windowZ = z + Math.cos(angle) * radius;
    box(mortar, windowX, y, windowZ, .34, .64, .13, angle);
    box(glow, windowX + Math.sin(angle) * .084, y, windowZ + Math.cos(angle) * .084, .18, .43, .028, angle);
    box(agedMetal, windowX + Math.sin(angle) * .106, y, windowZ + Math.cos(angle) * .106, .18, .034, .025, angle);
  }

  round(flame, x, lampPosition.y, z, .34, .4, .94);
  for (const y of [8.75, 9, 9.36, 9.65]) round(glow, x, y, z, .51, .51, .038);
  for (const [y, radius] of [[8.42, 1.15], [9.97, 1.27], [10.18, 1.36]]) round(agedMetal, x, y, z, radius, radius, .12);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const hoopX = x + Math.sin(angle) * 1.64, hoopZ = z + Math.cos(angle) * 1.64;
    const nextX = x + Math.sin(angle + Math.PI / 6) * 1.64, nextZ = z + Math.cos(angle + Math.PI / 6) * 1.64;
    round(mortar, hoopX, 8.43, hoopZ, .041, .057, .65, 6);
    stick(agedMetal, [hoopX, 8.71, hoopZ], [nextX, 8.71, nextZ], .035, .035);
    stick(agedMetal, [hoopX, 8.45, hoopZ], [nextX, 8.45, nextZ], .025, .025);
    round(agedMetal, x + Math.sin(angle) * 1.04, 9.22, z + Math.cos(angle) * 1.04, .045, .07, 1.54, 5);
  }
  round(darkStone, x, 10.36, z, 1.11, 1.42, .29);
  round(agedMetal, x, 10.7, z, .71, 1.13, .52);
  round(darkStone, x, 11.06, z, .16, .73, .37);
  round(agedMetal, x, 11.51, z, .022, .087, .77, 7);

  for (const [x, z, height, lean] of [[-3.6, -.65, 3.34, -.62], [-4.6, -3.65, 2.43, -.39],
    [4.63, -3.78, 3.16, .56], [4.75, 1.35, 1.36, .33], [-1.8, -4.9, 2.17, -.44]]) {
    const y = 2.37;
    stick(darkWood, [x, y, z], [x + lean * .3, y + height * .48, z], .084, .16);
    stick(darkWood, [x + lean * .3, y + height * .48, z], [x + lean, y + height, z - .12], .026, .086);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? -1 : 1;
      const start = y + height * (.38 + i * .123);
      const tip = [x + lean * .57 + side * (.48 + random() * .29), start + .46, z + side * .19];
      stick(darkWood, [x + lean * .35, start, z], tip, .023, .06);
      stick(wood, tip, [tip[0] + side * .25, tip[1] + .42, tip[2] - .12], .009, .023);
    }
  }

  for (const [material, parts] of batches) {
    const geometry = mergeGeometries(parts);
    parts.forEach((piece) => piece.dispose());
    island.add(new Mesh(geometry, material));
  }
  return island;
}
