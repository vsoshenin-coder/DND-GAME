import {
  BoxGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, DoubleSide,
  Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PlaneGeometry, PointLight,
  Quaternion, RingGeometry, Shape, ShapeGeometry, SphereGeometry, SpotLight, Sprite, SpriteMaterial, TorusGeometry,
  TubeGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { withPencilHatching } from "./pencilHatching.js";
import { chartMap, hazeMap, nightSkyMap, nightWindow, seededRandom, wallMap, wetStone } from "./lighthouseInteriorArt.js";
import { createLighthouseBeam } from "./lighthouseBeam.js";
import lighthouseLayout from "./lighthouseLayout.json";

const radius = 3.16;
const floorHeight = lighthouseLayout.floors.upper.elevation;
const lanternHeight = lighthouseLayout.floors.lantern.elevation;
const lanternHatch = lighthouseLayout.floors.lantern.circles.find(({ kind }) => kind === "stairs");
const lampBase = lighthouseLayout.floors.lantern.circles.find(({ kind }) => kind === "lantern");
const cutStart = 1.10;
const cutEnd = Math.PI * 2 - cutStart;
const up = new Vector3(0, 1, 0);

function batch(group) {
  const pieces = new Map();
  const rotation = new Quaternion();
  const start = new Vector3(), end = new Vector3();

  function add(geometry, material, x = 0, y = 0, z = 0, yaw = 0) {
    geometry.rotateY(yaw).translate(x, y, z);
    const expanded = geometry.index ? geometry.toNonIndexed() : geometry;
    if (expanded !== geometry) geometry.dispose();
    if (!pieces.has(material)) pieces.set(material, []);
    pieces.get(material).push(expanded);
  }
  return {
    add,
    box(material, x, y, z, width, height, depth, yaw = 0) {
      add(new BoxGeometry(width, height, depth), material, x, y, z, yaw);
    },
    round(material, x, y, z, top, base, height, sides = 10) {
      add(new CylinderGeometry(top, base, height, sides), material, x, y, z);
    },
    line(material, from, to, top, base = top) {
      start.set(...from);
      end.set(...to).sub(start);
      const length = end.length();
      const geometry = new CylinderGeometry(top, base, length, 6);
      geometry.applyQuaternion(rotation.setFromUnitVectors(up, end.divideScalar(length)));
      start.addScaledVector(end, length * .5);
      add(geometry, material, start.x, start.y, start.z);
    },
    flush() {
      for (const [material, list] of pieces) {
        group.add(new Mesh(mergeGeometries(list), material));
        list.forEach((geometry) => geometry.dispose());
      }
      pieces.clear();
    },
  };
}

function ring(inner, outer, start = cutStart, end = cutEnd) {
  return new RingGeometry(inner, outer, 52, 1, start - Math.PI / 2, end - start).rotateX(-Math.PI / 2);
}

export function buildLighthouseInteriorSet() {
  const entrance = new Group();
  const door = new Group();
  const stairLanding = new Group();
  door.position.set(-.46, 0, 3.34);
  entrance.add(door);
  const lower = new Group();
  const upper = new Group();
  const lantern = new Group();
  const stairs = new Group();
  const lanternStairs = new Group();
  const lanternLanding = new Group();
  const motionTime = { value: 0 };
  const random = seededRandom(2026);
  const matte = (color, strength = .19) => withPencilHatching(new MeshLambertMaterial({ color }), strength);
  const wood = ["#6e4849", "#69444b", "#845957", "#79514e", "#563b46"].map((color) => matte(color, .24));
  const trim = matte("#533541", .22);
  const outside = matte("#8d778e", .24);
  const stone = matte("#5e4d68");
  const iron = matte("#3e3039");
  const bronze = matte("#8f674d");
  const paper = matte("#c2a789");
  const bookColors = ["#6e3f49", "#56514a", "#51455d", "#8d6a53"].map((color) => matte(color));
  const damp = wetStone(new MeshStandardMaterial({
    map: wallMap(true), side: DoubleSide, roughness: .37, metalness: .06,
  }), motionTime);
  const dry = withPencilHatching(new MeshLambertMaterial({ map: wallMap(false), side: DoubleSide }), .16);
  const chart = new MeshLambertMaterial({ map: chartMap(), side: DoubleSide });
  const haze = hazeMap();
  const wax = matte("#d3af8b");
  const flame = new MeshBasicMaterial({ color: "#ffe8a6", toneMapped: false });
  const twilight = nightWindow(new MeshBasicMaterial({ side: DoubleSide, toneMapped: false }), motionTime);
  const candles = [];

  function sprite(group, color, x, y, z, width, height, opacity) {
    const mist = new Sprite(new SpriteMaterial({ map: haze, color, transparent: true, depthWrite: false, opacity, toneMapped: false }));
    mist.position.set(x, y, z);
    mist.scale.set(width, height, 1);
    group.add(mist);
    return mist;
  }

  function candle(group, props, x, y, z, height) {
    props.round(wax, x, y + height * .48, z, .043, .051, height, 8);
    props.round(bronze, x, y, z, .088, .112, .039);
    const wick = new Mesh(new SphereGeometry(.032, 8, 6), flame);
    wick.position.set(x, y + height + .045, z);
    wick.scale.y = 1.7;
    group.add(wick);
    const halo = sprite(group, "#ffc37d", x, wick.position.y, z, .86, .86, .28);
    candles.push({ wick, halo, phase: x * 2.4 + z });
  }

  function floor(props, elevation, hatch, deckRadius = radius) {
    const width = .245;
    const rows = Math.floor((deckRadius - width * .5) / width);
    for (let row = -rows; row <= rows; row++) {
      const z = row * width;
      const limit = Math.sqrt(deckRadius ** 2 - (Math.abs(z) + width * .5) ** 2);
      const distance = hatch ? Math.max(0, Math.abs(z - hatch.z) - width * .5) : 0;
      const hole = hatch && distance < hatch.radius ? Math.sqrt(hatch.radius ** 2 - distance ** 2) + .02 : 0;
      const material = wood[Math.floor(random() * wood.length)];
      const plank = (from, to) => {
        if (to > from) props.box(material, (from + to) / 2, elevation - .061, z, to - from, .126, width - .012);
      };
      if (hole) {
        plank(-limit, Math.min(limit, hatch.x - hole));
        plank(Math.max(-limit, hatch.x + hole), limit);
      } else {
        const joint = (random() - .5) * limit * 1.18;
        plank(-limit, joint - .008);
        plank(joint + .008, limit);
      }
    }
    props.add(new CylinderGeometry(deckRadius + .038, deckRadius + .07, .19, 52, 1, Boolean(hatch)),
      stone, 0, elevation - .151);
  }

  function wall(props, material, elevation, height, from, to, base = 0, top = height) {
    const geometry = new CylinderGeometry(radius, radius, top - base, 40, 4, true, from, to - from);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (from - cutStart + (to - from) * uv.getX(i)) / (cutEnd - cutStart),
        (base + (top - base) * uv.getY(i)) / height);
    }
    props.add(geometry, material, 0, elevation + (base + top) * .5);
  }

  function book(props, x, y, z, yaw, cover, width = .22, depth = .32) {
    props.box(cover, x, y + .021, z, width, .054, depth, yaw);
    props.box(paper, x, y + .023, z, width * .88, .036, depth * 1.018, yaw);
    props.box(cover, x, y + .049, z, width * 1.02, .014, depth * 1.08, yaw);
  }

  function table(props, x, y, z, width, depth) {
    props.box(wood[2], x, y + .65, z, width, .087, depth);
    for (const dx of [-width * .42, width * .42]) for (const dz of [-depth * .37, depth * .37]) {
      props.box(trim, x + dx, y + .302, z + dz, .087, .61, .088);
    }
  }

  const outsideProps = batch(entrance);
  outsideProps.round(stone, 0, -.38, 0, 3.51, 3.83, .57, 48);
  outsideProps.round(outside, 0, 3.40, 0, 2.77, 3.22, 6.85, 48);
  for (const [y, r] of [[.22, 3.24], [1.32, 3.19], [3.16, 3.08], [5.08, 2.93], [6.76, 2.86]]) {
    outsideProps.round(stone, 0, y, 0, r, r + .02, .095, 48);
  }
  for (let i = 0; i < 50; i++) {
    const angle = random() * Math.PI * 2;
    const y = .2 + random() * 6.44, r = 3.23 - y * .067;
    outsideProps.box(stone, Math.sin(angle) * r, y, Math.cos(angle) * r, .12 + random() * .28, .039, .048, angle);
  }
  for (let i = 0; i < 4; i++) outsideProps.box(stone, 0, -.28 + i * .086, 3.83 - i * .205, 1.48, .17, .27);
  for (const [x, z, size, angle] of [[-2.7, 2.83, .91, .75], [-2.2, 3.18, .56, .28],
    [2.35, 3.2, .61, .19], [2.83, 2.19, .87, .32], [1.71, 3.51, .41, 1.6]]) {
    outsideProps.add(new DodecahedronGeometry(size).scale(1.38, .56, .84), stone, x, -.36, z, angle);
  }
  outsideProps.box(stone, 0, 1.02, 3.18, 1.16, 2.14, .22);
  outsideProps.box(new MeshBasicMaterial({ color: "#1d121f" }), 0, 1.01, 3.303, .91, 1.96, .044);
  outsideProps.round(stone, 0, 6.92, 0, 3.02, 2.91, .21, 48);
  outsideProps.round(flame, 0, 7.45, 0, .39, .46, .74);
  outsideProps.round(stone, 0, 8.17, 0, .08, 1.24, .52, 12);
  for (let i = 0; i < 10; i++) {
    const theta = i * Math.PI / 5;
    outsideProps.round(iron, Math.sin(theta) * 1.01, 7.49, Math.cos(theta) * 1.01, .049, .051, 1.07);
  }
  outsideProps.flush();
  const hinges = batch(door);
  hinges.box(trim, .46, 1.01, -.02, .91, 1.96, .067);
  for (let i = -2; i < 3; i++) hinges.box(wood[4], .46 + i * .172, 1.015, .034, .157, 1.93, .052);
  for (const y of [.42, 1.68]) hinges.box(iron, .46, y, .071, .916, .079, .044);
  hinges.add(new TorusGeometry(.075, .016, 7, 18), bronze, .71, 1.04, .1);
  hinges.flush();
  const outsideFog = sprite(entrance, "#a381b9", 0, -.25, 4.65, 12.5, 1.74, .19);

  const down = batch(lower);
  floor(down, 0);
  wall(down, damp, 0, 2.95, cutStart, cutEnd);
  down.add(ring(2.84, 3.24), iron, 0, 2.96, 0);
  down.add(ring(2.94, 3.19), trim, 0, .05, 0);
  for (const angle of [cutStart, cutEnd]) {
    down.box(stone, Math.sin(angle) * 3.14, 1.46, Math.cos(angle) * 3.14, .235, 2.94, .275, angle);
  }

  const chitin = wetStone(new MeshStandardMaterial({
    color: "#704752", roughness: .26, metalness: .08,
  }), motionTime);
  for (const angle of [1.28, 1.51, 1.72, 2.02, 2.38, 2.84, 3.18, 3.65, 4.13, 4.54, 4.81]) {
    const points = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const sweep = angle + Math.sin(t * Math.PI) * .96 - t * .24;
      const r = radius - .056 - Math.sin(t * Math.PI) * .078;
      points.push(new Vector3(Math.sin(sweep) * r, .095 + t * (2.12 + .2 * Math.sin(angle * 3)), Math.cos(sweep) * r));
    }
    down.add(new TubeGeometry(new CatmullRomCurve3(points), 15, .021 + random() * .027, 5), chitin);
    if (angle < 3.8) {
      const middle = points[4];
      down.line(chitin, middle.toArray(), [middle.x * 1.023, middle.y + .39, middle.z * 1.023], .011, .019);
    }
  }

  const puddle = new MeshStandardMaterial({ color: "#703b50", metalness: .31, roughness: .22,
    transparent: true, opacity: .43, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const wetGlint = new MeshBasicMaterial({ color: "#d7aeb7", transparent: true, opacity: .27, depthWrite: false });
  for (const [x, z, size] of [[-1.42, 1.07, .73], [1.78, .92, .63], [-1.77, -1.32, .7], [.84, -2.35, .63], [1.57, -1.07, .58]]) {
    const shape = new Shape();
    shape.moveTo(-1, -.08);
    shape.bezierCurveTo(-.65, -.73, .02, -.38, .56, -.25);
    shape.bezierCurveTo(.87, -.22, 1.15, .08, .73, .3);
    shape.bezierCurveTo(.16, .64, -.32, .14, -.85, .23);
    shape.quadraticCurveTo(-1.22, .21, -1, -.08);
    const yaw = random() * 3;
    down.add(new ShapeGeometry(shape, 12).rotateX(-Math.PI / 2).scale(size, 1, size), puddle, x, .005, z, yaw);
    const thread = new CatmullRomCurve3([[-.72,.24],[-.44,.32],[-.14,.24],[.14,.09],[.32,.08]]
      .map(([px, pz]) => new Vector3(px * size, 0, pz * size)));
    down.add(new TubeGeometry(thread, 18, .009, 5), wetGlint, x, .017, z, yaw);
  }
  for (let i = 0; i < 20; i++) {
    const angle = 1.12 + i * 1.93;
    const r = 1.34 + random() * 1.43;
    const x = Math.sin(angle) * r, z = Math.cos(angle) * r;
    book(down, x, .01, z, random() * 4.7, bookColors[i % bookColors.length], .16 + random() * .16, .25 + random() * .19);
    if (i % 3 === 0) down.box(paper, x + .19, .013, z + .15, .18, .008, .29, random() * 6.2);
  }
  down.box(wood[4], -2.4, .58, -.93, 1.28, 1.13, .159, .9);
  down.box(trim, -2.35, 1.04, -.93, 1.26, .084, .3, .9);
  for (let i = 0; i < 4; i++) {
    down.line(trim, [-2.64 + i * .14, .44, -.62 + i * .015], [-2.27 + i * .13, .21, -.18 + i * .025], .047);
  }
  const chair = (x, z, yaw) => {
    down.box(wood[3], x, .114, z, .44, .088, .46, yaw);
    for (const shift of [-.17, .17]) {
      down.line(trim, [x + shift, .107, z - .05], [x + shift, .26, z + .42], .03);
      down.line(trim, [x + shift, .11, z - .08], [x + shift, .28, z - .38], .034);
    }
    down.box(trim, x, .23, z + .39, .45, .05, .08, yaw);
  };
  chair(-1.64, .2, .15);
  chair(1.82, -.78, -.21);
  down.box(trim, 2.38, .66, -1.19, .7, .093, .39, -.75);
  candle(lower, down, -2.32, 1.1, -.89, .17);
  candle(lower, down, 2.34, .71, -1.11, .13);
  candle(lower, down, 2.55, .71, -1.19, .19);
  candle(lower, down, -1.34, .016, -2.22, .115);
  down.flush();

  const steps = batch(stairs);
  const landing = batch(stairLanding);
  steps.round(iron, 0, 1.47, 0, .089, .127, 2.97, 12);
  landing.round(iron, 0, 3.274, 0, .085, .089, .638, 12);
  const railing = [];
  for (let i = 0; i < 21; i++) {
    const t = i / 20;
    const angle = .61 - t * Math.PI * 2.29;
    const y = .09 + t * (floorHeight - .07);
    const x = Math.sin(angle), z = Math.cos(angle);
    (i < 17 ? steps : landing).box(wood[i % wood.length], x * .49, y, z * .49, .245, .075, .93, angle);
    if (i % 2 === 0) steps.line(iron, [x * .91, y, z * .91], [x * .91, y + .48, z * .91], .017);
    railing.push(new Vector3(x * .91, y + .48, z * .91));
  }
  steps.add(new TubeGeometry(new CatmullRomCurve3(railing), 63, .028, 6), bronze);
  steps.flush();
  landing.flush();

  const study = batch(upper);
  const studyStairwell = new Group();
  upper.add(studyStairwell);
  const stairwell = batch(studyStairwell);
  floor(study, floorHeight, { x: 0, z: 0, radius: 1.02 });
  stairwell.add(ring(.95, 1.105, 0, Math.PI * 2), trim, 0, floorHeight + .014, 0);
  const railingSign = [];
  for (let i = 0; i < 9; i++) {
    const angle = 1.33 + i * .48;
    const x = Math.sin(angle), z = Math.cos(angle);
    stairwell.line(iron, [x, floorHeight + .015, z], [x, floorHeight + .46, z], .018);
    railingSign.push(new Vector3(x, floorHeight + .46, z));
  }
  stairwell.add(new TubeGeometry(new CatmullRomCurve3(railingSign), 24, .027, 6), bronze);
  stairwell.flush();
  const wallHeight = 3.04, windowStart = 2.13, windowEnd = 2.49;
  wall(study, dry, floorHeight, wallHeight, cutStart, windowStart);
  wall(study, dry, floorHeight, wallHeight, windowEnd, cutEnd);
  wall(study, dry, floorHeight, wallHeight, windowStart, windowEnd, 0, 1.13);
  wall(study, dry, floorHeight, wallHeight, windowStart, windowEnd, 2.53, wallHeight);
  study.add(ring(2.8, 3.24), trim, 0, floorHeight + wallHeight + .025, 0);
  for (const angle of [cutStart, cutEnd]) {
    study.box(stone, Math.sin(angle) * 3.15, floorHeight + 1.49, Math.cos(angle) * 3.15, .23, 3.03, .268, angle);
  }
  const angle = (windowStart + windowEnd) / 2;
  const wx = Math.sin(angle) * 3.13, wz = Math.cos(angle) * 3.13;
  for (const y of [1.14, 2.54]) study.box(trim, wx, floorHeight + y, wz, 1.18, .112, .16, angle);
  study.add(new PlaneGeometry(1.19, 1.41), twilight, Math.sin(angle) * 3.255, floorHeight + 1.83, Math.cos(angle) * 3.255, angle);
  for (const a of [windowStart, angle, windowEnd]) {
    study.box(iron, Math.sin(a) * 3.14, floorHeight + 1.83, Math.cos(a) * 3.14, .055, 1.41, .128, a);
  }

  table(study, -.61, floorHeight, -1.89, 1.52, .85);
  study.add(new PlaneGeometry(.71, .48).rotateX(-Math.PI / 2), chart, -.68, floorHeight + .701, -1.85, .29);
  book(study, -.18, floorHeight + .709, -2.08, -.49, bookColors[0], .25);
  candle(upper, study, -1.19, floorHeight + .70, -2.04, .18);
  for (let i = 0; i < 12; i++) {
    const x = -2.55 + (i % 5) * .31, z = -1.24 - (i % 4) * .26;
    book(study, x, floorHeight + (i > 6 ? .055 : .002), z, .11 * i, bookColors[i % 4]);
  }
  for (const [x, z, y, spin] of [[-2.49, -.83, .12, -.77], [-2.18, -.98, .082, -1.65],
    [1.28, -2.11, .072, .84], [1.5, -2.15, .073, .49], [.23, -1.96, .735, -.82]]) {
    study.add(new CylinderGeometry(.05, .056, .45, 10).rotateZ(Math.PI / 2), paper, x, floorHeight + y, z, spin);
  }
  study.box(trim, -1.52, floorHeight + 1.61, -2.56, 1.48, 1.08, .065, .55);
  study.add(new PlaneGeometry(1.39, .98), chart, -1.495, floorHeight + 1.61, -2.516, .55);
  const stoolX = 1.94, stoolZ = -1.59;
  study.box(wood[2], stoolX, floorHeight + .328, stoolZ, .47, .08, .39, .12);
  for (const dx of [-.17,.17]) for (const dz of [-.134,.134]) {
    study.line(trim, [stoolX + dx * 1.1, floorHeight, stoolZ + dz * 1.15],
      [stoolX + dx, floorHeight + .31, stoolZ + dz], .027);
  }
  study.round(wood[4], 1.92, floorHeight + .402, -1.61, .051, .041, .095, 9);
  study.line(iron, [1.95, floorHeight + .39, -1.6], [2.12, floorHeight + .425, -1.54], .015);
  for (let i = 0; i < 22; i++) {
    const x = stoolX + (random() - .5) * 1.21, z = stoolZ + (random() - .5) * 1.3;
    study.add(new CircleGeometry(.008 + random() * .018, 6).rotateX(-Math.PI / 2), iron, x, floorHeight + .005, z);
  }

  const chandelierX = .74, chandelierY = floorHeight + 2.35, chandelierZ = -.45;
  study.add(new TorusGeometry(.48, .036, 8, 36).rotateX(-Math.PI / 2), bronze, chandelierX, chandelierY, chandelierZ);
  study.line(iron, [chandelierX, chandelierY + .33, chandelierZ], [chandelierX, floorHeight + wallHeight, chandelierZ], .032);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * .4;
    const x = chandelierX + Math.sin(angle) * .47, z = chandelierZ + Math.cos(angle) * .47;
    study.line(iron, [x, chandelierY, z], [chandelierX, chandelierY + .36, chandelierZ], .016);
    candle(upper, study, x, chandelierY + .035, z, .105);
  }
  study.flush();

  const singer = new Group();
  singer.position.set(chandelierX + .16, chandelierY + .1, chandelierZ - .05);
  upper.add(singer);
  const figure = batch(singer);
  const coat = matte("#535766");
  const scarf = matte("#956269");
  const skin = matte("#b58d83", .23);
  const hair = matte("#b6aca7");
  figure.add(new SphereGeometry(.195, 13, 9).scale(.82, 1.22, .79), coat, -.048, .17, -.058);
  figure.add(new SphereGeometry(.105, 12, 9).scale(.86, 1.1, .9), skin, -.063, .448, -.007);
  figure.add(new SphereGeometry(.105, 11, 8).scale(.97, .44, .83), hair, -.066, .517, -.026);
  figure.add(new ConeGeometry(.069, .132, 10).rotateZ(Math.PI), hair, -.065, .376, .045);
  figure.add(new SphereGeometry(.037, 8, 6), skin, -.067, .441, .08);
  for (const x of [-.101, -.034]) figure.add(new SphereGeometry(.011, 7, 5), iron, x, .462, .073);
  figure.line(scarf, [-.184, .312, .042], [.057, .32, .041], .035);
  figure.line(coat, [-.165, .233, .01], [-.318, .051, .157], .044, .056);
  figure.line(coat, [.072, .251, .016], [.155, .083, .23], .04, .046);
  figure.add(new SphereGeometry(.042, 9, 6), skin, -.317, .062, .161);
  figure.add(new SphereGeometry(.04, 9, 6), skin, .157, .092, .231);
  for (const x of [-.13,.027]) {
    figure.line(coat, [x, .11, -.035], [x + .005, .044, .211], .052);
    figure.line(iron, [x + .005, .044, .211], [x + .022, -.167, .25], .038);
    figure.box(iron, x + .027, -.169, .285, .084, .062, .141);
  }
  figure.flush();
  singer.visible = false;

  const ladder = batch(lanternStairs);
  const lastSteps = batch(lanternLanding);
  const stairShaft = [];
  ladder.round(iron, lanternHatch.x, floorHeight + 1.49, lanternHatch.z, .067, .091, 3.02, 10);
  lastSteps.round(iron, lanternHatch.x, lanternHeight - .1, lanternHatch.z, .068, .069, .57, 10);
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const turn = .91 - t * Math.PI * 2.34;
    const y = floorHeight + .09 + t * (lanternHeight - floorHeight - .07);
    const x = Math.sin(turn), z = Math.cos(turn);
    (i < 15 ? ladder : lastSteps).box(wood[(i + 2) % wood.length],
      lanternHatch.x + x * .32, y, lanternHatch.z + z * .32, .19, .076, .65, turn);
    const outer = new Vector3(lanternHatch.x + x * .63, y + .44, lanternHatch.z + z * .63);
    if (i % 3 === 0) ladder.line(iron, [outer.x, y, outer.z], outer.toArray(), .017);
    stairShaft.push(outer);
  }
  ladder.add(new TubeGeometry(new CatmullRomCurve3(stairShaft), 58, .022, 6), bronze);
  ladder.flush();
  lastSteps.flush();

  const gallery = batch(lantern);
  const lanternStairwell = new Group();
  lantern.add(lanternStairwell);
  const hatchRim = batch(lanternStairwell);
  const deckRadius = lighthouseLayout.floors.lantern.radius + .05;
  floor(gallery, lanternHeight, lanternHatch, deckRadius);
  hatchRim.add(ring(.65, .73, 0, Math.PI * 2), iron, lanternHatch.x, lanternHeight + .012, lanternHatch.z);
  hatchRim.flush();
  const mullion = matte("#594b65", .19);
  const roof = matte("#51485f", .19);
  const glazing = new MeshBasicMaterial({ map: nightSkyMap(1024), color: "#d0bee2", opacity: .7,
    transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false });
  const baseY = lanternHeight;
  const paneRadius = 2.58, paneCount = 9;
  const sweep = (cutEnd - cutStart) / paneCount;
  for (let i = 0; i <= paneCount; i++) {
    const angle = cutStart + i * sweep;
    const x = Math.sin(angle), z = Math.cos(angle);
    gallery.round(mullion, x * paneRadius, baseY + 1.25, z * paneRadius, .055, .071, 2.48, 6);
    gallery.line(roof, [x * paneRadius, baseY + 2.44, z * paneRadius], [x * 1.16, baseY + 2.94, z * 1.16], .056);
    if (i === paneCount) continue;
    const axis = angle + sweep * .5;
    const chord = paneRadius * Math.cos(sweep * .5);
    const width = 2 * paneRadius * Math.sin(sweep * .5);
    const cx = Math.sin(axis) * chord, cz = Math.cos(axis) * chord;
    const pane = new PlaneGeometry(width - .06, 1.84);
    const uv = pane.attributes.uv;
    for (let vertex = 0; vertex < uv.count; vertex++) uv.setX(vertex, (i + 1 - uv.getX(vertex)) / paneCount);
    gallery.add(pane, glazing, cx, baseY + 1.265, cz, axis);
    for (const [y, height] of [[.34,.14],[1.16,.045],[2.19,.091],[2.46,.133]]) {
      gallery.box(mullion, cx, baseY + y, cz, width + .012, height, .088, axis);
    }
  }
  gallery.add(ring(2.40, 2.76), roof, 0, baseY + 2.49);
  gallery.add(new CylinderGeometry(1.18, 2.73, .48, 36, 1, true, cutStart + .32, cutEnd - cutStart - .64),
    roof, 0, baseY + 2.707);
  gallery.add(ring(1.02, 1.28), bronze, 0, baseY + 2.948);
  gallery.add(ring(paneRadius - .08, paneRadius + .08), iron, 0, baseY + .028);

  const railingPoints = [];
  for (let i = 0; i < 16; i++) {
    const angle = -.94 + i * Math.PI * 2 / 16;
    const x = Math.sin(angle) * 2.96, z = Math.cos(angle) * 2.96;
    gallery.round(iron, x, baseY + .285, z, .026, .035, .56, 6);
    railingPoints.push(new Vector3(x, baseY + .562, z));
  }
  gallery.add(new TubeGeometry(new CatmullRomCurve3(railingPoints, true), 66, .032, 6, true), mullion);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI * .2;
    gallery.round(bronze, lampBase.x + Math.sin(a) * .68, baseY + .112, lampBase.z + Math.cos(a) * .68, .035, .035, .045, 6);
  }
  const { x: lightX, z: lightZ } = lampBase;
  gallery.round(iron, lightX, baseY + .068, lightZ, .72, .803, .14, 16);
  gallery.round(bronze, lightX, baseY + .177, lightZ, .57, .683, .135, 16);
  gallery.round(mullion, lightX, baseY + .523, lightZ, .42, .53, .59, 14);
  gallery.round(bronze, lightX, baseY + .838, lightZ, .61, .545, .123, 16);
  gallery.round(iron, lightX, baseY + .908, lightZ, .558, .608, .068, 16);
  gallery.flush();

  const opticalCenter = new Vector3(lightX, baseY + 1.49, lightZ);
  const rotor = new Group();
  rotor.position.copy(opticalCenter);
  lantern.add(rotor);
  const optics = batch(rotor);
  const amber = new MeshBasicMaterial({ color: "#f0ac55", toneMapped: false });
  const lens = new MeshBasicMaterial({ color: "#fee093", transparent: true, opacity: .44, depthWrite: false, toneMapped: false });
  optics.round(bronze, 0, -.503, 0, .54, .58, .096, 28);
  for (let i = 0; i < 18; i++) {
    const tooth = i * Math.PI / 9;
    optics.box(bronze, Math.sin(tooth) * .539, -.51, Math.cos(tooth) * .539, .091, .061, .148, tooth);
  }
  optics.round(bronze, 0, .543, 0, .405, .54, .126, 28);
  optics.round(amber, 0, .626, 0, .08, .39, .104, 28);
  optics.add(new SphereGeometry(.35, 18, 12).scale(1, 1.29, 1), flame, 0, .006, 0);
  for (const y of [-.39, -.22, .22, .39]) {
    optics.add(new TorusGeometry(.47, .049, 8, 40).rotateX(-Math.PI / 2), lens, 0, y, 0);
  }
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * .4 + .32;
    optics.round(bronze, Math.sin(angle) * .48, .021, Math.cos(angle) * .48, .031, .031, 1.014, 7);
  }
  optics.add(new TorusGeometry(.505, .044, 8, 45), bronze, 0, 0, .507);
  optics.add(new SphereGeometry(.473, 24, 16).scale(1, 1, .24), lens, 0, 0, .569);
  for (const r of [.11, .194, .278, .362, .442]) {
    optics.add(new TorusGeometry(r, .016, 7, 40), amber, 0, 0, .665 - r * .19);
  }
  optics.flush();
  const lampGlow = sprite(lantern, "#ecac6c", lightX, opticalCenter.y, lightZ, 2.7, 2.7, .28);
  const beam = createLighthouseBeam(opticalCenter, 11, 1.48, 1.18);
  beam.mesh.renderOrder = 2;
  const crestMist = sprite(lantern, "#ad8bc1", 0, baseY + 1.13, -4.25, 8.6, .72, .18);
  const beamDirection = new Vector3();
  const lampLight = new PointLight("#ffd198", 17, 7.8, 1.88);
  lampLight.position.copy(opticalCenter);
  const spot = new SpotLight("#ffda9d", 36, 11, .22, .78, 1.72);
  spot.position.copy(opticalCenter);
  lantern.add(beam.mesh, lampLight, spot, spot.target);

  const steam = Array.from({ length: 5 }, (_, i) =>
    sprite(upper, "#bdb8c5", 1.92, floorHeight + .45, -1.61, .24, .33, .17 - i * .016));
  const blade = new PointLight("#9fa7e7", .8, 6.3, 1.65);
  blade.position.set(wx * .93, floorHeight + 1.93, wz * .93);
  upper.add(blade);
  const lowerLight = new PointLight("#ffb67e", 12, 6.2, 1.76);
  lowerLight.position.set(-1.6, 1.46, .22);
  const seep = new PointLight("#da7d9e", 3.45, 4.9, 1.83);
  seep.position.set(1.74, .87, -1.92);
  lower.add(lowerLight, seep);
  const studyLight = new PointLight("#ffcf9c", 14, 7.8, 1.74);
  studyLight.position.set(chandelierX, chandelierY - .15, chandelierZ);
  upper.add(studyLight);
  const drips = [[-2.46, -1.62, .5], [2.32, -1.82, 1.3], [1.16, -2.74, 3.05]].map(([x, z, offset]) => {
    const mesh = new Mesh(new SphereGeometry(.016, 7, 5), new MeshBasicMaterial({ color: "#bc9fbc" }));
    mesh.scale.y = 1.9;
    mesh.position.set(x, 2.29, z);
    lower.add(mesh);
    return { mesh, offset };
  });

  return {
    entrance, door, lower, upper, lantern, stairs, stairLanding, studyStairwell,
    lanternStairs, lanternLanding, lanternStairwell, singer,
    move(time, camera) {
      motionTime.value = time;
      outsideFog.position.x = Math.sin(time * .28) * 1.02;
      wetGlint.opacity = .24 + Math.sin(time * 1.7) * .063;
      lowerLight.intensity = 12 + Math.sin(time * 4.9) * .58 + Math.sin(time * 9.1) * .22;
      seep.intensity = 3.45 + Math.sin(time * 1.19) * .65;
      blade.intensity = .55 + 3.1 * Math.max(0, Math.sin(time * .38 + .42)) ** 16;
      if (lantern.visible) {
        rotor.rotation.y = -.55 + time * .38;
        beamDirection.set(Math.sin(rotor.rotation.y), -.115, Math.cos(rotor.rotation.y)).normalize();
        spot.target.position.copy(opticalCenter).addScaledVector(beamDirection, 8);
        lampGlow.material.opacity = .24 + Math.sin(time * 2.45) * .027;
        crestMist.position.x = Math.sin(time * .19) * 1.9;
        beam.move(camera, beamDirection);
      }
      for (const { wick, halo, phase } of candles) {
        const flicker = Math.sin(time * 8 + phase) * .21 + Math.sin(time * 5 + phase * 1.8) * .09;
        wick.scale.y = 1.5 + flicker;
        halo.material.opacity = .24 + flicker * .21;
      }
      steam.forEach((wisp, i) => {
        const t = (time * .38 + i * .2) % 1;
        wisp.position.set(1.92 + t * t * .25, floorHeight + .46 + t * .75, -1.61 + Math.sin(t * 3.6) * .12);
        wisp.scale.set(.12 + t * .3, .24 + t * .18, 1);
        wisp.material.opacity = Math.sin(t * Math.PI) * .24;
      });
      for (const { mesh, offset } of drips) {
        const fall = (time + offset) % 4.7;
        mesh.visible = fall < .84;
        mesh.position.y = 2.41 - fall * fall * 3.4;
      }
      singer.rotation.y = Math.sin(time * .71) * .08;
    },
  };
}
