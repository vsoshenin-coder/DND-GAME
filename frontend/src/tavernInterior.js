import {
  ACESFilmicToneMapping, BackSide, Box3, BoxGeometry, CanvasTexture, Color, CurvePath, CylinderGeometry,
  DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, LatheGeometry, LineCurve3, Mesh,
  IcosahedronGeometry, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  PointLight, Quaternion, Raycaster, RepeatWrapping, Scene, Shape, ShapeGeometry, SRGBColorSpace, TextureLoader, TorusGeometry,
  Vector2, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import avatarUrl from "./assets/low_poly_mccree.glb?url";
import harborUrl from "./assets/tavern-harbor.jpg?url";
import chefUrl from "./assets/harbor-chef.glb?url";
import { harborCameraRoute } from "./harborCameras.js";
import { buildHarbor, harborWaterHeight } from "./harborInterior.js";
import { harborShips } from "./harborShips.js";
import { stageMovement } from "./tavernMovement.js";

function randomGenerator() {
  let seed = 73129;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paintedTexture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function woodGrain(random) {
  return paintedTexture(128, 256, (ctx, width, height) => {
    ctx.fillStyle = "#ddd3c5";
    ctx.fillRect(0, 0, width, height);
    for (let index = 0; index < 92; index++) {
      const x = random() * width;
      const bend = (random() - 0.5) * 6;
      ctx.strokeStyle = random() < 0.65 ? `rgba(69,51,39,${0.025 + random() * 0.12})` : "rgba(248,237,216,.14)";
      ctx.lineWidth = 0.45 + random() * 1.05;
      ctx.beginPath();
      ctx.moveTo(x, -2);
      ctx.bezierCurveTo(x + bend, 65, x - bend, 190, x + bend / 2, height + 2);
      ctx.stroke();
    }
    for (const [x, y] of [[32, 75], [91, 174]]) {
      for (let ring = 0; ring < 4; ring++) {
        ctx.strokeStyle = `rgba(78,56,40,${0.15 - ring * 0.025})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(x, y, 2 + ring * 2.3, 6 + ring * 5.6, -0.15, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
}

function plasterTexture(random) {
  return paintedTexture(256, 256, (ctx, width, height) => {
    ctx.fillStyle = "#d8d2c5";
    ctx.fillRect(0, 0, width, height);
    for (let index = 0; index < 105; index++) {
      const x = random() * width;
      const y = random() * height;
      const radius = 8 + random() * 48;
      const color = random() < 0.55 ? "135,115,96" : "247,240,219";
      const copiesX = x < radius ? [x, x + width] : x + radius > width ? [x, x - width] : [x];
      const copiesY = y < radius ? [y, y + height] : y + radius > height ? [y, y - height] : [y];
      for (const cx of copiesX) {
        for (const cy of copiesY) {
          const wash = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
          wash.addColorStop(0, `rgba(${color},.095)`);
          wash.addColorStop(1, `rgba(${color},0)`);
          ctx.fillStyle = wash;
          ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        }
      }
    }
    ctx.fillStyle = "rgba(95,82,69,.13)";
    for (let index = 0; index < 1150; index++) {
      ctx.fillRect(random() * width, random() * height, 0.35 + random(), 0.35 + random());
    }
  });
}

function surfaceUvs(geometry, dimensions, grain, offset) {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  const axes = ["getX", "getY", "getZ"];
  const faceAxes = [[1, 2], [0, 2], [0, 1]];
  for (let index = 0; index < uv.count; index++) {
    const face = Math.abs(normal.getX(index)) > 0.5 ? 0 : Math.abs(normal.getY(index)) > 0.5 ? 1 : 2;
    let [u, v] = faceAxes[face];
    if (grain && dimensions[u] > dimensions[v]) [u, v] = [v, u];
    uv.setXY(index, position[axes[u]](index) / (grain ? 0.75 : 3.1) + offset[u],
      position[axes[v]](index) / (grain ? 3.3 : 3.1) + offset[v]);
  }
}

function tavernSign() {
  return paintedTexture(360, 160, (ctx, width, height) => {
    ctx.fillStyle = "#412f2a";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#b58b50";
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, width - 18, height - 18);
    ctx.fillStyle = "#e0b676";
    ctx.beginPath();
    ctx.moveTo(105, 58);
    ctx.quadraticCurveTo(147, 19, 216, 49);
    ctx.lineTo(244, 31);
    ctx.lineTo(237, 56);
    ctx.lineTo(246, 70);
    ctx.lineTo(212, 59);
    ctx.quadraticCurveTo(155, 93, 105, 58);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(128, 62);
    ctx.quadraticCurveTo(105, 80, 74, 75);
    ctx.moveTo(125, 65);
    ctx.quadraticCurveTo(108, 91, 84, 87);
    ctx.stroke();
    ctx.fillStyle = "#412f2a";
    ctx.beginPath();
    ctx.arc(132, 52, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e7c795";
    ctx.font = "bold 29px Georgia";
    ctx.textAlign = "center";
    ctx.fillText("БОЛЬШОЙ СОМ", width / 2, 126);
  });
}

function seaChart() {
  return paintedTexture(256, 176, (ctx, width, height) => {
    ctx.fillStyle = "#c7b796";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#716b57";
    ctx.lineWidth = 1.3;
    ctx.strokeRect(9, 9, width - 18, height - 18);
    ctx.globalAlpha = 0.4;
    for (let x = 28; x < width - 15; x += 22) { ctx.beginPath(); ctx.moveTo(x, 14); ctx.lineTo(x, height - 14); ctx.stroke(); }
    for (let y = 24; y < height - 17; y += 22) { ctx.beginPath(); ctx.moveTo(14, y); ctx.lineTo(width - 14, y); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#777e66";
    ctx.strokeStyle = "#4e5949";
    for (const coast of [[[23, 23], [75, 22], [67, 36], [78, 57], [49, 68], [41, 91], [23, 98]],
      [[153, 37], [183, 27], [202, 47], [195, 65], [179, 63], [163, 79], [146, 63]],
      [[58, 132], [77, 112], [99, 119], [97, 139], [80, 147]],
      [[128, 91], [137, 82], [149, 94], [144, 104]]]) {
      ctx.beginPath();
      ctx.moveTo(...coast[0]);
      coast.slice(1).forEach((point) => ctx.lineTo(...point));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = "#875c53";
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(64, 79);
    ctx.bezierCurveTo(97, 96, 131, 131, 171, 72);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "#494d42";
    ctx.beginPath();
    ctx.moveTo(206, 101); ctx.lineTo(206, 151);
    ctx.moveTo(187, 126); ctx.lineTo(225, 126);
    ctx.moveTo(201, 112); ctx.lineTo(206, 101); ctx.lineTo(211, 112);
    ctx.stroke();
  });
}

function buildInterior() {
  const room = new Group();
  const random = randomGenerator();
  const textureRandom = randomGenerator();
  const grain = woodGrain(random);
  const limewash = plasterTexture(textureRandom);
  grain.wrapS = grain.wrapT = RepeatWrapping;
  limewash.wrapS = limewash.wrapT = RepeatWrapping;
  const sign = tavernSign();
  const chart = seaChart();
  const shadow = paintedTexture(96, 96, (ctx) => {
    const fade = ctx.createRadialGradient(48, 48, 3, 48, 48, 47);
    fade.addColorStop(0, "rgba(19,12,11,.75)");
    fade.addColorStop(0.57, "rgba(19,12,11,.49)");
    fade.addColorStop(1, "rgba(19,12,11,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 96, 96);
  });
  const wood = (color) => new MeshStandardMaterial({ color, map: grain, roughness: 0.92 });
  const matte = (color) => new MeshStandardMaterial({ color, roughness: 0.89 });
  const boards = ["#86674c", "#8d6c4f", "#806148", "#916f53", "#84674e", "#937355"].map(wood);
  const timber = wood("#4d392d");
  const ceiling = wood("#604936");
  const edge = wood("#a68357");
  const dark = wood("#513b2e");
  const furniture = wood("#79563b");
  const wall = new MeshStandardMaterial({ color: "#e5cfac", map: limewash, roughness: 0.97 });
  const wallBoards = ["#3d514c", "#40554e", "#455a53"].map(wood);
  const cloth = matte("#663936");
  const shutter = wood("#44625c");
  const base = matte("#302a27");
  const iron = matte("#3d3c3d");
  const brass = matte("#ab8d60");
  const ceramic = matte("#b7aa8a");
  const skins = [matte("#547067"), matte("#9a6445"), matte("#6e423c")];
  const flame = new MeshBasicMaterial({ color: "#ffd68c", toneMapped: false });
  const backdrop = new MeshBasicMaterial({ color: "#cc9168", side: BackSide, toneMapped: false });
  const plaque = new MeshStandardMaterial({ map: sign, roughness: 0.92 });
  const chartMaterial = new MeshStandardMaterial({ map: chart, roughness: 0.96 });
  const rug = matte("#455953");
  const rugTrim = matte("#a98c62");
  const contact = new MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, side: DoubleSide });
  const batches = new Map();
  const wallBatches = new Map();
  let targetBatches = batches;
  const vertical = new Vector3(0, 1, 0);

  function add(geometry, material, x, y, z) {
    geometry.translate(x, y, z);
    if (geometry.index) {
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      geometry = expanded;
    }
    if (!targetBatches.has(material)) targetBatches.set(material, []);
    targetBatches.get(material).push(geometry);
  }

  function box(material, x, y, z, w, h, d, yaw = 0) {
    const geometry = new BoxGeometry(w, h, d);
    if (material.map === grain) surfaceUvs(geometry, [w, h, d], true, [textureRandom(), textureRandom(), textureRandom()]);
    if (material.map === limewash) surfaceUvs(geometry, [w, h, d], false, [x / 3.1, y / 3.1, z / 3.1]);
    add(geometry.rotateY(yaw), material, x, y, z);
  }

  function cylinder(material, x, y, z, top, bottom, height, sides = 12) {
    add(new CylinderGeometry(top, bottom, height, sides), material, x, y, z);
  }

  function beam(material, start, end, width) {
    const a = new Vector3(...start);
    const b = new Vector3(...end);
    const line = b.clone().sub(a);
    const rotation = new Quaternion().setFromUnitVectors(vertical, line.clone().normalize());
    const center = a.lerp(b, 0.5);
    add(new BoxGeometry(width, line.length(), width).applyQuaternion(rotation), material, ...center.toArray());
  }

  function plane(material, x, y, z, w, h, yaw = 0) {
    add(new PlaneGeometry(w, h).rotateY(yaw), material, x, y, z);
  }

  function shade(x, z, width, length) {
    add(new PlaneGeometry(width, length).rotateX(-Math.PI / 2), contact, x, 0.027, z);
  }

  function lamp(x, y, z, power, radius, color = "#ffc086") {
    const light = new PointLight(color, power, radius, 2);
    light.position.set(x, y, z);
    room.add(light);
  }

  function lantern(x, y, z, hanging = false) {
    if (hanging) box(iron, x, y + 0.29, z, 0.023, 0.44, 0.023);
    cylinder(iron, x, y - 0.15, z, 0.14, 0.17, 0.065, 6);
    cylinder(iron, x, y + 0.13, z, 0.085, 0.16, 0.105, 6);
    cylinder(flame, x, y - 0.008, z, 0.098, 0.108, 0.23, 6);
    for (const [dx, dz] of [[0.116, 0], [-0.116, 0], [0, 0.116], [0, -0.116]]) {
      box(iron, x + dx, y, z + dz, 0.025, 0.28, 0.025);
    }
  }

  function barrel(x, z, scale = 1, floor = 0) {
    const profile = [[0, 0], [0.27, 0], [0.33, 0.13], [0.36, 0.38],
      [0.34, 0.65], [0.28, 0.78], [0, 0.78]].map(([r, y]) => new Vector2(r * scale, y * scale));
    add(new LatheGeometry(profile, 12), furniture, x, floor, z);
    for (const [height, radius] of [[0.13, 0.335], [0.66, 0.34]]) {
      add(new TorusGeometry(radius * scale, 0.025 * scale, 5, 12).rotateX(Math.PI / 2), iron, x, floor + height * scale, z);
    }
    cylinder(edge, x, floor + 0.78 * scale, z, 0.255 * scale, 0.255 * scale, 0.026 * scale);
  }

  function bottle(x, y, z, color, scale = 1) {
    cylinder(color, x, y + 0.12 * scale, z, 0.072 * scale, 0.077 * scale, 0.24 * scale, 8);
    cylinder(color, x, y + 0.29 * scale, z, 0.029 * scale, 0.072 * scale, 0.1 * scale, 8);
    cylinder(brass, x, y + 0.36 * scale, z, 0.031 * scale, 0.03 * scale, 0.045 * scale, 8);
  }

  function mug(x, y, z) {
    cylinder(ceramic, x, y + 0.065, z, 0.062, 0.054, 0.13, 8);
    cylinder(dark, x, y + 0.131, z, 0.043, 0.043, 0.006, 8);
    add(new TorusGeometry(0.035, 0.013, 5, 8), ceramic, x + 0.068, y + 0.068, z);
  }

  function table(x, z, round = false) {
    shade(x, z, 3.2, 2.5);
    if (round) {
      cylinder(edge, x, 0.94, z, 0.79, 0.79, 0.12);
      cylinder(timber, x, 0.48, z, 0.155, 0.22, 0.88, 8);
      cylinder(timber, x, 0.08, z, 0.43, 0.45, 0.12, 8);
    } else {
      for (let row = 0; row < 5; row++) box(boards[row], x, 0.94, z + (row - 2) * 0.218, 1.95, 0.11, 0.213);
      for (const dx of [-0.75, 0.75]) {
        for (const dz of [-0.39, 0.39]) box(timber, x + dx, 0.45, z + dz, 0.13, 0.91, 0.13);
      }
    }
    for (const direction of [-1, 1]) {
      if (round) {
        for (const dx of [-0.6, 0.6]) {
          cylinder(edge, x + dx, 0.47, z + direction * 1.02, 0.24, 0.24, 0.09, 10);
          cylinder(timber, x + dx, 0.22, z + direction * 1.02, 0.09, 0.14, 0.44, 7);
        }
      } else {
        box(furniture, x, 0.48, z + direction * 0.96, 1.74, 0.09, 0.35);
        for (const dx of [-0.64, 0.64]) box(timber, x + dx, 0.23, z + direction * 0.96, 0.15, 0.46, 0.25);
      }
    }
    mug(x - 0.33, 1.0, z + 0.23);
    mug(x + 0.41, 1.0, z - 0.26);
    cylinder(cloth, x + 0.03, 1.02, z - 0.04, 0.13, 0.15, 0.05, 12);
    cylinder(brass, x + 0.03, 1.12, z - 0.04, 0.035, 0.039, 0.18, 7);
    cylinder(flame, x + 0.03, 1.225, z - 0.04, 0.012, 0.022, 0.043, 6);
  }

  // The floor is fully built. The front and left wall are cut away so the entire hall can be read at a glance.
  box(base, 0, -0.245, 0, 13.08, 0.44, 10.82);
  for (let row = 0; row < 25; row++) {
    const x = (row - 12) * 0.518;
    let start = -5.35;
    while (start < 5.32) {
      const end = Math.min(start + 2.1 + random() * 1.95, 5.36);
      box(boards[Math.floor(random() * boards.length)], x, -0.055, (start + end) / 2, 0.502, 0.11, end - start - 0.018);
      start = end;
    }
  }
  box(timber, 0, -0.075, 5.37, 13.02, 0.19, 0.13);
  box(timber, -6.48, -0.075, 0, 0.13, 0.19, 10.8);

  const back = -5.35;
  const side = 6.42;
  const windowBottom = 1.35;
  const windowTop = 2.7;

  function wallRun(length, openings, place) {
    const seams = [...new Set([0, 0.27, 0.54, 0.81, 1.08, windowBottom, windowTop, 3.68,
      ...openings.flatMap(({ bottom, top }) => [bottom, top])])].sort((a, b) => a - b);
    function section(bottom, top, material, depth) {
      const y = (bottom + top) / 2;
      const holes = openings.filter((hole) => y > hole.bottom && y < hole.top);
      let start = -length / 2;
      for (const { at, width } of [...holes, { at: length / 2, width: 0 }]) {
        const end = at - width / 2;
        if (end > start) place(material, (start + end) / 2, y, end - start, top - bottom, depth);
        start = at + width / 2;
      }
    }
    for (let row = 0; row < seams.length - 1; row++) {
      const bottom = seams[row];
      section(bottom, seams[row + 1], bottom < 1.08 ? wallBoards[row % wallBoards.length] : wall, 0.21);
    }
    section(0.02, 0.13, timber, 0.28);
    section(1.02, 1.12, timber, 0.28);
    section(3.51, 3.69, timber, 0.26);
  }

  function openWindow(at, place) {
    const middle = (windowBottom + windowTop) / 2;
    for (const y of [windowBottom, windowTop]) place(edge, at, y, 1.62, 0.11, 0.32);
    for (const direction of [-1, 1]) {
      place(timber, at + direction * 0.73, middle, 0.12, 1.35, 0.31);
      place(shutter, at + direction * 1.04, middle, 0.47, 1.21, 0.13, direction * 0.24);
      for (const offset of [-0.37, 0.39]) place(iron, at + direction * 1.01, middle + offset, 0.3, 0.045, 0.17, direction * 0.24);
    }
  }

  const rearWindows = [-4.7, -2.45, 4.63];
  const rightWindows = [-2.75, 2.95];
  const windowOpening = (at) => ({ at, width: 1.43, bottom: windowBottom, top: windowTop });
  targetBatches = wallBatches;
  wallRun(13, [...rearWindows.map(windowOpening), { at: 0.9, width: 1.42, bottom: 0, top: 2.61 }]
    .sort((a, b) => a.at - b.at), (material, x, y, w, h, d) => box(material, x, y, back, w, h, d));
  wallRun(10.7, rightWindows.map(windowOpening), (material, z, y, w, h, d) => box(material, side, y, z, d, h, w));
  wallRun(10.96, [], (material, z, y, w, h, d) => box(material, -6.46, y, z, d, h, w));
  wallRun(13.08, [], (material, x, y, w, h, d) => box(material, x, y, 5.46, w, h, d));
  for (const x of rearWindows) {
    openWindow(x, (material, xx, y, w, h, d, yaw) => box(material, xx, y, back + 0.12, w, h, d, yaw));
  }
  for (const z of rightWindows) {
    openWindow(z, (material, zz, y, w, h, d, yaw) => box(material, side - 0.12, y, zz, d, h, w, yaw));
  }
  for (const x of [-6.36, -1.36, 2.23, 6.33]) box(timber, x, 1.82, back + 0.12, 0.23, 3.62, 0.32);
  for (const z of [-4.9, -1.45, 1.15, 5.15]) box(timber, side - 0.12, 1.83, z, 0.28, 3.65, 0.22);
  for (const z of [-5.13, -1.7, 1.72, 5.22]) box(timber, -6.31, 1.83, z, 0.27, 3.65, 0.21);
  for (const x of [-5.9, -2.4, 2.4, 5.9]) box(timber, x, 1.85, 5.34, 0.19, 3.7, 0.18);
  for (let x = -6.24; x < 6.45; x += 0.48) box(ceiling, x, 3.76, 0, 0.48, 0.18, 10.99);
  box(timber, -6.32, 2.1, 0.02, 0.105, 1.2, 1.69);
  plane(chartMaterial, -6.261, 2.1, 0.02, 1.54, 1.06, Math.PI / 2);
  for (const z of [-4.45, -2.12, 0.6, 3.85]) {
    const overRearWall = z === -4.45;
    box(timber, overRearWall ? 0 : 4.95, 3.68, z, overRearWall ? 13.13 : 3.1, 0.2, 0.23, -0.016);
    beam(timber, [5.3, 3.57, z], [6.25, 2.71, z], 0.16);
  }
  box(dark, 0.9, 1.31, back + 0.025, 1.43, 2.65, 0.24);
  for (let i = 0; i < 7; i++) box(boards[i % boards.length], 0.32 + i * 0.193, 1.25, back + 0.18, 0.183, 2.41, 0.13);
  for (const x of [0.13, 1.67]) box(timber, x, 1.34, back + 0.23, 0.14, 2.67, 0.28);
  box(timber, 0.9, 2.63, back + 0.23, 1.65, 0.22, 0.28);
  for (const y of [0.64, 1.94]) box(iron, 0.73, y, back + 0.26, 0.83, 0.063, 0.03);
  add(new TorusGeometry(0.08, 0.016, 6, 12), brass, 1.29, 1.25, back + 0.3);
  targetBatches = batches;

  // The stage and instruments remain visible in the tabletop view.
  box(dark, -3.28, 0.18, -3.74, 4.39, 0.36, 2.93);
  for (let i = 0; i < 13; i++) box(boards[i % boards.length], -5.3 + i * 0.334, 0.38, -3.74, 0.32, 0.055, 2.95);
  box(edge, -3.29, 0.29, -2.25, 4.41, 0.13, 0.16);
  box(furniture, -3.29, 0.12, -1.96, 1.52, 0.23, 0.45);
  targetBatches = wallBatches;
  for (const x of [-5.26, -1.39]) {
    for (let j = 0; j < 6; j++) box(cloth, x + (j - 2.5) * 0.09, 1.89, -4.93 + Math.sin(j * 2) * 0.05, 0.11, 2.82, 0.085);
  }
  box(timber, -3.32, 3.27, -4.9, 4.48, 0.1, 0.15);
  targetBatches = batches;
  cylinder(edge, -3.86, 0.86, -3.75, 0.25, 0.25, 0.11);
  cylinder(timber, -3.86, 0.61, -3.75, 0.1, 0.16, 0.38, 8);
  const lute = new Shape();
  lute.moveTo(0, 0);
  lute.bezierCurveTo(-0.56, 0.03, -0.39, 0.61, -0.12, 0.69);
  lute.quadraticCurveTo(0, 0.79, 0.12, 0.69);
  lute.bezierCurveTo(0.44, 0.53, 0.55, 0.06, 0, 0);
  add(new ShapeGeometry(lute, 9).rotateZ(-0.23), edge, -2.64, 0.42, -3.48);
  beam(dark, [-2.54, 1.04, -3.47], [-2.43, 1.57, -3.47], 0.074);
  plane(dark, -2.55, 0.83, -3.46, 0.135, 0.115);
  beam(iron, [-4.49, 0.41, -3.33], [-4.38, 1.42, -3.33], 0.045);
  box(furniture, -4.36, 1.43, -3.33, 0.42, 0.08, 0.25);

  // Long bar, bottle shelves, a rack for casks and a fish-shaped house sign.
  shade(4.43, -0.35, 3.35, 6.5);
  box(furniture, 4.58, 0.54, -0.4, 0.86, 1.08, 6.18);
  for (let z = -3.32; z < 2.6; z += 0.32) box(wallBoards[Math.floor(random() * wallBoards.length)], 4.12, 0.54, z, 0.08, 0.95, 0.3);
  for (const y of [0.17, 0.96]) box(timber, 4.04, y, -0.4, 0.11, 0.11, 6.22);
  box(edge, 4.57, 1.13, -0.39, 1.14, 0.14, 6.35);
  for (const z of [-2.82, -1.46, -0.14, 1.24, 2.34]) {
    cylinder(edge, 3.63, 0.67, z, 0.25, 0.24, 0.105);
    cylinder(timber, 3.63, 0.32, z, 0.09, 0.14, 0.66, 7);
  }
  targetBatches = wallBatches;
  for (const y of [0.8, 1.48, 2.14]) {
    box(timber, 6.02, y, -0.31, 0.54, 0.08, 2.6);
    for (let i = 0; i < 10; i++) {
      if (random() > 0.17) bottle(5.87 + random() * 0.18, y + 0.04, -1.45 + i * 0.25, skins[i % skins.length], 0.72 + random() * 0.35);
    }
  }
  plane(plaque, 6.204, 2.98, -0.34, 2.15, 0.96, -Math.PI / 2);
  box(edge, 6.28, 2.98, -0.34, 0.13, 1.04, 2.28);
  targetBatches = batches;
  for (const [x, z, scale, floor] of [[5.74, -4.62, 1.18, 0], [4.9, -4.73, 1.06, 0],
    [5.56, -4.67, 0.78, 0.89], [5.71, 4.61, 1.18, 0], [-5.72, -1.18, 1, 0]]) barrel(x, z, scale, floor);
  for (const z of [-2.63, -0.78, 0.31, 1.37]) mug(4.21, 1.21, z);
  bottle(4.83, 1.21, 1.39, skins[0]);

  box(rug, 0.67, 0.009, -1.58, 2.84, 0.018, 2.37);
  for (const x of [-0.66, 2]) box(rugTrim, x, 0.021, -1.58, 0.057, 0.006, 2.19);
  for (const z of [-2.66, -0.5]) box(rugTrim, 0.67, 0.021, z, 2.7, 0.006, 0.057);
  for (const [x, z] of [[-5.75, -0.38], [5.9, 4.05]]) {
    box(edge, x, 0.29, z, 0.6, 0.58, 0.56);
    for (const dx of [-0.24, 0.24]) box(timber, x + dx, 0.29, z + 0.29, 0.07, 0.55, 0.038);
    beam(timber, [x - 0.24, 0.08, z + 0.29], [x + 0.24, 0.49, z + 0.29], 0.045);
  }
  table(-3.04, 0.22);
  table(0.67, -1.62, true);
  table(-2.69, 3.42, true);
  table(1.06, 2.71);

  targetBatches = wallBatches;
  for (const [x, y, z] of [[-3.55, 2.99, -2.68], [0.71, 2.99, 0.57], [-2.9, 2.99, 3.82], [4.63, 2.9, 0.56]]) {
    lantern(x, y, z, true);
    lamp(x, y - 0.2, z, 21, 5.5);
  }
  lamp(-3.1, 2.4, -3.85, 20, 5.5, "#ffc58e");
  lamp(5.75, 2.25, -0.4, 23, 5.5, "#ffd3a1");
  lamp(-3.7, 2.43, -4.79, 12, 5.5, "#f3bb95");
  lamp(5.62, 2.35, 2.95, 13, 4.5, "#dfc4af");

  const shell = new Group();
  shell.visible = false;
  // One exterior wraps both window walls, so the view shifts as the camera moves.
  const panorama = new Mesh(new CylinderGeometry(16, 16, 21, 48, 1, true, -0.48, 5.08), backdrop);
  panorama.position.y = 1.72;
  shell.add(panorama);
  for (const [target, geometryBatches] of [[room, batches], [shell, wallBatches]]) {
    for (const [material, geometries] of geometryBatches) {
      const merged = mergeGeometries(geometries);
      geometries.forEach((geometry) => geometry.dispose());
      target.add(new Mesh(merged, material));
    }
  }
  for (const z of [-2.68, 0.57, 3.82]) {
    const beam = new Mesh(new BoxGeometry(12.9, 0.25, 0.24), timber);
    beam.position.set(0, 3.59, z);
    shell.add(beam);
  }
  const rim = new Group();
  for (const [x, z, width, depth] of [[0, back, 13.04, 0.24], [side, 0, 0.24, 10.74]]) {
    const segment = new Mesh(new BoxGeometry(width, 0.24, depth), timber);
    segment.position.set(x, 0.096, z);
    rim.add(segment);
  }
  room.add(shell, rim);
  return {
    room,
    shell,
    rim,
    backdrop,
    dispose() {
      disposeProp(room);
      for (const texture of [grain, limewash, sign, chart, shadow]) texture.dispose();
    },
  };
}

function makeActor(color, own) {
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

function disposeProp(prop, disposeTextures = false) {
  const materials = new Set();
  prop.traverse((object) => {
    if (!object.isMesh) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) materials.add(material);
  });
  if (disposeTextures) {
    const textures = new Set();
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
    }
    textures.forEach((texture) => {
      texture.dispose();
      texture.source.data?.close?.();
    });
  }
  materials.forEach((material) => material.dispose());
}

async function loadPlayerAvatar(signal) {
  const { loadIslandGltf } = await import("./islandGltf.js");
  if (signal.aborted) return null;
  const model = await loadIslandGltf(avatarUrl, signal);
  if (!model) return null;
  // The supplied scene includes several objects outside the character hierarchy.
  const character = model.scene.getObjectByName("mccree");
  const smoke = character?.getObjectByName("mccree_18");
  if (smoke) {
    smoke.removeFromParent();
    disposeProp(smoke);
  }
  const avatar = new Group();
  if (character) avatar.attach(character);
  disposeProp(model.scene);
  if (!character || signal.aborted) {
    disposeProp(avatar);
    return null;
  }

  const bounds = new Box3().setFromObject(avatar, true);
  const center = bounds.getCenter(new Vector3());
  const height = bounds.max.y - bounds.min.y;
  if (!(height > 0)) {
    disposeProp(avatar);
    return null;
  }
  const scale = 1.76 / height;
  avatar.scale.setScalar(scale);
  avatar.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  return avatar;
}

export function createTavernInterior(host, { immersive, harbor, viewpoints, onUnavailable, onInteract, onProject }) {
  const movement = stageMovement(harbor);
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  const scene = new Scene();
  scene.background = new Color(harbor ? "#416471" : "#20191a");
  if (harbor) scene.fog = new Fog(scene.background, 34, 63);
  scene.add(new HemisphereLight(harbor ? "#dae7df" : "#e8dccf", harbor ? "#5f6e70" : "#7d6b58", 1.44));
  const light = new DirectionalLight("#f4d1aa", harbor ? 1.65 : 1.22);
  light.position.set(-5, 8, 7);
  scene.add(light);
  const interior = harbor ? buildHarbor() : buildInterior();
  scene.add(interior.room);

  const camera = new PerspectiveCamera(44, 1, 0.09, harbor ? 112 : 80);
  const home = harbor ? new Vector3(25, 34, 35) : new Vector3(-9.2, 10.7, 12.6);
  const target = harbor ? new Vector3(-1.8, 0, 2.6) : new Vector3(0, 0.69, -0.23);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", harbor ? "Трёхмерный вид гавани Мирана" : "Трёхмерный вид таверны «Большой Сом»");
  host.append(canvas);
  const controls = new OrbitControls(camera, canvas);
  if (immersive) canvas.tabIndex = 0;
  controls.enablePan = false;
  controls.minDistance = harbor ? 15 : 8;
  controls.maxDistance = harbor ? 66 : 22;
  controls.minPolarAngle = 0.65;
  controls.maxPolarAngle = 1.29;
  controls.minAzimuthAngle = harbor ? -0.55 : -1.08;
  controls.maxAzimuthAngle = harbor ? 1.34 : 0.31;
  controls.rotateSpeed = 0.55;
  camera.position.copy(home);
  controls.target.copy(target);
  controls.update();
  controls.saveState();

  const actors = new Group();
  scene.add(actors);
  const initialView = viewpoints[0];
  const inside = new Vector3(...initialView.position);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const aim = new Vector3();
  const projected = new Vector3();
  const pointer = new Vector2();
  const raycaster = new Raycaster();
  const sightRay = new Raycaster();
  const sightDirection = new Vector3();
  const floorPoints = viewpoints.map(({ id, position, marker }) => {
    const [x, z] = marker ?? [position[0], position[2]];
    return { id, anchor: new Vector3(x, 0.075, z), position };
  });
  const palette = ["#437a75", "#7b493d", "#6b537b", "#6b7744", "#3c607c", "#854e61", "#726647", "#506658"];
  const assetRequest = new AbortController();
  const mooredShips = new Group();
  if (harbor) interior.room.add(mooredShips);
  let chef = null;
  let ownActor = null;
  let avatar = null;
  let actorKey = "";
  let inHall = immersive;
  let yaw = initialView.yaw;
  let pitch = initialView.pitch;
  let travelFrame = 0;
  let actorFrame = 0;
  let lastWalkTime = 0;
  const motions = new Map();
  let gesture = null;

  function stopWalking() {
    cancelAnimationFrame(actorFrame);
    actorFrame = 0;
    lastWalkTime = 0;
    motions.clear();
  }

  function animateActors(time) {
    const delta = lastWalkTime ? Math.min(0.06, (time - lastWalkTime) / 1000) : 0;
    lastWalkTime = time;
    for (const [actor, motion] of motions) {
      let stride = delta * 3.55;
      while (stride > 0 && motion.index < motion.points.length) {
        const point = motion.points[motion.index];
        const dx = point.x - actor.position.x;
        const dz = point.z - actor.position.z;
        const distance = Math.hypot(dx, dz);
        if (distance > 0.001) actor.rotation.y = Math.atan2(dx, dz);
        if (distance <= stride) {
          actor.position.x = point.x;
          actor.position.z = point.z;
          stride -= distance;
          motion.distance += distance;
          motion.index++;
        } else {
          actor.position.x += dx / distance * stride;
          actor.position.z += dz / distance * stride;
          motion.distance += stride;
          stride = 0;
        }
      }
      if (motion.index === motion.points.length || reducedMotion.matches) {
        const last = motion.points.at(-1);
        actor.position.set(last.x, 0, last.z);
        actor.rotation.z = 0;
        motions.delete(actor);
      } else {
        actor.position.y = Math.abs(Math.sin(motion.distance * 9)) * 0.032;
        actor.rotation.z = Math.sin(motion.distance * 9) * 0.025;
      }
    }
    if (motions.size) actorFrame = requestAnimationFrame(animateActors);
    else stopWalking();
    draw();
  }

  function walkTo(actor, position) {
    const goal = actor.userData.goal;
    if (goal.x === position.x && goal.z === position.z) return false;
    actor.userData.goal = position;
    const path = movement.route(actor.position, position);
    if (reducedMotion.matches || !path) {
      actor.position.set(position.x, 0, position.z);
      actor.rotation.z = 0;
      motions.delete(actor);
      return true;
    }
    motions.set(actor, { points: path, index: 0, distance: 0 });
    if (!actorFrame) actorFrame = requestAnimationFrame(animateActors);
    return true;
  }

  function moveLook(dx, dy) {
    yaw -= dx * 0.005;
    pitch = Math.max(-0.85, Math.min(0.45, pitch + dy * 0.005));
    applyInsideView();
    draw();
  }

  function applyInsideView() {
    camera.position.copy(inside);
    if (camera.aspect < 0.75) camera.position.z += 0.35;
    aim.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(aim.add(camera.position));
  }

  function stopTravel() {
    cancelAnimationFrame(travelFrame);
    travelFrame = 0;
  }

  function moveToViewpoint(viewpoint) {
    if (!inHall) return;
    stopTravel();
    const destination = new Vector3(...viewpoint.position);
    if (reducedMotion.matches) {
      inside.copy(destination);
      yaw = viewpoint.yaw;
      pitch = viewpoint.pitch;
      applyInsideView();
      draw();
      return;
    }
    const origin = inside.clone();
    const path = new CurvePath();
    const points = harbor
      ? [origin, ...harborCameraRoute(origin, viewpoint.id).map((position) => new Vector3(...position))]
      : [origin, destination];
    for (let index = 1; index < points.length; index++) {
      path.add(new LineCurve3(points[index - 1], points[index]));
    }
    const startYaw = yaw;
    const startPitch = pitch;
    const yawDelta = Math.atan2(Math.sin(viewpoint.yaw - yaw), Math.cos(viewpoint.yaw - yaw));
    const duration = harbor ? Math.max(560, Math.min(2400, path.getLength() * 86)) : 560;
    let started;
    function advance(time) {
      started ??= time;
      const progress = Math.min(1, (time - started) / duration);
      const eased = progress * progress * (3 - 2 * progress);
      path.getPoint(eased, inside);
      yaw = startYaw + yawDelta * eased;
      pitch = startPitch + (viewpoint.pitch - startPitch) * eased;
      applyInsideView();
      travelFrame = progress < 1 ? requestAnimationFrame(advance) : 0;
      draw();
    }
    travelFrame = requestAnimationFrame(advance);
  }

  function projectProp(id, object, verticalOffset) {
    projected.copy(object.position);
    projected.y += verticalOffset;
    projected.project(camera);
    return [id, (projected.x + 1) * 50, (1 - projected.y) * 50,
      Math.abs(projected.x) < 0.939 && Math.abs(projected.y) < 0.9 && Math.abs(projected.z) < 1];
  }

  function projectWaypoints() {
    const obstacles = interior.room.children.filter((object) => object.visible && !object.material?.transparent);
    const edgeCount = { left: 0, right: 0 };
    return floorPoints.map(({ id, anchor, position }) => {
      projected.copy(anchor).project(camera);
      const inFrame = Math.abs(projected.x) < 0.93 && Math.abs(projected.y) < 0.88 && Math.abs(projected.z) < 1;
      const nearby = inHall && Math.hypot(inside.x - position[0], inside.z - position[2]) < 0.8;
      if (nearby || travelFrame) return [id, 0, 0, false, ""];
      if (inFrame) {
        sightDirection.subVectors(anchor, camera.position);
        sightRay.far = sightDirection.length() - 0.06;
        sightRay.set(camera.position, sightDirection.normalize());
        if (sightRay.intersectObjects(obstacles, true).length === 0) {
          return [id, (projected.x + 1) * 50, (1 - projected.y) * 50, true, ""];
        }
      }
      if (!inHall) return [id, 0, 0, false, ""];
      const azimuth = Math.atan2(anchor.x - inside.x, inside.z - anchor.z) - yaw;
      const side = Math.atan2(Math.sin(azimuth), Math.cos(azimuth)) < 0 ? "left" : "right";
      return [id, side === "left" ? 0 : 100, 44 + edgeCount[side]++ * 9, true, side];
    });
  }

  function draw() {
    renderer.render(scene, camera);
    if (immersive) {
      const positions = actors.children.map((actor) =>
        projectProp(actor.userData.playerId, actor, actor === ownActor && avatar ? 1.83 : 1.48));
      onProject(positions, projectWaypoints());
    }
  }

  function fit() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    const overviewFov = Math.min(harbor ? 103 : 95, Math.max(44, Math.atan(Math.tan(Math.PI / 6) / camera.aspect) * 360 / Math.PI));
    camera.fov = inHall ? (camera.aspect < 0.75 ? 90 : Math.max(63, 85 - camera.aspect * 13)) : overviewFov;
    if (inHall) applyInsideView();
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 500 ? 1.25 : 1.5));
    renderer.setSize(width, height, false);
    draw();
  }

  function setCamera(insideHall) {
    stopTravel();
    inHall = insideHall;
    if (harbor) {
      scene.fog.near = insideHall ? 34 : 48;
      scene.fog.far = insideHall ? 63 : 86;
    }
    interior.shell.visible = insideHall;
    interior.rim.visible = !insideHall;
    controls.enabled = !insideHall;
    if (!insideHall) controls.reset();
    fit();
  }

  function pick(event) {
    if (!ownActor) return false;
    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
    raycaster.setFromCamera(pointer, camera);
    const [hit] = raycaster.intersectObject(ownActor, true);
    if (!hit) return false;
    const [obstacle] = raycaster.intersectObjects(interior.room.children.filter((object) => object.visible), true);
    return !obstacle || obstacle.distance >= hit.distance - 0.025;
  }

  function pointerDown(event) {
    if (event.button !== 0 || !event.isPrimary) {
      gesture = null;
      return;
    }
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, dragged: false };
    if (inHall) {
      if (travelFrame) {
        stopTravel();
        draw();
      }
      canvas.setPointerCapture(event.pointerId);
    }
  }

  function pointerMove(event) {
    if (!gesture) {
      if (event.pointerType === "mouse") canvas.classList.toggle("tavern-interactive", Boolean(pick(event)));
      return;
    }
    if (gesture.id !== event.pointerId) return;
    if (!gesture.dragged && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) <= 6) return;
    gesture.dragged = true;
    if (inHall) moveLook(event.clientX - gesture.x, event.clientY - gesture.y);
    gesture.x = event.clientX;
    gesture.y = event.clientY;
  }

  function pointerEnd(event) {
    if (gesture?.id !== event.pointerId) return;
    const tap = !gesture.dragged && event.type === "pointerup" &&
      Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) <= 6;
    gesture = null;
    if (tap && pick(event)) onInteract("character");
  }

  function clearHover() { canvas.classList.remove("tavern-interactive"); }

  function lookWithKey(event) {
    if (!inHall) return;
    const direction = { ArrowLeft: [22, 0], ArrowRight: [-22, 0], ArrowUp: [0, 22], ArrowDown: [0, -22] }[event.key];
    if (!direction) return;
    event.preventDefault();
    stopTravel();
    moveLook(...direction);
  }

  const listeners = { pointerdown: pointerDown, pointermove: pointerMove, pointerup: pointerEnd,
    pointercancel: pointerEnd, pointerleave: clearHover, keydown: lookWithKey };
  if (immersive) {
    for (const [event, handler] of Object.entries(listeners)) canvas.addEventListener(event, handler);
    setCamera(true);
  }
  const contextLost = (event) => {
    event.preventDefault();
    stopTravel();
    stopWalking();
    onUnavailable();
  };
  canvas.addEventListener("webglcontextlost", contextLost);
  controls.addEventListener("change", draw);
  const resize = new ResizeObserver(fit);
  resize.observe(host);
  fit();
  const harborTexture = immersive && !harbor ? new TextureLoader().load(harborUrl, (texture) => {
    if (assetRequest.signal.aborted) return;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    interior.backdrop.color.set("#ffffff");
    interior.backdrop.map = texture;
    interior.backdrop.needsUpdate = true;
    if (inHall) draw();
  }) : null;

  function placeAvatar() {
    if (!ownActor || !avatar) return;
    disposeProp(ownActor);
    ownActor.clear();
    ownActor.add(avatar);
  }

  async function placeChef() {
    const { fitIslandModel, loadIslandGltf } = await import("./islandGltf.js");
    if (assetRequest.signal.aborted) return;
    const model = await loadIslandGltf(chefUrl, assetRequest.signal, { draco: true });
    if (!model) return;
    if (assetRequest.signal.aborted) {
      disposeProp(model.scene, true);
      return;
    }
    chef = new Group();
    chef.add(fitIslandModel(model.scene, { yaw: -Math.PI / 2, extent: 2.28, base: 0.02 }));
    // Fit between the counter and the wall while preserving the front silhouette.
    chef.scale.x = 0.55;
    chef.position.set(5.8, -0.1, -0.34);
    interior.room.add(chef);
    draw();
  }

  async function placeShip({ url, position: [x, z], length, yaw, waterline, title }) {
    const { loadIslandGltf } = await import("./islandGltf.js");
    if (assetRequest.signal.aborted) return;
    const model = await loadIslandGltf(url, assetRequest.signal, { draco: true });
    if (!model) return;
    if (assetRequest.signal.aborted) {
      disposeProp(model.scene, true);
      return;
    }
    const ship = new Group();
    ship.name = title;
    ship.add(model.scene);
    model.scene.traverse((object) => {
      if (!object.isMesh) return;
      for (const material of [object.material].flat()) {
        if (!material.isMeshStandardMaterial) continue;
        material.metalness = Math.min(material.metalness, 0.15);
        material.roughness = Math.max(material.roughness, 0.65);
      }
    });
    ship.rotation.y = yaw;
    const bounds = new Box3().setFromObject(ship, true);
    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const scale = length / Math.max(size.x, size.z);
    ship.scale.setScalar(scale);
    ship.position.set(x - center.x * scale, harborWaterHeight - waterline * scale, z - center.z * scale);
    mooredShips.add(ship);
    draw();
  }

  if (harbor) {
    void Promise.allSettled(harborShips.map(placeShip));
  } else {
    void placeChef().catch(() => {});
  }
  if (immersive) {
    void loadPlayerAvatar(assetRequest.signal).then((model) => {
      if (!model) return;
      if (assetRequest.signal.aborted) {
        disposeProp(model);
        return;
      }
      avatar = model;
      placeAvatar();
      draw();
    }).catch(() => {});
  }
  return {
    reset() { controls.reset(); },
    setCamera,
    moveToViewpoint,
    setActors(players, playerId) {
      if (!immersive) return;
      const key = players.map(({ id }) => id).join(",") + ":" + playerId;
      if (key === actorKey) {
        let moved = false;
        actors.children.forEach((actor, index) => {
          if (walkTo(actor, movement.position(players[index], index))) moved = true;
        });
        if (moved) draw();
        return;
      }
      actorKey = key;
      stopWalking();
      avatar?.removeFromParent();
      disposeProp(actors);
      actors.clear();
      ownActor = null;
      players.slice(0, palette.length).forEach((player, index) => {
        const { id } = player;
        const actor = makeActor(palette[index], id === playerId);
        actor.userData.playerId = id;
        const point = movement.position(player, index);
        actor.userData.goal = point;
        const { x, z } = point;
        actor.position.set(x, 0, z);
        actor.rotation.y = -0.22 * index;
        actors.add(actor);
        if (id === playerId) ownActor = actor;
      });
      placeAvatar();
      draw();
    },
    dispose() {
      stopTravel();
      stopWalking();
      resize.disconnect();
      controls.removeEventListener("change", draw);
      controls.dispose();
      canvas.removeEventListener("webglcontextlost", contextLost);
      if (immersive) for (const [event, handler] of Object.entries(listeners)) canvas.removeEventListener(event, handler);
      assetRequest.abort();
      if (harbor) {
        mooredShips.removeFromParent();
        disposeProp(mooredShips, true);
      }
      harborTexture?.dispose();
      if (chef) {
        chef.removeFromParent();
        disposeProp(chef, true);
      }
      if (avatar && !avatar.parent) disposeProp(avatar);
      disposeProp(actors);
      interior.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
