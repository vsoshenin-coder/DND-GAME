import {
  ACESFilmicToneMapping, Box3, BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry,
  DirectionalLight, DoubleSide, EdgesGeometry, Group, HemisphereLight, LatheGeometry,
  LineBasicMaterial, LineSegments, Mesh,
  IcosahedronGeometry, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  PointLight, Quaternion, Raycaster, RepeatWrapping, Scene, Shape, ShapeGeometry, SRGBColorSpace, TorusGeometry,
  Spherical, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import avatarUrl from "./assets/low_poly_mccree.glb?url";
import chefUrl from "./assets/harbor-chef.glb?url";
import { buildHarbor, harborWaterHeight } from "./harborInterior.js";
import { createHarborRenderPass, harborMotionLayer } from "./harborRenderPass.js";
import { harborShips } from "./harborShips.js";
import { makeActor } from "./stageActor.js";
import { stageMovement } from "./tavernMovement.js";
import { withPencilHatching } from "./pencilHatching.js";
import { createTavernScenery } from "./tavernScenery.js";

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

function foldedCurtain(side, width, top, length) {
  const cloth = new PlaneGeometry(1, 1, 22, 16);
  const points = cloth.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const across = points.getX(i) + 0.5;
    const down = 0.5 - points.getY(i);
    const gathering = Math.exp(-((down - 0.61) ** 2) / 0.035);
    const drapeWidth = width * (1 - 0.57 * gathering + 0.12 * down);
    const phase = across * 8 * Math.PI + Math.sin(down * 5 + side) * 0.45;
    const x = side * width * 0.47 * Math.sin(down * Math.PI) + (across - 0.5) * drapeWidth;
    const y = top - down * length + Math.cos(phase) * down ** 5 * width * 0.08;
    const z = Math.cos(phase) * width * 0.16 * (1 - 0.59 * gathering) + Math.sin(down * Math.PI) * width * 0.13;
    points.setXYZ(i, x, y, z);
  }
  cloth.computeVertexNormals();
  return cloth;
}

