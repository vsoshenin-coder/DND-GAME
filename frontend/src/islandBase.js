import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial } from "three";

export function createIslandBase(shoreline, capHeight = 0.105) {
  const heightOffset = capHeight - 0.105;
  const positions = [];
  const colors = [];
  const dampStone = new Color("#526265");
  const sand = new Color("#9a8059");
  const rings = [shoreline.map(([x, y, z]) => [x * 0.982, y + 0.014, z * 0.982])];
  const strata = [
    // Scale, height, center offset, erosion amplitude, and stone color.
    [0.977, 0.045, 0, 0, 0.014, "#778080"],
    [0.948, -0.24, -0.022, 0.02, 0.045, "#666c64"],
    [0.884, -0.55, -0.065, 0.06, 0.081, "#505b5a"],
    [0.795, -0.97, -0.12, 0.12, 0.108, "#4e5655"],
    [0.65, -1.41, -0.16, 0.2, 0.105, "#404d4d"],
    [0.42, -1.87, -0.23, 0.28, 0.1, "#364547"],
    [0.21, -2.23, -0.3, 0.34, 0.061, "#2e3c40"],
  ];
  const rimColors = shoreline.map(([, , , tint]) => new Color(tint).multiplyScalar(0.8));
  const tones = [rimColors];

  strata.forEach(([radius, height, shiftX, shiftZ, erosion, tint], layer) => {
    rings.push(shoreline.map(([x, , z], index) => {
      const ridge = Math.sin(index * 0.67 + layer * 1.15);
      const fine = Math.cos(index * 1.73 - layer * 0.83);
      const size = radius + erosion * (ridge * 0.55 + fine * 0.3);
      return [
        x * size + shiftX,
        height + heightOffset + erosion * (ridge + fine * 0.8),
        z * size + shiftZ,
      ];
    }));
    tones.push(rimColors.map((edge, index) =>
      new Color(tint)
        .lerp(edge, layer === 0 ? 0.34 : (layer === 1 ? 0.12 : 0.025))
        .multiplyScalar(0.89 + 0.15 * Math.sin(index * 1.54 + layer * 0.84)),
    ));
  });

  function triangle(a, b, c, colorA, colorB, colorC) {
    positions.push(...a, ...b, ...c);
    for (const color of [colorA, colorB, colorC]) colors.push(color.r, color.g, color.b);
  }

  const inside = shoreline.map(([x, , z]) => [x * 0.84, capHeight, z * 0.84]);
  const topTone = rimColors.map((tint) => tint.clone().lerp(sand, 0.27));
  const underside = new Color("#263437");
  for (let index = 0; index < shoreline.length; index += 1) {
    const next = (index + 1) % shoreline.length;
    triangle([0, capHeight, 0], inside[next], inside[index], dampStone, topTone[next], topTone[index]);
    triangle(inside[index], inside[next], rings[0][index], topTone[index], topTone[next], rimColors[index]);
    triangle(inside[next], rings[0][next], rings[0][index], topTone[next], rimColors[next], rimColors[index]);

    for (let layer = 0; layer < rings.length - 1; layer += 1) {
      const top = rings[layer];
      const bottom = rings[layer + 1];
      const upperTone = tones[layer];
      const lowerTone = tones[layer + 1];
      if ((index + layer) % 2 === 0) {
        triangle(top[index], top[next], bottom[index], upperTone[index], upperTone[next], lowerTone[index]);
        triangle(top[next], bottom[next], bottom[index], upperTone[next], lowerTone[next], lowerTone[index]);
      } else {
        triangle(top[index], top[next], bottom[next], upperTone[index], upperTone[next], lowerTone[next]);
        triangle(top[index], bottom[next], bottom[index], upperTone[index], lowerTone[next], lowerTone[index]);
      }
    }
    triangle(rings.at(-1)[index], rings.at(-1)[next], [-0.31, -2.42 + heightOffset, 0.38],
      tones.at(-1)[index], tones.at(-1)[next], underside);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
}
