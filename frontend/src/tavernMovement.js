import tavernLayout from "./tavernLayout.json";
import harborLayout from "./harborLayout.json";
import lighthouseLayout from "./lighthouseLayout.json";

function createMovement(layout) {
  const [left, right, back, front] = layout.bounds;
  const { step, clearance, obstacles, spawns } = layout;
  const columns = Math.floor((right - left) / step) + 1;
  const rows = Math.floor((front - back) / step) + 1;
  const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const footprint = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];
  const boundaries = layout.surfaces && [0, 2].map((axis) => [...new Set([
    layout.bounds[axis], layout.bounds[axis + 1],
    ...layout.surfaces.flatMap(({ rect }) => [-clearance, 0, clearance].flatMap((delta) =>
      [rect[axis] + delta, rect[axis + 1] + delta])),
    ...obstacles.flatMap(({ rect }) => [rect[axis] - clearance, rect[axis + 1] + clearance]),
  ])]);

  function position(player, index) {
    if (player.position) return player.position;
    const [x, z] = spawns[index % spawns.length];
    return { x, z, version: 0 };
  }

  function isWalkable({ x, z }) {
    return x >= left && x <= right && z >= back && z <= front &&
      (!layout.radius || x * x + z * z <= (layout.radius - clearance) ** 2) &&
      !layout.circles?.some((circle) => (x - circle.x) ** 2 + (z - circle.z) ** 2 < (circle.radius + clearance) ** 2) &&
      (!layout.surfaces || footprint.every(([dx, dz]) =>
        layout.surfaces.some(({ rect: [x1, x2, z1, z2] }) =>
          x + dx * clearance >= x1 && x + dx * clearance <= x2 &&
          z + dz * clearance >= z1 && z + dz * clearance <= z2))) &&
      !obstacles.some(({ rect: [x1, x2, z1, z2] }) =>
        x > x1 - clearance && x < x2 + clearance && z > z1 - clearance && z < z2 + clearance);
  }

  function positionOf(column, row) {
    return { x: left + column * step, z: back + row * step };
  }

  function clearSegment(from, to) {
    if (boundaries) {
      const dx = to.x - from.x, dz = to.z - from.z;
      const walkableAt = (t) => isWalkable({ x: from.x + dx * t, z: from.z + dz * t });
      const crossings = [1];
      for (const [index, axis] of ["x", "z"].entries()) {
        const delta = to[axis] - from[axis];
        if (delta === 0) continue;
        for (const edge of boundaries[index]) {
          const t = (edge - from[axis]) / delta;
          if (t > 0 && t < 1) crossings.push(t);
        }
      }
      crossings.sort((a, b) => a - b);
      let last = 0;
      for (const t of crossings) {
        if (!walkableAt((last + t) / 2) || !walkableAt(t)) return false;
        last = t;
      }
      return true;
    }
    const pieces = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.09);
    for (let part = 1; part <= pieces; part++) {
      const t = part / pieces;
      if (!isWalkable({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t })) return false;
    }
    return true;
  }

  const distances = (point, cell) => Math.hypot(point.x - cell.x, point.z - cell.z);
  const cells = Array.from({ length: rows * columns }, (_, index) => positionOf(index % columns, Math.floor(index / columns)));
  const walkable = cells.map(isWalkable);

  function closestCell(point) {
    let closest = -1;
    let distance = Infinity;
    for (const [index, cell] of cells.entries()) {
      if (!walkable[index]) continue;
      const candidate = distances(point, cell);
      if (candidate < distance && clearSegment(point, cell)) {
        closest = index;
        distance = candidate;
      }
    }
    return closest;
  }

  function route(from, to) {
    if (!isWalkable(to)) return null;
    if (clearSegment(from, to)) return [to];
    const start = closestCell(from);
    const end = closestCell(to);
    if (start < 0 || end < 0) return null;

    const parents = new Int32Array(cells.length).fill(-1);
    const queue = [start];
    parents[start] = start;
    for (let head = 0; head < queue.length && parents[end] === -1; head++) {
      const current = queue[head];
      const row = Math.floor(current / columns);
      const column = current % columns;
      for (const [dx, dz] of directions) {
        const nextColumn = column + dx;
        const nextRow = row + dz;
        if (nextColumn < 0 || nextColumn >= columns || nextRow < 0 || nextRow >= rows) continue;
        const next = nextRow * columns + nextColumn;
        if (parents[next] !== -1 || !walkable[next] || !clearSegment(cells[current], cells[next])) continue;
        parents[next] = current;
        queue.push(next);
      }
    }
    if (parents[end] === -1) return null;
    const path = [to];
    for (let index = end; index !== start; index = parents[index]) path.push(cells[index]);
    path.push(cells[start]);
    path.reverse();

    const shortened = [];
    let origin = from;
    for (let index = 0; index < path.length;) {
      let next = index;
      while (next + 1 < path.length && clearSegment(origin, path[next + 1])) next++;
      origin = path[next];
      shortened.push(origin);
      index = next + 1;
    }
    return shortened;
  }
  return { layout, position, isWalkable, route };
}

const tavern = createMovement(tavernLayout);
let harbor;
export const stageMovement = (isHarbor) => isHarbor ? (harbor ??= createMovement(harborLayout)) : tavern;

const lighthouseFloors = Object.fromEntries(Object.entries(lighthouseLayout.floors)
  .map(([floor, layout]) => [floor, createMovement({ ...lighthouseLayout, ...layout })]));
export const lighthouseLevels = Object.keys(lighthouseFloors);

export function lighthouseMovement(floor) {
  return lighthouseFloors[floor];
}

export function lighthouseStairDestination(from, to) {
  const { layout } = lighthouseMovement(from);
  if (!layout.circles.some((circle) => circle.to === to)) return null;
  const destination = lighthouseMovement(to).layout;
  const [x, z] = destination.landingFrom?.[from] ?? destination.landing;
  return { floor: to, x, z };
}

export function lighthousePosition(player, index) {
  const point = { floor: "lower", ...lighthouseFloors.lower.position(player, index) };
  const movement = lighthouseMovement(point.floor);
  if (movement.isWalkable(point)) return point;
  const [x, z] = movement.layout.landing;
  return { ...point, x, z };
}