function ledgerPage() {
  return paintedTexture(224, 256, (ctx, width, height) => {
    ctx.fillStyle = "#dbbf8e";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#806550";
    ctx.lineWidth = 2;
    ctx.strokeRect(13, 14, width - 26, height - 28);
    ctx.fillStyle = "#554237";
    ctx.font = "italic 22px Georgia";
    ctx.fillText("Счёт", 25, 45);
    ctx.strokeStyle = "#886954";
    for (let row = 0; row < 7; row++) {
      const y = 66 + row * 22;
      ctx.beginPath();
      ctx.moveTo(27, y);
      ctx.lineTo(133 + Math.sin(row * 2.8) * 24, y);
      ctx.moveTo(169, y);
      ctx.lineTo(195 - row % 3 * 5, y);
      ctx.stroke();
    }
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
  const ledger = ledgerPage();
  const shadow = paintedTexture(96, 96, (ctx) => {
    const fade = ctx.createRadialGradient(48, 48, 3, 48, 48, 47);
    fade.addColorStop(0, "rgba(19,12,11,.75)");
    fade.addColorStop(0.57, "rgba(19,12,11,.49)");
    fade.addColorStop(1, "rgba(19,12,11,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 96, 96);
  });
  const wood = (color, hatching = 0.27) =>
    withPencilHatching(new MeshStandardMaterial({ color, map: grain, roughness: 0.98 }), hatching);
  const matte = (color, hatching = 0.21) =>
    withPencilHatching(new MeshStandardMaterial({ color, roughness: 0.95 }), hatching);
  const boards = ["#ad957d", "#b8a084", "#a38a73", "#b49a7e", "#a99278", "#b39b82"]
    .map((color) => wood(color, 0.145));
  const timber = wood("#6e5443");
  const edge = wood("#a18364");
  const dark = wood("#705646");
  const furniture = wood("#907055", 0.27);
  const wall = withPencilHatching(new MeshStandardMaterial({
    color: "#d8c6ad", map: limewash, roughness: 0.99,
  }), 0.11);
  const wallBoards = ["#5d6a5e", "#627164", "#69776a"].map((color) => wood(color, 0.16));
  const cloth = matte("#824f46", 0.25);
  const stageCurtain = matte("#70433d", 0.27);
  stageCurtain.side = DoubleSide;
  const windowCurtain = matte("#c0aa82", 0.17);
  windowCurtain.side = DoubleSide;
  const shutter = wood("#627566");
  const base = matte("#695243", 0.16);
  const iron = matte("#3d3c3d");
  const brass = matte("#ab8d60");
  const ceramic = matte("#b7aa8a");
  const crockery = matte("#806858", 0.28);
  const bread = matte("#c49859", 0.19);
  const flour = matte("#e0c290", 0.10);
  const linen = matte("#a0775d", 0.23);
  const bookLeather = matte("#604738", 0.23);
  const skins = [matte("#547067"), matte("#9a6445"), matte("#6e423c")];
  const flame = new MeshBasicMaterial({ color: "#ffd68c", toneMapped: false });
  const plaque = new MeshStandardMaterial({ map: sign, roughness: 0.92 });
  const chartMaterial = new MeshStandardMaterial({ map: chart, roughness: 0.96 });
  const ledgerMaterial = new MeshStandardMaterial({ map: ledger, roughness: 0.96 });
  const rug = matte("#76695d");
  const rugTrim = matte("#be9d73");
  const contact = new MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, side: DoubleSide });
  const outline = new LineBasicMaterial({ color: "#45352d", transparent: true, opacity: 0.38, depthWrite: false });
  const outlineBatches = new Map();
  const undecorated = new Set([wall, contact, chartMaterial, ledgerMaterial,
    plaque, flame, stageCurtain, windowCurtain, ...wallBoards]);
  const batches = new Map();
  const farWallBatches = new Map();
  const shutters = [];
  let targetBatches = batches;
  const vertical = new Vector3(0, 1, 0);

  function add(geometry, material, x, y, z) {
    geometry.translate(x, y, z);
    if (!undecorated.has(material)) {
      const edges = new EdgesGeometry(geometry, 32);
      if (edges.attributes.position.count) {
        if (!outlineBatches.has(targetBatches)) outlineBatches.set(targetBatches, []);
        outlineBatches.get(targetBatches).push(edges);
      } else {
        edges.dispose();
      }
    }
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

  function pitcher(x, y, z, color = crockery, scale = 1, yaw = 0) {
    const profile = [[0, 0], [0.105, 0], [0.15, 0.035], [0.172, 0.13], [0.148, 0.24],
      [0.086, 0.29], [0.073, 0.34], [0.092, 0.37], [0.079, 0.378], [0.065, 0.335]]
      .map(([r, height]) => new Vector2(r, height));
    const handle = new CatmullRomCurve3([[0.08, 0.32], [0.201, 0.319], [0.22, 0.244], [0.147, 0.157]]
      .map(([dx, dy]) => new Vector3(dx, dy, 0)));
    add(new LatheGeometry(profile, 20).scale(scale, scale, scale), color, x, y, z);
    add(new TubeGeometry(handle, 13, 0.019, 6, false).scale(scale, scale, scale).rotateY(yaw), color, x, y, z);
  }

  function breadBoard(x, y, z, yaw) {
    box(furniture, x, y + 0.018, z, 0.45, 0.034, 0.29, yaw);
    const loaf = new IcosahedronGeometry(0.17, 1).scale(1.09, 0.49, 0.69).rotateY(yaw);
    add(loaf, bread, x, y + 0.084, z);
    for (const shift of [-0.06, 0.022, 0.088]) {
      box(flour, x + Math.cos(yaw) * shift, y + 0.155 - Math.abs(shift) * 0.13,
        z - Math.sin(yaw) * shift, 0.018, 0.006, 0.081, yaw + 0.22);
    }
  }

  function openLedger(x, y, z) {
    box(bookLeather, x, y + 0.019, z, 0.37, 0.038, 0.52, -0.15);
    box(ceramic, x, y + 0.043, z, 0.342, 0.022, 0.49, -0.15);
    add(new PlaneGeometry(0.324, 0.474).rotateX(-Math.PI / 2).rotateY(-0.15), ledgerMaterial, x, y + 0.055, z);
    const quill = new IcosahedronGeometry(0.1, 0).scale(1.48, 0.065, 0.23).rotateY(-0.58);
    add(quill, flour, x - 0.19, y + 0.032, z + 0.18);
    cylinder(iron, x + 0.245, y + 0.028, z - 0.116, 0.035, 0.044, 0.056, 8);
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
    const seams = [...new Set([0, 0.27, 0.54, 0.81, 1.08, 3.68,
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

  function openWindow(x, z, yaw) {
    function place(geometry, material, dx, dy, dz) {
      geometry.translate(dx, dy, dz).rotateY(yaw);
      add(geometry, material, x, 0, z);
    }
    const frame = (material, dx, dy, dz, w, h, d, turn = 0) =>
      place(new BoxGeometry(w, h, d).rotateY(turn), material, dx, dy, dz);
    const middle = (windowBottom + windowTop) / 2;
    frame(edge, 0, windowBottom, 0.10, 1.73, 0.12, 0.49);
    frame(timber, 0, windowTop, 0, 1.63, 0.13, 0.34);
    frame(edge, 0, middle, -0.055, 0.067, 1.35, 0.14);
    frame(edge, 0, middle + 0.125, -0.02, 1.42, 0.063, 0.12);
    place(new CylinderGeometry(0.025, 0.025, 1.9, 8).rotateZ(Math.PI / 2), iron, 0, windowTop + 0.21, 0.28);
    for (const direction of [-1, 1]) {
      frame(timber, direction * 0.731, middle, 0, 0.12, 1.35, 0.31);
      const hinge = new Group();
      hinge.position.set(x + direction * 0.712 * Math.cos(yaw), middle,
        z - direction * 0.712 * Math.sin(yaw));
      const panel = new Group();
      function part(material, px, py, pz, w, h, d) {
        const mesh = new Mesh(new BoxGeometry(w, h, d), material);
        mesh.position.set(px, py, pz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        panel.add(mesh);
      }
      part(shutter, -direction * 0.346, 0, -0.05, 0.692, 1.24, 0.075);
      for (const offset of [-0.37, 0.39]) {
        part(iron, -direction * 0.19, offset, 0, 0.29, 0.037, 0.025);
      }
      for (const offset of [0.19, 0.36, 0.53]) {
        part(wallBoards[0], -direction * offset, 0, -0.005, 0.016, 1.22, 0.022);
      }
      hinge.add(panel);
      room.add(hinge);
      shutters.push({ hinge, yaw, direction });
      place(new IcosahedronGeometry(0.042, 1), brass, direction * 0.96, windowTop + 0.21, 0.28);
      place(foldedCurtain(direction, 0.41, windowTop + 0.17, 1.59),
        windowCurtain, direction * 0.688, 0, 0.28);
      place(new TorusGeometry(0.081, 0.013, 6, 12).rotateX(Math.PI / 2), brass,
        direction * 0.87, windowTop + 0.17 - 0.61 * 1.59, 0.312);
    }
  }

  const rearWindows = [-4.7, -2.45, 4.63];
  const rightWindows = [-2.75, 2.95];
  const windowOpening = (at) => ({ at, width: 1.43, bottom: windowBottom, top: windowTop });
  targetBatches = farWallBatches;
  wallRun(13, [...rearWindows.map(windowOpening), { at: 0.9, width: 1.42, bottom: 0, top: 2.61 }]
    .sort((a, b) => a.at - b.at), (material, x, y, w, h, d) => box(material, x, y, back, w, h, d));
  wallRun(10.7, rightWindows.map(windowOpening), (material, z, y, w, h, d) => box(material, side, y, z, d, h, w));
  for (const x of rearWindows) openWindow(x, back + 0.135, 0);
  for (const z of rightWindows) openWindow(side - 0.135, z, -Math.PI / 2);
  pitcher(4.23, windowBottom + 0.06, back + 0.31, ceramic, 0.72, 0.8);
  pitcher(side - 0.33, windowBottom + 0.06, 3.38, skins[1], 0.62, -0.4);
  for (const x of [-6.36, -1.36, 2.23, 6.33]) box(timber, x, 1.82, back + 0.12, 0.23, 3.62, 0.32);
  for (const z of [-4.9, -1.45, 1.15, 5.15]) box(timber, side - 0.12, 1.83, z, 0.28, 3.65, 0.22);
  box(dark, 0.9, 1.31, back + 0.025, 1.43, 2.65, 0.24);
  for (let i = 0; i < 7; i++) box(boards[i % boards.length], 0.32 + i * 0.193, 1.25, back + 0.18, 0.183, 2.41, 0.13);
  for (const x of [0.13, 1.67]) box(timber, x, 1.34, back + 0.23, 0.14, 2.67, 0.28);
  box(timber, 0.9, 2.63, back + 0.23, 1.65, 0.22, 0.28);
  for (const y of [0.64, 1.94]) box(iron, 0.73, y, back + 0.26, 0.83, 0.063, 0.03);
  add(new TorusGeometry(0.08, 0.016, 6, 12), brass, 1.29, 1.25, back + 0.3);
  box(timber, 2.47, 2.27, back + 0.15, 1.14, 0.87, 0.09);
  plane(chartMaterial, 2.47, 2.27, back + 0.198, 1.04, 0.77);
  targetBatches = batches;

  // The stage and instruments remain visible in the tabletop view.
  box(dark, -3.28, 0.18, -3.74, 4.39, 0.36, 2.93);
  for (let i = 0; i < 13; i++) box(boards[i % boards.length], -5.3 + i * 0.334, 0.38, -3.74, 0.32, 0.055, 2.95);
  box(edge, -3.29, 0.29, -2.25, 4.41, 0.13, 0.16);
  box(furniture, -3.29, 0.12, -1.96, 1.52, 0.23, 0.45);
  targetBatches = farWallBatches;
  for (const direction of [-1, 1]) {
    const x = -3.32 + direction * 1.93;
    add(foldedCurtain(direction, 0.65, 3.25, 2.78), stageCurtain, x, 0, -4.76);
    add(new TorusGeometry(0.135, 0.021, 7, 14).rotateX(Math.PI / 2), brass,
      x + direction * 0.29, 1.554, -4.686);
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
  targetBatches = farWallBatches;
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
  pitcher(4.6, 1.2, 1.79, ceramic, 1.24, 1.4);
  openLedger(4.61, 1.2, 0.14);
  box(linen, 4.48, 1.208, -1.98, 0.56, 0.013, 0.33, -0.12);
  breadBoard(4.51, 1.215, -1.96, -0.22);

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
  pitcher(-3.42, 1, 0.19, skins[0], 1.08, 0.7);
  breadBoard(-2.65, 1, 0.3, -0.35);
  pitcher(0.89, 1, -1.49, ceramic, 0.97, 2.1);
  breadBoard(-2.88, 1, 3.32, 0.34);
  box(linen, 0.82, 1.005, 2.73, 0.64, 0.014, 0.87, 0.06);
  pitcher(0.71, 1.013, 2.66, skins[1], 1.18, 0.4);

  for (const [x, y, z] of [[-3.55, 2.99, -2.68], [0.71, 2.99, 0.57], [-2.9, 2.99, 3.82], [4.63, 2.9, 0.56]]) {
    lamp(x, y - 0.2, z, 9.5, 5.5);
  }
  lantern(5.85, 1.42, 4.46);
  lamp(5.85, 1.47, 4.46, 7, 2.8);
  lamp(-3.1, 2.4, -3.85, 12, 5.5, "#ffc58e");
  lamp(4.96, 2.55, -0.3, 10, 4.6, "#ffd3a1");
  lamp(5.85, 2.31, 3.02, 7, 4.5, "#e1cfc2");

  const scenery = createTavernScenery(randomGenerator(), {
    rear: rearWindows, side: rightWindows, back, right: side, bottom: windowBottom, top: windowTop,
  });
  room.add(scenery.group);
  for (const geometryBatches of [batches, farWallBatches]) {
    for (const [material, geometries] of geometryBatches) {
      const merged = mergeGeometries(geometries);
      geometries.forEach((geometry) => geometry.dispose());
      const mesh = new Mesh(merged, material);
      mesh.castShadow = material !== contact && material !== flame;
      mesh.receiveShadow = material !== contact;
      room.add(mesh);
    }
    const edges = outlineBatches.get(geometryBatches);
    if (edges?.length) {
      const strokes = new LineSegments(mergeGeometries(edges), outline);
      edges.forEach((geometry) => geometry.dispose());
      // Drawn contours should not affect clicks or occlude waypoint labels.
      strokes.raycast = () => {};
      room.add(strokes);
    }
  }
  const roofShade = new Mesh(new BoxGeometry(13.15, 0.18, 11.02),
    new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  roofShade.position.set(0, 3.76, 0);
  roofShade.castShadow = true;
  roofShade.raycast = () => {};
  room.add(roofShade);
  function setShutterAngle(amount) {
    for (const { hinge, yaw, direction } of shutters) hinge.rotation.y = yaw - direction * amount * 2.92;
  }
  setShutterAngle(1);
  return {
    room,
    scenery,
    setShutterAngle,
    dispose() {
      scenery.dispose();
      disposeProp(room);
      for (const texture of [grain, limewash, sign, chart, ledger, shadow]) texture.dispose();
    },
  };
}

function disposeProp(prop, disposeTextures = false) {
  const materials = new Set();
  prop.traverse((object) => {
    if (!object.isMesh && !object.isLineSegments) return;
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

export function createTavernInterior(host, { immersive, harbor, viewpoints, onUnavailable, onInteract, onProject, onHarborMotionChange }) {
  const movement = stageMovement(harbor);
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: harbor ? "high-performance" : "low-power" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  const scene = new Scene();
  scene.background = new Color("#e9ddc7");
  const ambient = new HemisphereLight("#f7ead8", "#93816f", harbor ? 1.72 : 1.58);
  scene.add(ambient);
  const light = new DirectionalLight("#f6e1c4", harbor ? 1.65 : 1.35);
  light.position.set(-5, 10, 7);
  scene.add(light);
  const shadowLight = harbor ? light : new DirectionalLight("#ffedce", 2.17);
  if (harbor) shadowLight.position.set(-14, 33, 12);
  else {
    shadowLight.position.set(-6.5, 11.6, -23.2);
    scene.add(shadowLight);
  }
  shadowLight.castShadow = true;
  const shadowSize = harbor ? 29 : 9.5;
  shadowLight.shadow.mapSize.set(1536, 1536);
  shadowLight.shadow.bias = -0.00015;
  shadowLight.shadow.normalBias = harbor ? 0.035 : 0.018;
  Object.assign(shadowLight.shadow.camera, {
    left: -shadowSize, right: shadowSize, top: shadowSize, bottom: -shadowSize, near: 0.5, far: harbor ? 76 : 44,
  });
  shadowLight.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const interior = harbor ? buildHarbor() : buildInterior();
  scene.add(interior.room);

  const camera = new PerspectiveCamera(44, 1, 0.09, harbor ? 112 : 80);
  const harborPass = harbor ? createHarborRenderPass(renderer, scene, camera) : null;
  if (harbor) {
    ambient.layers.enable(harborMotionLayer);
    light.layers.enable(harborMotionLayer);
    camera.layers.enable(harborMotionLayer);
  }
  const initialView = viewpoints[0];
  const target = new Vector3(...initialView.target);
  const home = new Vector3(...initialView.offset).add(target);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", `Диорама ${harbor ? "пирса Мирана" : "таверны «Большой Сом»"}. Перетащите для поворота, прокрутите для приближения.`);
  host.append(canvas);
  const controls = new OrbitControls(camera, canvas);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (immersive) canvas.tabIndex = 0;
  controls.enablePan = false;
  controls.minDistance = harbor ? 12 : 5.7;
  controls.maxDistance = harbor ? 72 : 26;
  controls.minPolarAngle = 0.65;
  controls.maxPolarAngle = 1.22;
  controls.minAzimuthAngle = harbor ? -0.42 : -1.08;
  controls.maxAzimuthAngle = harbor ? 1.35 : 0.22;
  controls.rotateSpeed = 0.55;
  controls.enableDamping = !reducedMotion.matches;
  controls.dampingFactor = 0.11;
  camera.position.copy(home);
  controls.target.copy(target);
  controls.update();
  controls.saveState();

  const actors = new Group();
  scene.add(actors);
  const projected = new Vector3();
  const pointer = new Vector2();
  const raycaster = new Raycaster();
  if (harbor) raycaster.layers.enable(harborMotionLayer);
  const palette = ["#437a75", "#7b493d", "#6b537b", "#6b7744", "#3c607c", "#854e61", "#726647", "#506658"];
  const assetRequest = new AbortController();
  const mooredShips = new Group();
  const floatingShips = [];
  if (harbor) interior.room.add(mooredShips);
  let chef = null;
  let ownActor = null;
  let avatar = null;
  let actorKey = "";
  let travelFrame = 0;
  let orbitFrame = 0;
  let zoomFrame = 0;
  let zoomTarget = 0;
  const orbitOffset = new Vector3();
  let shutterFrame = 0;
  let shutterAmount = 1;
  let actorFrame = 0;
  let lastWalkTime = 0;
  let harborMotionTime = 0;
  let lastHarborFrame = 0;
  let harborFrame = 0;
  let harborMotionEnabled = true;
  let projectionDirty = false;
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

  function stopTravel() {
    cancelAnimationFrame(travelFrame);
    travelFrame = 0;
  }

  function moveToViewpoint(viewpoint, duration = 850) {
    stopTravel();
    stopZoom();
    cancelAnimationFrame(orbitFrame);
    orbitFrame = 0;
    const from = controls.target.clone();
    const to = new Vector3(...viewpoint.target);
    const start = new Spherical().setFromVector3(orbitOffset.subVectors(camera.position, from));
    const end = new Spherical().setFromVector3(orbitOffset.set(...viewpoint.offset));
    end.theta = Math.max(controls.minAzimuthAngle, Math.min(controls.maxAzimuthAngle, end.theta));
    end.phi = Math.max(controls.minPolarAngle, Math.min(controls.maxPolarAngle, end.phi));
    const orbit = new Spherical();
    let started;
    function advance(time) {
      started ??= time;
      const progress = reducedMotion.matches ? 1 : Math.min(1, (time - started) / duration);
      const eased = progress ** 3 * (10 + progress * (-15 + progress * 6));
      controls.target.lerpVectors(from, to, eased);
      orbit.set(start.radius + (end.radius - start.radius) * eased,
        start.phi + (end.phi - start.phi) * eased, start.theta + (end.theta - start.theta) * eased);
      camera.position.copy(controls.target).add(orbitOffset.setFromSpherical(orbit));
      travelFrame = progress < 1 ? requestAnimationFrame(advance) : 0;
      if (!controls.update()) draw();
    }
    if (reducedMotion.matches) advance(performance.now());
    else travelFrame = requestAnimationFrame(advance);
  }

  function stopZoom() {
    cancelAnimationFrame(zoomFrame);
    zoomFrame = 0;
  }

  function zoomBy(amount) {
    stopTravel();
    const radius = camera.position.distanceTo(controls.target);
    zoomTarget = Math.min(controls.maxDistance, Math.max(controls.minDistance,
      (zoomFrame ? zoomTarget : radius) * amount));
    if (zoomFrame) return;
    let last = performance.now();
    function advance(time) {
      orbitOffset.subVectors(camera.position, controls.target);
      const length = orbitOffset.length();
      const blend = 1 - Math.exp(-Math.max(1, time - last) / 75);
      const done = reducedMotion.matches || Math.abs(length - zoomTarget) < 0.008;
      last = time;
      camera.position.copy(controls.target).add(orbitOffset.setLength(done ? zoomTarget : length + (zoomTarget - length) * blend));
      zoomFrame = done ? 0 : requestAnimationFrame(advance);
      if (!controls.update()) draw();
    }
    if (reducedMotion.matches) advance(last);
    else zoomFrame = requestAnimationFrame(advance);
  }

  function zoomWithWheel(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1);
    zoomBy(Math.exp(Math.max(-300, Math.min(300, pixels)) * 0.00155));
  }

  function projectProp(id, object, verticalOffset) {
    projected.copy(object.position);
    projected.y += verticalOffset;
    projected.project(camera);
    return [id, (projected.x + 1) * 50, (1 - projected.y) * 50,
      Math.abs(projected.x) < 0.939 && Math.abs(projected.y) < 0.9 && Math.abs(projected.z) < 1];
  }

  function renderScene() {
    const now = performance.now();
    if (!reducedMotion.matches) interior.scenery?.move(now);
    if (harbor && harborMotionEnabled && !document.hidden) {
      if (lastHarborFrame) harborMotionTime += Math.min((now - lastHarborFrame) / 1000, 0.35);
      lastHarborFrame = now;
      interior.moveHarbor(harborMotionTime);
      for (const { ship, restHeight, phase, amplitude } of floatingShips) {
        ship.position.y = restHeight + Math.sin(harborMotionTime * 1.49 + phase) * amplitude;
        ship.rotation.x = Math.sin(harborMotionTime * 1.06 + phase) * 0.012;
        ship.rotation.z = Math.cos(harborMotionTime * 1.23 + phase) * 0.009;
      }
    }
    if (harborPass) harborPass.draw(projectionDirty);
    else renderer.render(scene, camera);
    if (!projectionDirty) return;
    projectionDirty = false;
    host.toggleAttribute("data-detail", camera.position.distanceTo(controls.target) < (harbor ? 40 : 16.2));
    if (immersive) {
      const positions = actors.children.map((actor) =>
        projectProp(actor.userData.playerId, actor, actor === ownActor && avatar ? 1.83 : 1.48));
      onProject(positions);
    }
  }

  function stopHarborMotion() {
    cancelAnimationFrame(harborFrame);
    harborFrame = 0;
    lastHarborFrame = 0;
  }

  function canAnimateHarbor() {
    return harbor && immersive && harborMotionEnabled && !document.hidden && !renderer.getContext().isContextLost();
  }

  function scheduleHarborMotion() {
    if (harborFrame || !canAnimateHarbor()) return;
    harborFrame = requestAnimationFrame(animateHarbor);
  }

  function animateHarbor() {
    harborFrame = 0;
    if (!canAnimateHarbor()) {
      lastHarborFrame = 0;
      return;
    }
    renderScene();
    harborFrame = requestAnimationFrame(animateHarbor);
  }

  function syncHarborMotion() {
    if (!harbor) return;
    onHarborMotionChange?.(harborMotionEnabled);
    if (harborMotionEnabled) scheduleHarborMotion();
    else {
      stopHarborMotion();
      interior.hideWind();
      if (!document.hidden && !renderer.getContext().isContextLost()) renderScene();
    }
  }

  function setHarborMotion(enabled) {
    harborMotionEnabled = enabled;
    syncHarborMotion();
  }

  function draw() {
    projectionDirty = true;
    if (!harborFrame) renderScene();
  }

  function orbitChanged() {
    if (controls.enableDamping && !orbitFrame && !travelFrame && !zoomFrame) {
      orbitFrame = requestAnimationFrame(() => {
        orbitFrame = 0;
        controls.update();
      });
    }
    draw();
  }

  function setShutters(open) {
    if (!interior.setShutterAngle) return;
    cancelAnimationFrame(shutterFrame);
    const from = shutterAmount;
    const to = Number(open);
    const start = performance.now();
    function advance(time) {
      const progress = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, time - start) / 450);
      shutterAmount = from + (to - from) * progress * progress * (3 - 2 * progress);
      interior.setShutterAngle(shutterAmount);
      renderer.shadowMap.needsUpdate = true;
      shutterFrame = progress < 1 ? requestAnimationFrame(advance) : 0;
      draw();
    }
    advance(start);
  }

  function fit() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = Math.min(harbor ? 103 : 95, Math.max(44, Math.atan(Math.tan(Math.PI / 6) / camera.aspect) * 360 / Math.PI));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 500 ? 1.25 : 1.5));
    renderer.setSize(width, height, false);
    harborPass?.resize();
    draw();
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
    gesture = { id: event.pointerId, startX: event.clientX, startY: event.clientY, dragged: false };

    stopTravel();
    stopZoom();
  }

  function pointerMove(event) {
    if (!gesture) {
      if (event.pointerType === "mouse") canvas.classList.toggle("tavern-interactive", Boolean(pick(event)));
      return;
    }
    if (gesture.id !== event.pointerId) return;
    if (!gesture.dragged && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) <= 6) return;
    gesture.dragged = true;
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
    if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      zoomBy(event.key === "-" ? 1.19 : 0.84);
      return;
    }
    const rotation = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[event.key];
    if (!rotation) return;
    event.preventDefault();
    const pose = new Spherical().setFromVector3(orbitOffset.subVectors(camera.position, controls.target));
    pose.theta += rotation[0];
    pose.phi += rotation[1];
    moveToViewpoint({ target: controls.target.toArray(), offset: orbitOffset.setFromSpherical(pose).toArray() }, 245);
  }

  const listeners = { pointerdown: pointerDown, pointermove: pointerMove, pointerup: pointerEnd,
    pointercancel: pointerEnd, pointerleave: clearHover, keydown: lookWithKey };
  if (immersive) {
    for (const [event, handler] of Object.entries(listeners)) canvas.addEventListener(event, handler);
  }
  canvas.addEventListener("wheel", zoomWithWheel, { capture: true, passive: false });
  const contextLost = (event) => {
    event.preventDefault();
    stopTravel();
    stopZoom();
    cancelAnimationFrame(orbitFrame);
    cancelAnimationFrame(shutterFrame);
    stopWalking();
    stopHarborMotion();
    onUnavailable();
  };
  canvas.addEventListener("webglcontextlost", contextLost);
  controls.addEventListener("change", orbitChanged);
  const resize = new ResizeObserver(fit);
  resize.observe(host);
  fit();
  function motionPreferenceChanged() {
    controls.enableDamping = !reducedMotion.matches;
  }
  reducedMotion.addEventListener("change", motionPreferenceChanged);
  function visibilityChanged() {
    if (document.hidden) stopHarborMotion();
    else scheduleHarborMotion();
  }
  if (harbor) {
    document.addEventListener("visibilitychange", visibilityChanged);
    syncHarborMotion();
  }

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

  async function placeShip({ url, position: [x, z], length, yaw, waterline, title, moorings = [], shadeLift = 0 }) {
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
    ship.rotation.y = yaw;
    const bounds = new Box3().setFromObject(ship, true);
    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const scale = length / Math.max(size.x, size.z);
    ship.scale.setScalar(scale);
    ship.position.set(x - center.x * scale, harborWaterHeight - waterline * scale, z - center.z * scale);
    const painted = new Map();
    const inkTint = new Color("#beae93");
    const worldScale = new Vector3();
    model.scene.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      function paint(material) {
        if (!material.isMeshStandardMaterial) return material;
        if (painted.has(material)) return painted.get(material);
        const matte = new MeshLambertMaterial({
          color: material.color.clone().lerp(inkTint, 0.16),
          map: material.map,
          normalMap: material.normalMap,
          normalScale: material.normalScale,
          aoMap: material.aoMap,
          aoMapIntensity: material.aoMapIntensity,
          emissive: shadeLift ? inkTint : material.emissive,
          emissiveMap: material.emissiveMap,
          emissiveIntensity: shadeLift || material.emissiveIntensity,
          transparent: material.transparent,
          opacity: material.opacity,
          alphaTest: material.alphaTest,
          depthWrite: material.depthWrite,
          side: material.side,
          vertexColors: material.vertexColors,
        });
        object.getWorldScale(worldScale);
        withPencilHatching(matte, 0.16, Math.max(worldScale.x, worldScale.y, worldScale.z));
        painted.set(material, matte);
        return matte;
      }
      object.material = Array.isArray(object.material) ? object.material.map(paint) : paint(object.material);
    });
    for (const material of painted.keys()) material.dispose();
    mooredShips.add(ship);
    ship.updateMatrixWorld(true);
    for (const point of moorings) {
      const from = new Vector3(...point);
      const cast = new Raycaster(from, new Vector3(0, 0, -1), 0.24, 9);
      const [hull] = cast.intersectObject(ship, true);
      if (hull) interior.addMooring(from, hull.point);
    }
    ship.traverse((object) => object.layers.set(harborMotionLayer));
    floatingShips.push({ ship, restHeight: ship.position.y, phase: x * 0.77 + z * 0.61, amplitude: length > 6 ? .055 : .085 });
    renderer.shadowMap.needsUpdate = true;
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
    reset() { moveToViewpoint(initialView); },
    setHarborMotion,
    setShutters,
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
      stopZoom();
      cancelAnimationFrame(orbitFrame);
      cancelAnimationFrame(shutterFrame);
      reducedMotion.removeEventListener("change", motionPreferenceChanged);
      if (harbor) document.removeEventListener("visibilitychange", visibilityChanged);
      stopWalking();
      stopHarborMotion();
      resize.disconnect();
      controls.removeEventListener("change", orbitChanged);
      controls.dispose();
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("wheel", zoomWithWheel, true);
      if (immersive) for (const [event, handler] of Object.entries(listeners)) canvas.removeEventListener(event, handler);
      assetRequest.abort();
      if (harbor) {
        mooredShips.removeFromParent();
        disposeProp(mooredShips, true);
      }
      if (chef) {
        chef.removeFromParent();
        disposeProp(chef, true);
      }
      if (avatar && !avatar.parent) disposeProp(avatar);
      disposeProp(actors);
      interior.dispose();
      harborPass?.dispose();
      shadowLight.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
