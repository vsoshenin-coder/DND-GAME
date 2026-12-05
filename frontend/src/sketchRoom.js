import * as THREE from 'three';
import './sketchRoom.css';
import { withPencilHatching } from './pencilHatching.js';

const view = document.querySelector('#view');
const unavailable = document.querySelector('#unavailable');
const controls = document.querySelector('.room-controls');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch {
  unavailable.hidden = false;
  controls.hidden = true;
}

if (renderer) start(renderer);

function start(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9ddc7');
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 50);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  view.append(renderer.domElement);

  const room = new THREE.Group();
  scene.add(room);
  const ambient = new THREE.HemisphereLight('#fff0d6', '#887168', 2);
  scene.add(ambient);
  const daylight = new THREE.DirectionalLight('#ffdf9e', 1.15);
  daylight.position.set(-5.3, 5.3, -6.5);
  daylight.target.position.set(.9, .3, 1.75);
  daylight.castShadow = true;
  daylight.shadow.mapSize.set(1536, 1536);
  daylight.shadow.camera.left = -8;
  daylight.shadow.camera.right = 8;
  daylight.shadow.camera.top = 6;
  daylight.shadow.camera.bottom = -6;
  daylight.shadow.normalBias = .025;
  daylight.shadow.bias = -.0002;
  scene.add(daylight, daylight.target);
  const fill = new THREE.DirectionalLight('#fff0e2', .67);
  fill.position.set(-3, 5, 6);
  scene.add(fill);

  let seed = 912;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function material(color, hatching = .17) {
    return withPencilHatching(new THREE.MeshLambertMaterial({ color }), hatching);
  }

  const ink = new THREE.LineBasicMaterial({ color: '#3e3029', transparent: true, opacity: .57 });
  const accents = new THREE.LineBasicMaterial({ color: '#513c32', transparent: true, opacity: .39 });
  const palette = {
    plaster: material('#c9b192', .115),
    side: material('#b4a184', .14),
    cut: material('#86725b'),
    timber: material('#73543e', .32),
    paleWood: material('#997451', .28),
    trim: material('#776956', .24),
    green: material('#657568', .28),
    greenEdge: material('#84907a', .25),
    bronze: material('#9e744d'),
    clay: material('#9b5b43', .35),
    stone: material('#a69a86'),
    ivory: material('#e0cda0', .17),
    paper: material('#eee0b7', .09),
    leaves: material('#8a784d'),
  };

  function solid(geometry, surface, parent, x, y, z, outline = true) {
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (outline) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), ink));
    parent.add(mesh);
    return mesh;
  }

  function box(parent, surface, x, y, z, w, h, d, outline = true) {
    return solid(new THREE.BoxGeometry(w, h, d), surface, parent, x, y, z, outline);
  }

  function marks(parent, positions, color = accents) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    parent.add(new THREE.LineSegments(geometry, color));
  }

  function group(parent, x, y, z) {
    const item = new THREE.Group();
    item.position.set(x, y, z);
    parent.add(item);
    return item;
  }

  const left = -4.6;
  const right = 4.65;
  const back = -3.4;
  const front = 3.2;
  const wallHeight = 4.45;
  const windowX = -2.28;
  const windowY = 2.64;
  const windowWidth = 2.25;
  const windowHeight = 2.3;
  const sillY = windowY - windowHeight / 2;
  const frameTop = windowY + windowHeight / 2;
  const frameLeft = windowX - windowWidth / 2;
  const frameRight = windowX + windowWidth / 2;
  const wallSection = (x1, x2, y1, y2) =>
    box(room, palette.plaster, (x1 + x2) / 2, (y1 + y2) / 2, back, x2 - x1, y2 - y1, .26);

  wallSection(left, frameLeft, 0, wallHeight);
  wallSection(frameRight, right, 0, wallHeight);
  wallSection(frameLeft, frameRight, 0, sillY);
  wallSection(frameLeft, frameRight, frameTop, wallHeight);
  box(room, palette.side, right, wallHeight / 2, -1.65, .25, wallHeight, 3.5);
  box(room, palette.cut, .025, -.21, -.09, 9.55, .35, 6.85);
  box(room, palette.trim, .025, .14, back + .17, 9.23, .27, .11);
  box(room, palette.trim, right - .17, .14, -1.65, .1, .27, 3.3);
  box(room, palette.trim, .025, 4.37, back + .14, 9.23, .11, .13);
  box(room, palette.trim, right - .13, 4.37, -1.65, .11, .11, 3.4);

  const floorColors = ['#af8e6e', '#b69a79', '#9f816a', '#b89678', '#a99070', '#b39b80', '#a88466'];
  const floorMats = floorColors.map((c) => material(c, .17));
  const floorLines = [];
  for (let row = 0; row < 17; row++) {
    const x = left + .27 + row * .54;
    const cuts = [back, back + 1.18 + (row * .71 % 1.55), back + 3.65 + (row * .42 % 1.1), front];
    for (let index = 1; index < cuts.length; index++) {
      const z1 = cuts[index - 1];
      const z2 = cuts[index];
      box(room, floorMats[Math.floor(random() * floorMats.length)], x, -.045, (z1 + z2) / 2,
        .53, .075, z2 - z1 - .014, false);
      for (let stroke = 0; stroke < 5; stroke++) {
        const px = x + (random() - .5) * .43;
        const pz = z1 + random() * (z2 - z1) * .8;
        const end = Math.min(z2 - .025, pz + .12 + random() * .52);
        floorLines.push(px, -.006, pz, px + (random() - .5) * .038, -.006, end);
      }
    }
  }
  marks(room, floorLines);

  const cracks = [];
  for (let i = 0; i < 145; i++) {
    const x = left + .15 + random() * 8.95;
    const y = .37 + random() * 3.87;
    if (x > frameLeft - .14 && x < frameRight + .14 && y > sillY - .1 && y < frameTop + .1) continue;
    cracks.push(x, y, back + .131, x + .008 + random() * .052, y + random() * .021, back + .131);
  }
  marks(room, cracks, new THREE.LineBasicMaterial({ color: '#705c4c', transparent: true, opacity: .25 }));
  marks(room, [
    .18, 3.94, -3.267, .38, 3.73, -3.267, .38, 3.73, -3.267, .34, 3.62, -3.267,
    .34, 3.62, -3.267, .51, 3.46, -3.267, .34, 3.62, -3.267, .17, 3.55, -3.267,
    -3.76, 1.22, -3.267, -3.92, .99, -3.267, -3.92, .99, -3.267, -4.08, .93, -3.267,
  ]);

  const frameZ = back + .22;
  const windowFrame = group(room, windowX, windowY, frameZ);
  for (const x of [-windowWidth / 2, windowWidth / 2, 0]) {
    box(windowFrame, palette.trim, x, 0, 0, x ? .135 : .065, windowHeight + .12, .17);
  }
  for (const y of [-windowHeight / 2, windowHeight / 2, .15]) {
    box(windowFrame, palette.trim, 0, y, 0, windowWidth + .12, y === .15 ? .065 : .125, .17);
  }
  box(windowFrame, palette.stone, 0, -windowHeight / 2 - .035, .14, windowWidth + .42, .12, .49);

  const scenery = makeScenery(random);
  scenery.colorSpace = THREE.SRGBColorSpace;
  const outsideSurface = new THREE.MeshBasicMaterial({ map: scenery });
  outsideSurface.onBeforeCompile = (shader) => {
    shader.uniforms.windowBounds = { value: new THREE.Vector4(frameLeft, frameRight, sillY, frameTop) };
    shader.uniforms.windowWall = { value: back };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 landscapePoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nlandscapePoint = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 landscapePoint;
        uniform vec4 windowBounds;
        uniform float windowWall;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float wallDepth = (windowWall - cameraPosition.z) / (landscapePoint.z - cameraPosition.z);
        vec2 opening = mix(cameraPosition.xy, landscapePoint.xy, wallDepth);
        if (opening.x < windowBounds.x || opening.x > windowBounds.y ||
            opening.y < windowBounds.z || opening.y > windowBounds.w) discard;`);
  };
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.2), outsideSurface);
  outside.position.set(windowX - .88, windowY + .25, back - 1.3);
  room.add(outside);
  const recess = new THREE.Mesh(new THREE.PlaneGeometry(windowWidth, windowHeight),
    new THREE.MeshBasicMaterial({ color: '#d2c1a6', transparent: true, opacity: .12, depthWrite: false }));
  recess.position.set(windowX, windowY, back - .15);
  room.add(recess);

  const shutters = [];
  const hitTargets = [];
  for (const side of [-1, 1]) {
    const hinge = group(room, windowX + side * (windowWidth / 2 - .035), windowY, frameZ + .15);
    const panel = group(hinge, -side * .515, 0, 0);
    const face = box(panel, palette.green, 0, 0, 0, 1.03, 2.2, .1);
    face.userData.action = 'shutters';
    hitTargets.push(face);
    for (let i = -2; i <= 2; i++) {
      box(panel, i % 2 ? palette.greenEdge : palette.green, i * .193, 0, .057, .18, 2.12, .015);
    }
    for (const y of [-.79, .79]) {
      box(panel, palette.greenEdge, 0, y, .085, 1.01, .125, .055);
      box(panel, palette.bronze, side * .43, y, .12, .17, .065, .035);
    }
    box(panel, palette.bronze, -side * .38, -.08, .105, .055, .19, .035);
    shutters.push({ hinge, side });
  }
  const openingHit = new THREE.Mesh(new THREE.PlaneGeometry(windowWidth, windowHeight),
    new THREE.MeshBasicMaterial({ visible: false }));
  openingHit.position.set(windowX, windowY, back + .12);
  openingHit.userData.action = 'shutters';
  room.add(openingHit);
  hitTargets.push(openingHit);

  const rug = group(room, .43, .005, .35);
  rug.rotation.y = -.083;
  const wool = material('#9b6f5f', .24);
  const dyedWool = material('#785648', .24);
  const beigeThread = new THREE.LineBasicMaterial({ color: '#d3b48e', transparent: true, opacity: .63 });
  const darkThread = new THREE.LineBasicMaterial({ color: '#624d44', transparent: true, opacity: .44 });
  box(rug, wool, 0, 0, 0, 3.64, .02, 2.21);
  for (const z of [-1.03, 1.03]) box(rug, dyedWool, 0, .009, z, 3.54, .004, .09, false);
  for (const x of [-1.74, 1.74]) box(rug, dyedWool, x, .009, 0, .09, .004, 2.05, false);
  const fringe = [];
  const weaving = [];
  for (let i = 0; i < 80; i++) {
    const x = -1.78 + i * .045;
    for (const sign of [-1, 1]) {
      fringe.push(x, .014, sign * 1.099, x + (random() - .5) * .028, .009, sign * (1.17 + random() * .06));
    }
    for (const z of [-.91, .91]) weaving.push(x, .014, z - .023, x + .036, .014, z + .023);
  }
  for (let x = -1.29; x < 1.37; x += .43) {
    for (const z of [-.69, .69]) {
      weaving.push(x-.115,.015,z, x,.015,z-.073, x,.015,z-.073, x+.115,.015,z,
        x+.115,.015,z, x,.015,z+.073, x,.015,z+.073, x-.115,.015,z);
    }
  }
  marks(rug, fringe, darkThread);
  marks(rug, weaving, beigeThread);

  const table = group(room, .25, 0, -.02);
  table.rotation.y = -.075;
  for (let strip = 0; strip < 4; strip++) {
    box(table, strip % 2 ? palette.paleWood : palette.timber, 0, 1.075, (strip - 1.5) * .345, 3.02, .13, .342);
  }
  for (const x of [-1.25, 1.25]) {
    for (const z of [-.53, .53]) {
      box(table, palette.timber, x, .49, z, .16, 1.01, .16);
      box(table, palette.paleWood, x, .74, z, .202, .11, .202);
    }
    box(table, palette.timber, x, .91, 0, .13, .2, 1.13);
  }
  for (const z of [-.55, .55]) box(table, palette.timber, 0, .92, z, 2.55, .18, .1);
  const tableGrain = [];
  for (let i = 0; i < 78; i++) {
    const x = -1.47 + random() * 2.7;
    const z = (random() - .5) * 1.3;
    tableGrain.push(x, 1.142, z, Math.min(1.48, x + .04 + random() * .38), 1.142, z + .009);
  }
  marks(table, tableGrain);

  const jug = group(table, -.53, 1.14, .32);
  const contour = [[.01,0],[.19,0],[.25,.075],[.274,.23],[.25,.43],[.15,.54],[.107,.66],
    [.145,.7],[.145,.735],[.11,.746],[.1,.71],[.08,.67]].map(([x,y]) => new THREE.Vector2(x,y));
  solid(new THREE.LatheGeometry(contour, 24), palette.clay, jug, 0, 0, 0, false);
  const handle = new THREE.CatmullRomCurve3([
    new THREE.Vector3(.13,.62,0), new THREE.Vector3(.34,.62,0), new THREE.Vector3(.38,.49,0),
    new THREE.Vector3(.32,.33,0), new THREE.Vector3(.235,.30,0),
  ]);
  solid(new THREE.TubeGeometry(handle, 16, .038, 8, false), palette.clay, jug, 0, 0, 0, false);
  const jugLines = [];
  for (let segment = 0; segment < 32; segment++) {
    for (const [radius, y] of [[.147, .726], [.256, .398], [.204, .035]]) {
      const p1 = segment * Math.PI / 16;
      const p2 = (segment + 1) * Math.PI / 16;
      jugLines.push(Math.cos(p1) * radius, y, Math.sin(p1) * radius,
        Math.cos(p2) * radius, y, Math.sin(p2) * radius);
    }
  }
  marks(jug, jugLines);

  const letter = group(table, -.89, 1.15, -.23);
  letter.rotation.y = -.21;
  const envelope = box(letter, palette.paper, 0, .012, 0, .66, .024, .41);
  envelope.userData.action = 'letter';
  hitTargets.push(envelope);
  marks(letter, [-.315,.026,-.175, 0,.026,.067, 0,.026,.067, .313,.026,-.175,
    -.319,.027,.175, -.105,.027,-.012, .319,.027,.175, .104,.027,-.012]);
  solid(new THREE.CylinderGeometry(.047,.048,.014,14), palette.clay, letter, 0, .035, .065, false);

  for (let index = 0; index < 3; index++) {
    const book = group(table, .79 + index * .035, 1.144 + index * .091, -.27);
    book.rotation.y = .17 - index * .16;
    const cover = index === 1 ? palette.clay : palette.green;
    box(book, cover, 0, .012, 0, .68, .025, .48);
    box(book, palette.ivory, .012, .047, .013, .642, .054, .45);
    box(book, cover, 0, .082, 0, .68, .023, .48);
    box(book, cover, 0, .044, -.224, .675, .08, .036);
  }
  box(table, palette.bronze, .92, 1.16, .36, .25, .043, .22);
  solid(new THREE.CylinderGeometry(.072, .077, .31, 12), palette.ivory, table, .92, 1.326, .36, false);
  box(table, palette.timber, .92, 1.492, .36, .02, .061, .016, false);

  const stool = group(room, 2.45, 0, 1.29);
  stool.rotation.y = .24;
  for (const x of [-.29, .29]) {
    for (const z of [-.26, .26]) {
      const leg = box(stool, palette.timber, x, .31, z, .11, .63, .11);
      leg.rotation.z = -x * .26;
    }
  }
  box(stool, palette.timber, 0, .27, .265, .62, .086, .08);
  box(stool, palette.paleWood, 0, .66, 0, .83, .105, .73);
  box(stool, palette.timber, 0, .66, -.36, .8, .03, .028);

  const cabinet = group(room, 3.49, 0, -2.77);
  cabinet.rotation.y = -.18;
  box(cabinet, palette.timber, 0, 1.02, -.24, 1.64, 1.91, .635);
  for (const y of [.24, .83, 1.45, 1.98]) box(cabinet, palette.paleWood, 0, y, .1, 1.68, .083, .58);
  for (const x of [-.81, .81]) box(cabinet, palette.trim, x, 1.07, .08, .11, 1.85, .58);
  const bookColors = [palette.green, palette.clay, palette.stone, palette.trim, palette.paleWood];
  for (const y of [.285, .875]) {
    let start = -.66;
    for (let i = 0; i < 7; i++) {
      const w = .094 + random() * .085;
      const h = .23 + random() * .22;
      const volume = group(cabinet, start + w / 2, y, .17 + random() * .065);
      box(volume, bookColors[(i + (y > .5 ? 2 : 0)) % bookColors.length], 0, h / 2, 0, w, h, .34);
      for (const band of [.21, .78]) box(volume, palette.bronze, 0, h * band, .173, w * .78, .015, .009, false);
      start += w + .022;
    }
  }
  solid(new THREE.CylinderGeometry(.075, .13, .21, 12), palette.clay, cabinet, -.42, 1.60, .15, false);
  solid(new THREE.CylinderGeometry(.145, .09, .12, 12), palette.stone, cabinet, .31, 1.55, .15, false);

  const pot = group(room, -3.65, 0, -2.57);
  const potProfile = [[.01,0],[.23,0],[.33,.115],[.38,.35],[.35,.49],[.23,.57],[.21,.69],[.24,.72],[.21,.735]]
    .map(([x,y]) => new THREE.Vector2(x,y));
  solid(new THREE.LatheGeometry(potProfile, 24), palette.stone, pot, 0, 0, 0, false);
  const twigs = [];
  for (let i = 0; i < 10; i++) {
    const x = (random() - .5) * 1.03;
    const height = 1.05 + random() * .69;
    const z = (random() - .5) * .40;
    twigs.push(0,.62,0, x*.56,height*.75,z*.55, x*.56,height*.75,z*.55, x,height,z);
    const tuft = solid(new THREE.SphereGeometry(.078, 6, 4), palette.leaves, pot, x, height, z, false);
    tuft.scale.set(.62, 1.5, .61);
  }
  marks(pot, twigs, new THREE.LineBasicMaterial({ color: '#62513b' }));

  const framed = group(room, 1.29, 2.86, back + .21);
  framed.rotation.z = -.027;
  box(framed, palette.trim, 0, 0, 0, .99, 1.07, .095);
  box(framed, palette.ivory, 0, 0, .053, .834, .91, .02);
  const print = new THREE.Mesh(new THREE.PlaneGeometry(.66, .68), new THREE.MeshBasicMaterial({ map: scenery }));
  print.position.z = .065;
  framed.add(print);

  runRoom({ renderer, scene, camera, view, shutters, daylight, ambient, hitTargets });
}

function makeScenery(random) {
  const canvas = document.createElement('canvas');
  canvas.width = 700;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 460);
  sky.addColorStop(0, '#9ca7a1');
  sky.addColorStop(.64, '#dfc9a0');
  sky.addColorStop(1, '#e8d1a2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 700, 520);
  ctx.fillStyle = '#e9d7aa';
  ctx.beginPath();
  ctx.arc(470, 211, 40, 0, Math.PI * 2);
  ctx.fill();

  const hills = [
    ['#aca48b', [[0,315],[83,258],[143,283],[238,228],[297,258],[370,240],[465,289],[536,259],[700,306]]],
    ['#969480', [[0,350],[70,326],[117,335],[226,289],[303,310],[352,284],[454,325],[583,290],[700,340]]],
    ['#7e8773', [[0,378],[109,348],[202,382],[340,346],[437,383],[544,341],[632,352],[700,335]]],
    ['#777c66', [[0,429],[118,398],[244,434],[419,400],[552,428],[700,374]]],
  ];
  for (const [color, points] of hills) {
    ctx.fillStyle = color;
    ctx.strokeStyle = '#514d4d70';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const [index, [x, y]] of points.entries()) {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.lineTo(700, 520);
    ctx.lineTo(0, 520);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = '#433e352b';
    ctx.lineWidth = 1;
    for (let x = 0; x < 820; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, 225 + random() * 40);
      ctx.lineTo(x - 109, 520);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const [x, y, w, h] of [[281,354,25,17],[313,356,16,13],[351,345,29,18],[383,352,12,16],[243,362,13,9]]) {
    ctx.fillStyle = '#d1b594';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#765f54';
    ctx.beginPath();
    ctx.moveTo(x - 3, y + 1);
    ctx.lineTo(x + w * .45, y - h * .53);
    ctx.lineTo(x + w + 3, y + 1);
    ctx.fill();
    ctx.fillRect(x + w * .61, y + h * .40, 2, 4);
  }
  ctx.fillStyle = '#453f361d';
  for (let i = 0; i < 17000; i++) {
    ctx.fillRect(random() * 700, random() * 520, random() * 2 + .4, random() * 1.55 + .3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

function runRoom({ renderer, scene, camera, view, shutters, daylight, ambient, hitTargets }) {
  const views = {
    room: { target: [.27, 1.47, -.6], yaw: .41, pitch: .277, distance: 14.45 },
    desk: { target: [.13, 1.03, -.01], yaw: -.38, pitch: .44, distance: 5.9 },
    window: { target: [-2.27, 2.52, -2.95], yaw: .18, pitch: .080, distance: 5.25 },
  };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const viewButtons = [...document.querySelectorAll('[data-view]')];
  const shutterButton = document.querySelector('#shutters');
  const letterButton = document.querySelector('#letter');
  const note = document.querySelector('#letter-note');
  const cameraGoal = new THREE.Vector3(...views.room.target);
  const target = cameraGoal.clone();
  const look = { ...views.room };
  let aim = { ...views.room };
  let selectedView = 'room';
  let isOpen = true;
  let light = 1;
  let frame = 0;
  let drag = null;
  let aspectScale = 1;
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();

  function requestRender() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function render() {
    frame = 0;
    const speed = reduceMotion.matches ? 1 : .115;
    for (const key of ['yaw', 'pitch', 'distance']) look[key] = THREE.MathUtils.lerp(look[key], aim[key], speed);
    target.lerp(cameraGoal, speed);
    light = THREE.MathUtils.lerp(light, Number(isOpen), reduceMotion.matches ? 1 : .092);
    const radius = look.distance * aspectScale;
    camera.position.set(
      target.x + radius * Math.sin(look.yaw) * Math.cos(look.pitch),
      target.y + radius * Math.sin(look.pitch),
      target.z + radius * Math.cos(look.yaw) * Math.cos(look.pitch),
    );
    camera.lookAt(target);
    for (const { hinge, side } of shutters) hinge.rotation.y = side * light * 2.39;
    daylight.intensity = .72 + light * 1.67;
    ambient.intensity = 1.77 + light * .16;
    renderer.render(scene, camera);
    if (target.distanceToSquared(cameraGoal) > .000003 ||
        ['yaw', 'pitch', 'distance'].some((key) => Math.abs(look[key] - aim[key]) > .001) ||
        Math.abs(light - Number(isOpen)) > .002) requestRender();
  }

  function selectView(name) {
    selectedView = name;
    aim = { ...views[name] };
    cameraGoal.set(...aim.target);
    for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === name));
    requestRender();
  }

  function turn(dx, dy) {
    const preset = views[selectedView];
    aim.yaw = THREE.MathUtils.clamp(aim.yaw - dx * .0055, preset.yaw - .70, preset.yaw + .47);
    aim.pitch = THREE.MathUtils.clamp(aim.pitch + dy * .004, .035, .65);
    requestRender();
  }

  function toggleShutters() {
    isOpen = !isOpen;
    shutterButton.setAttribute('aria-pressed', String(isOpen));
    shutterButton.textContent = isOpen ? 'Закрыть ставни' : 'Открыть ставни';
    requestRender();
  }

  function showLetter() {
    letterButton.setAttribute('aria-pressed', 'true');
    note.showModal();
  }

  function targetAt(event) {
    const bounds = view.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(hitTargets, false)[0];
    if (!hit) return null;
    const blockers = ray.intersectObject(scene, true);
    const visible = blockers.find(({ object }) => object.isMesh && object.material.visible && object !== hit.object);
    return !visible || hit.distance < visible.distance + .12 ? hit.object.userData.action : null;
  }

  for (const button of viewButtons) button.addEventListener('click', () => selectView(button.dataset.view));
  shutterButton.addEventListener('click', toggleShutters);
  letterButton.addEventListener('click', showLetter);
  note.addEventListener('close', () => letterButton.setAttribute('aria-pressed', 'false'));
  view.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    view.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY };
  });
  view.addEventListener('pointermove', (event) => {
    if (!drag) {
      view.dataset.hover = String(Boolean(targetAt(event)));
      return;
    }
    if (event.pointerId !== drag.id) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) drag.moved = true;
    if (drag.moved) turn(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  view.addEventListener('pointerup', (event) => {
    if (event.pointerId !== drag?.id) return;
    if (!drag.moved) {
      const action = targetAt(event);
      if (action === 'shutters') toggleShutters();
      if (action === 'letter') showLetter();
    }
    drag = null;
  });
  view.addEventListener('lostpointercapture', () => { drag = null; });
  view.addEventListener('keydown', (event) => {
    const direction = { ArrowLeft: [28, 0], ArrowRight: [-28, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[event.key];
    if (!direction) return;
    event.preventDefault();
    turn(...direction);
  });

  function resize() {
    const { clientWidth: width, clientHeight: height } = view;
    camera.aspect = width / Math.max(height, 1);
    aspectScale = Math.max(1, 1.22 / camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    requestRender();
  }

  new ResizeObserver(resize).observe(view);
  resize();
}
