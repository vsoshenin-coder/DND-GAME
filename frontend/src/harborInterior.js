import {
  BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, EdgesGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Group, LatheGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, ShadowMaterial, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry,
  TubeGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import layout from "./harborLayout.json";
import { withPencilHatching } from "./pencilHatching.js";
import { createHarborWind } from "./harborWind.js";
import { harborMotionLayer } from "./harborRenderPass.js";

export const harborWaterHeight = -0.61;

function harborBase(width, depth, radius) {
  const x = width / 2;
  const z = depth / 2;
  const shape = new Shape();
  shape.moveTo(-x + radius, -z);
  shape.lineTo(x - radius, -z);
  shape.quadraticCurveTo(x, -z, x, -z + radius);
  shape.lineTo(x, z - radius);
  shape.quadraticCurveTo(x, z, x - radius, z);
  shape.lineTo(-x + radius, z);
  shape.quadraticCurveTo(-x, z, -x, z - radius);
  shape.lineTo(-x, -z + radius);
  shape.quadraticCurveTo(-x, -z, -x + radius, -z);
  return shape;
}

function waterMaterial(map, time) {
  const water = new MeshBasicMaterial({ map, toneMapped: false });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.harborTime = time;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float harborTime;")
      .replace("#include <map_fragment>", `
        vec2 surfaceUv = vMapUv;
        surfaceUv.x += .0085 * sin(vMapUv.y * 53.0 - harborTime * 1.7)
          + .003 * sin(vMapUv.y * 117.0 + harborTime * .9);
        surfaceUv.y += .0085 * sin(vMapUv.x * 26.0 + vMapUv.y * 32.0 - harborTime * 1.3);
        diffuseColor *= texture2D(map, surfaceUv);
        float swell = sin(vMapUv.y * 54.0 + .86 * sin(vMapUv.x * 24.0 + harborTime * .31) - harborTime * 1.5);
        diffuseColor.rgb *= 1.0 + swell * .117;
        float glintPhase = surfaceUv.y * 139.0 + 1.5 * sin(surfaceUv.x * 30.0) - harborTime * 1.8;
        float crest = smoothstep(.78, .995, sin(glintPhase));
        float fragments = smoothstep(.56, .89, .5 + .5 * sin(surfaceUv.x * 88.0 - glintPhase * .38));
        float glint = crest * fragments * (1.0 - smoothstep(.35, 1.4, fwidth(glintPhase)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.71, .66, .49), glint * .23);
      `);
  };
  return water;
}

function foamMaterial(time) {
  const foam = new MeshBasicMaterial({ color: "#e1dbb9", transparent: true, opacity: 0.60, depthWrite: false });
  foam.onBeforeCompile = (shader) => {
    shader.uniforms.harborTime = time;
    const declarations = "#include <common>\nuniform float harborTime;\nvarying vec2 foamPoint;";
    shader.vertexShader = shader.vertexShader.replace("#include <common>", declarations)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        foamPoint = position.xz;
        transformed.x += .055 * sin(position.z * 1.7 + harborTime * 1.38);
        transformed.z += .06 * sin(position.x * 1.4 + harborTime * 1.2);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", declarations)
      .replace("#include <opaque_fragment>", `
        diffuseColor.a *= .57 + .39 * sin(dot(foamPoint, vec2(.93, 1.35)) - harborTime * 1.47);
        #include <opaque_fragment>`);
  };
  return foam;
}

