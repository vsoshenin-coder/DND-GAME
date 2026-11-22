const eyeHeight = 1.76;
const viewpoints = [
  ["quay", "На набережной", "на набережную", -4.25, 8.35, 0.6, -0.13],
  ["market", "У портовой конторы", "к портовой конторе", -4.4, -0.9, -0.88, -0.09],
  ["stone-pier", "На каменном пирсе", "на каменный пирс", 7.7, -6.5, -0.6, 0.07],
  ["wooden-dock", "На деревянном причале", "на деревянный причал", 4.85, 5, -1.17, -0.13],
  ["warehouses", "У складов", "к складам", -10.15, 4.6, -2.22, -0.12],
  ["outer-dock", "На дальних мостках", "на дальние мостки", 10.85, -0.88, -1.91, -0.18],
  ["breakwater", "На волноломе", "на волнолом", 9, 10.8, -2.47, 0.06],
];

export const harborViewpoints = viewpoints.map(([id, label, destination, x, z, yaw, pitch]) => ({
  id, label, destination, position: [x, eyeHeight, z], yaw, pitch,
}));

const nodes = {
  ...Object.fromEntries(viewpoints.map(([id, , , x, z]) => [id, [x, z]])),
  "north-landing": [-3.75, -6.5],
  "dock-landing": [-3.75, 5],
  "yard-crossing": [-3.75, 3.65],
  "yard-turn": [-10.15, 3.65],
  "south-landing": [-3.75, 10.8],
  "outer-crossing": [10.85, 5],
  "outer-landing": [10.85, 10.8],
};

const links = [
  ["stone-pier", "north-landing"], ["north-landing", "market"], ["market", "yard-crossing"],
  ["yard-crossing", "yard-turn"], ["yard-turn", "warehouses"], ["yard-crossing", "dock-landing"],
  ["dock-landing", "quay"], ["quay", "south-landing"], ["south-landing", "breakwater"],
  ["breakwater", "outer-landing"], ["outer-landing", "outer-crossing"],
  ["outer-crossing", "outer-dock"], ["outer-crossing", "wooden-dock"], ["wooden-dock", "dock-landing"],
];

const distance = ([x, z], [u, v]) => Math.hypot(x - u, z - v);

export function harborCameraRoute(origin, destinationId) {
  const start = [origin.x, origin.z];
  // When travel is interrupted, resume from the nearest point on the walkway.
  let nearest;
  for (const [a, b] of links) {
    const [x, z] = nodes[a];
    const dx = nodes[b][0] - x, dz = nodes[b][1] - z;
    const t = Math.min(1, Math.max(0, ((start[0] - x) * dx + (start[1] - z) * dz) / (dx * dx + dz * dz)));
    const point = [x + t * dx, z + t * dz];
    const gap = distance(start, point);
    if (!nearest || gap < nearest.gap) nearest = { point, gap, a, b };
  }

  const points = { ...nodes, start: nearest.point };
  const edges = [...links, ["start", nearest.a], ["start", nearest.b]];
  const pending = new Set(Object.keys(points));
  const costs = { start: 0 };
  const previous = {};
  while (pending.size) {
    const current = [...pending].reduce((best, id) => (costs[id] ?? Infinity) < (costs[best] ?? Infinity) ? id : best);
    if (current === destinationId) break;
    pending.delete(current);
    for (const [a, b] of edges) {
      const next = a === current ? b : b === current ? a : null;
      if (!pending.has(next)) continue;
      const cost = costs[current] + distance(points[current], points[next]);
      if (cost >= (costs[next] ?? Infinity)) continue;
      costs[next] = cost;
      previous[next] = current;
    }
  }

  const path = [];
  for (let id = destinationId; id; id = previous[id]) path.unshift(points[id]);
  return path.map(([x, z]) => [x, eyeHeight, z]);
}
