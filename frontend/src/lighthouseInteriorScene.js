import { Color, DirectionalLight, HemisphereLight, Plane, Raycaster, Scene, Vector2, Vector3 } from "three";
import { mountLighthouseViewport } from "./lighthouseViewport.js";
import { buildLighthouseInteriorSet } from "./lighthouseInteriorSet.js";
import { createLighthouseActors } from "./lighthouseActors.js";
import { lighthouseLevels, lighthouseMovement } from "./tavernMovement.js";

const levels = ["entrance", ...lighthouseLevels];

export function createLighthouseInterior(host, initial, revealed, onUnavailable) {
  const scene = new Scene();
  scene.background = new Color("#211a26");
  scene.add(new HemisphereLight("#c0b3d3", "#5d3b53", 1.34));
  const fill = new DirectionalLight("#e3bdb6", .65);
  fill.position.set(1, 5, 6);
  scene.add(fill);
  const rooms = buildLighthouseInteriorSet();
  const actors = createLighthouseActors(rooms);
  scene.add(rooms.entrance, ...lighthouseLevels.map((floor) => rooms[floor]),
    rooms.stairs, rooms.stairLanding, rooms.lanternStairs, rooms.lanternLanding);
  rooms.singer.visible = revealed;

  function show(level) {
    rooms.entrance.visible = level === "entrance";
    for (const floor of lighthouseLevels) rooms[floor].visible = level === floor;
    rooms.stairs.visible = level === "lower";
    rooms.stairLanding.visible = level === "lower" || level === "upper";
    rooms.lanternStairs.visible = level === "upper";
    rooms.lanternLanding.visible = level === "upper" || level === "lantern";
    fill.color.set(level === "entrance" ? "#bcb2e8" : "#e3bdb6");
    fill.intensity = level === "entrance" ? 1.25 : .65;
    if (level === "entrance") rooms.door.rotation.y = 0;
  }

  let level = initial.level;
  let followedPlayer = null;
  const focusPoint = new Vector3();
  function focusOn(floor) {
    const position = actors.positionOnFloor(followedPlayer, floor);
    if (!position) return null;
    // Keep enough of the room in view as the actor approaches its edges.
    return focusPoint.set(position.x * .72, position.y + 1.05, position.z * .72);
  }

  show(level);
  const viewport = mountLighthouseViewport(host, initial, onUnavailable, {
    scene,
    label: "Маяк в разрезе. Перетащите для поворота, прокрутите для приближения.",
    limits: { minDistance: 2.35, maxDistance: 19, minPolarAngle: .53, maxPolarAngle: 1.56,
      minAzimuthAngle: -.62, maxAzimuthAngle: .68 },
    focus: () => focusOn(level),
    move(time, camera) {
      rooms.move(time, camera);
      actors.move(time);
    },
  });
  const pointer = new Vector2();
  const ray = new Raycaster();
  const floorPlane = new Plane(new Vector3(0, 1, 0));
  const floorPoint = new Vector3();
  const portals = {
    entrance: [{ to: "lower", meshes: [rooms.door] }],
    lower: [{ to: "upper", meshes: [rooms.stairs, rooms.stairLanding] }],
    upper: [
      { to: "lower", meshes: [rooms.studyStairwell, rooms.stairLanding], hatch: true },
      { to: "lantern", meshes: [rooms.lanternStairs, rooms.lanternLanding] },
    ],
    lantern: [{ to: "upper", meshes: [rooms.lanternStairwell, rooms.lanternLanding], hatch: true }],
  };
  const blockers = Object.fromEntries(levels.map((floor) => [floor, rooms[floor].children.filter((object) =>
    object.isMesh && !object.material.transparent)]));

  function portalAt(x, y) {
    const bounds = viewport.canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    pointer.set((x - bounds.left) / bounds.width * 2 - 1, 1 - (y - bounds.top) / bounds.height * 2);
    ray.setFromCamera(pointer, viewport.camera);
    let nearest = Infinity;
    let destination = null;
    for (const { to, meshes, hatch } of portals[level]) {
      const [hit] = ray.intersectObjects(meshes, true);
      let distance = hit?.distance ?? Infinity;
      if (hatch) {
        const { layout } = lighthouseMovement(level);
        const hole = layout.circles.find((circle) => circle.to === to);
        floorPlane.constant = -(layout.elevation + .025);
        if (ray.ray.intersectPlane(floorPlane, floorPoint)
          && Math.hypot(floorPoint.x - hole.x, floorPoint.z - hole.z) <= hole.radius) {
          distance = Math.min(distance, ray.ray.origin.distanceTo(floorPoint));
        }
      }
      if (distance < nearest) {
        nearest = distance;
        destination = to;
      }
    }
    if (!destination) return null;
    const [occlusion] = ray.intersectObjects(blockers[level]);
    return occlusion && occlusion.distance + .018 < nearest ? null : destination;
  }

  function moveBetween(next, onArrival) {
    const previous = level;
    const from = levels.indexOf(previous), to = levels.indexOf(next.level);
    if (Math.abs(to - from) > 1) {
      const step = levels[from + Math.sign(to - from)];
      const y = lighthouseMovement(step).layout.elevation;
      moveBetween({ level: step, target: [0, y + 1.24, -.18], offset: next.offset },
        () => queueMicrotask(() => moveBetween(next, onArrival)));
      return;
    }

    const sameFloor = from === to;
    const doorway = previous === "entrance" || next.level === "entrance";
    const bottom = levels[Math.min(from, to)], top = levels[Math.max(from, to)];
    const target = focusOn(next.level)?.toArray() ?? next.target;
    viewport.moveTo({ ...next, target }, {
      duration: sameFloor ? 720 : doorway ? 1400 : 1750,
      onProgress(t) {
        if (t === 1) {
          level = next.level;
          show(level);
          onArrival();
        } else if (!sameFloor && doorway) {
          const doorTime = previous === "entrance" ? t : 1 - t;
          show(doorTime < .51 ? "entrance" : "lower");
          rooms.door.rotation.y = -1.32 * Math.min(1, doorTime * 2.4);
        } else if (!sameFloor) {
          const climb = from < to ? t : 1 - t;
          show(climb < .84 ? bottom : top);
          rooms[top].visible = climb > .31;
          if (bottom === "lower") {
            rooms.stairs.visible = true;
            rooms.stairLanding.visible = true;
            rooms.lanternStairs.visible = false;
            rooms.lanternLanding.visible = false;
          } else {
            rooms.lanternStairs.visible = true;
            rooms.lanternLanding.visible = true;
          }
        }
      },
    });
  }

  return {
    get motion() { return viewport.motion; },
    setMotion(enabled) {
      if (!enabled) actors.settle();
      viewport.setMotion(enabled);
    },
    setActors(players, playerId) {
      actors.set(players, playerId, viewport.motion);
      viewport.invalidate();
    },
    follow(playerId) {
      if (followedPlayer === playerId) return;
      followedPlayer = playerId;
      viewport.invalidate();
    },
    portalAt,
    setRevealed(enabled) {
      rooms.singer.visible = enabled;
      viewport.invalidate();
    },
    moveTo: moveBetween,
    dispose: viewport.dispose,
  };
}