export function buildHarbor() {
  const room = new Group();
  const batches = new Map();
  const edges = [];
  const waterTime = { value: 0 };
  const buoys = [];
  const wind = createHarborWind();
  wind.group.traverse((object) => object.layers.set(harborMotionLayer));
  room.add(wind.group);
  const matte = (color, strength = 0.19) =>
    withPencilHatching(new MeshStandardMaterial({ color, roughness: 0.98 }), strength);
  const stones = ["#b3aa96", "#bfb199", "#c4b395", "#aa9e8d"].map((color) => matte(color, 0.09));
  const foundations = matte("#6e796e", 0.15);
  const cobble = matte("#938b7b", 0.12);
  const planks = ["#a58a70", "#b59575", "#9d8069", "#c1a17f"].map((color) => matte(color, 0.22));
  const timber = matte("#6d5647", 0.27);
  const rope = matte("#b79871", 0.23);
  const cloth = matte("#a69573", 0.25);
  const paintRed = matte("#ab6950", 0.19);
  const chalk = matte("#d3c4a4", 0.16);
  const plaster = matte("#dfcdb1", 0.11);
  const ochre = matte("#c2a073");
  const roofs = [matte("#9d675a", 0.24), matte("#647b70", 0.24)];
  const iron = matte("#4b5751", 0.19);
  const outlineMaterials = new Set([foundations, timber, plaster, ochre, iron, ...roofs]);
  const light = new MeshBasicMaterial({ color: "#ffca7c", toneMapped: false });
  const foam = foamMaterial(waterTime);
  const shade = new MeshBasicMaterial({ color: "#344548", transparent: true, opacity: 0.23, depthWrite: false });
  let seed = 4657;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function add(material, geometry, x, y, z, yaw = 0, roll = 0) {
    geometry.rotateZ(roll).rotateY(yaw).translate(x, y, z);
    if (outlineMaterials.has(material)) edges.push(new EdgesGeometry(geometry, 32));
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

  function barrel(x, y, z, scale) {
    const profile = [[0, 0], [.2, 0], [.237, .12], [.257, .32], [.241, .51], [.203, .6], [0, .6]]
      .map(([r, h]) => new Vector2(r * scale, h * scale));
    add(planks[0], new LatheGeometry(profile, 12), x, y, z);
    for (const [radius, height] of [[.244, .13], [.249, .475]]) {
      add(iron, new TorusGeometry(radius * scale, .022 * scale, 5, 12).rotateX(-Math.PI / 2),
        x, y + height * scale, z);
    }
  }

  function sack(x, y, z, scale, turn) {
    const bag = new SphereGeometry(.26 * scale, 10, 7).scale(1.05, .76, .78);
    add(cloth, bag, x, y + .17 * scale, z, turn, .12);
    add(rope, new TorusGeometry(.059 * scale, .017 * scale, 5, 9).rotateX(-Math.PI / 2),
      x + .087 * scale, y + .26 * scale, z + .032 * scale);
  }

  function lineRope(points, radius = .027) {
    const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
    add(rope, new TubeGeometry(curve, Math.min(64, Math.max(12, points.length - 1)), radius, 5, false), 0, 0, 0);
  }

  function ropeCoil(x, y, z, radius) {
    const points = Array.from({ length: 60 }, (_, i) => {
      const progress = i / 59;
      const angle = progress * Math.PI * 6.8;
      const width = radius * (.39 + progress * .72);
      return [x + Math.cos(angle) * width, y + .025 + Math.sin(angle * .5) * .012, z + Math.sin(angle) * width * .81];
    });
    points.push([x + radius * 1.36, y + .023, z + radius * .55]);
    lineRope(points, .022);
  }

  function fishingNet(x, z) {
    // The net hangs over the water, clear of the board's walkable surfaces.
    for (const edge of [-.67, .67]) column(timber, x - .035, .12, z + edge, .048, 1.21, 6);
    lineRope([[x, .70, z - .63], [x + .02, .61, z], [x, .7, z + .63]], .025);
    const fibers = [];
    const knot = (u, v) => [x + .035 + Math.sin(u * Math.PI) * .12 * v,
      .69 - v * (.39 + Math.sin(u * Math.PI) * .23) - Math.sin(u * Math.PI) * .07,
      z + (u - .5) * (1.24 - .30 * v)];
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column < 10; column++) {
        const u = column / 10;
        const v = row / 5;
        const nextU = (column + 1) / 10;
        const nextV = (row + 1) / 5;
        fibers.push(...knot(u, v), ...knot(nextU, nextV), ...knot(nextU, v), ...knot(u, nextV));
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(fibers, 3));
    const net = new LineSegments(geometry, new LineBasicMaterial({ color: "#826648", transparent: true, opacity: .81 }));
    net.raycast = () => {};
    room.add(net);
  }

  function buoy(x, z, phase) {
    const marker = new Group();
    const body = new Mesh(new SphereGeometry(.118, 10, 7).scale(1, 1.43, 1), paintRed);
    const stripe = new Mesh(new TorusGeometry(.117, .026, 6, 12).rotateX(-Math.PI / 2), chalk);
    stripe.position.y = .015;
    marker.add(body, stripe);
    marker.traverse((object) => object.layers.set(harborMotionLayer));
    marker.position.set(x, harborWaterHeight + .09, z);
    room.add(marker);
    buoys.push({ marker, phase });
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
    [6.45, 4.25, 0.48, 0.17],
    [-12.35, 0.84, 0.63, -0.15], [-11.87, 0.58, 0.45, 0.05], [-12.45, 6.37, 0.63, 0.23],
    [14.8, -0.46, 0.42, 0.11], [4, 1.58, 0.43, -0.19], [7.33, 11.48, 0.5, -0.18]]) crate(x, z, size, yaw);
  for (const [x, z] of [[-2.94, 8.2], [-2.95, -3.9], [9.98, -7.26], [7.22, 5.91],
    [-11.35, 3.07], [11.19, -2], [15.58, -0.34], [11.5, 13.65]]) lantern(x, z);
  for (const x of [-5.4, -5.0, -4.6]) box(ochre, x, 2.18, -3.72, 0.39, 0.1, 1.18, 0, -0.06);
  for (const x of [-5.94, -4.49]) column(timber, x, 1.07, -3.72, 0.064, 2.14, 7);
  // Dress the existing cargo areas and edges so the walking routes stay usable.
  barrel(-6.07, 0, 3.92, .74);
  barrel(-12.4, 0, 2.66, .99);
  barrel(-5.09, 0, 9.89, .93);
  sack(-6.82, .79, 4.19, 1.08, .3);
  sack(-12.35, .63, .85, .91, -.5);
  sack(7.33, .50, 11.48, .82, .18);
  ropeCoil(5.83, .55, -7.27, .18);
  ropeCoil(6.45, .48, 4.25, .16);
  ropeCoil(14.8, .42, -.46, .14);
  fishingNet(-2.39, 7.07);
  fishingNet(-2.39, -10.25);
  buoy(5.35, -2.95, .7);
  buoy(12.62, 6.62, 2.2);
  buoy(-.42, 8.52, 4.1);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const size = canvas.width;
  const paint = canvas.getContext("2d");
  const wash = paint.createLinearGradient(0, size, size, 0);
  wash.addColorStop(0, "#94a99a");
  wash.addColorStop(0.53, "#78988e");
  wash.addColorStop(1, "#658983");
  paint.fillStyle = wash;
  paint.fillRect(0, 0, size, size);
  paint.fillStyle = "#e9dbb91d";
  for (let i = 0; i < 25000; i++) paint.fillRect(random() * size, random() * size, 1.2, 1);
  for (let i = 0; i < 1280; i++) {
    const x = random() * size, y = random() * size;
    const length = 4 + random() * 27;
    paint.strokeStyle = i % 3 === 0 ? "#42696140" : "#ebdabc51";
    paint.lineWidth = 0.55 + random() * 1.4;
    paint.beginPath();
    paint.moveTo(x, y);
    paint.quadraticCurveTo(x + length * 0.5, y - 1.4, x + length, y - 0.22);
    paint.stroke();
  }
  const waterTexture = new CanvasTexture(canvas);
  waterTexture.colorSpace = SRGBColorSpace;
  waterTexture.anisotropy = 4;
  const seaWidth = 40;
  const seaDepth = 41;
  const baseShape = harborBase(seaWidth, seaDepth, 1.6);
  const surface = new ShapeGeometry(baseShape, 12);
  const uv = surface.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / seaWidth + 0.5, uv.getY(i) / seaDepth + 0.5);
  const water = new Mesh(surface, waterMaterial(waterTexture, waterTime));
  water.layers.set(harborMotionLayer);
  water.rotation.x = -Math.PI / 2;
  water.position.set(-1.1, harborWaterHeight, 0.9);
  const seaShadows = new Mesh(surface.clone(), new ShadowMaterial({ color: "#3d534b", opacity: 0.23, depthWrite: false }));
  seaShadows.layers.set(harborMotionLayer);
  seaShadows.rotation.copy(water.rotation);
  seaShadows.position.copy(water.position);
  seaShadows.position.y += 0.012;
  seaShadows.receiveShadow = true;
  seaShadows.raycast = () => {};
  const base = new Mesh(new ExtrudeGeometry(baseShape, { depth: 0.66, bevelEnabled: false, curveSegments: 12 }),
    matte("#637b70", 0.14));
  base.rotation.copy(water.rotation);
  base.position.set(water.position.x, harborWaterHeight - 0.7, water.position.z);
  room.add(base, water, seaShadows);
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
  for (const [material, geometries] of batches) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach((item) => item.dispose());
    const mesh = new Mesh(geometry, material);
    if (material === foam) mesh.layers.set(harborMotionLayer);
    mesh.castShadow = !material.transparent && material !== light;
    mesh.receiveShadow = !material.transparent;
    room.add(mesh);
  }
  const contours = new LineSegments(mergeGeometries(edges),
    new LineBasicMaterial({ color: "#493c33", transparent: true, opacity: 0.35, depthWrite: false }));
  edges.forEach((geometry) => geometry.dispose());
  contours.raycast = () => {};
  room.add(contours);

  return {
    room,
    addMooring(from, to) {
      const dip = from.clone().lerp(to, .54);
      dip.y -= .18;
      const curve = new CatmullRomCurve3([from, dip, to]);
      const line = new Mesh(new TubeGeometry(curve, 17, .026, 6, false), rope);
      line.raycast = () => {};
      room.add(line);
    },
    moveHarbor(seconds) {
      waterTime.value = seconds;
      wind.move(seconds);
      for (const { marker, phase } of buoys) {
        marker.position.y = harborWaterHeight + .09 + Math.sin(seconds * 1.57 + phase) * .064;
        marker.rotation.z = Math.sin(seconds * 1.17 + phase) * .19;
      }
    },
    hideWind() { wind.leaves.visible = false; },
    dispose() {
      const materials = new Set();
      room.traverse((item) => {
        if (!item.isMesh && !item.isLineSegments) return;
        item.geometry.dispose();
        materials.add(item.material);
      });
      materials.forEach((material) => material.dispose());
      wind.leaves.dispose();
      waterTexture.dispose();
    },
  };
}
