import { Color, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Shape, ShapeGeometry } from "three";

const paths = [
  [-7.6, 6.2, 0.0, 5.3], [-7.1, 6.6, 0.35, 4.9], [-6.6, 7.1, 0.8, 5.1], [-7.4, 5.7, 1.18, 5.7],
  [-5.7, -2.9, 3.2, 6.3], [-4.7, -3.6, 3.65, 6.7], [-6.4, -2.55, 4.05, 6.1],
  [-.95, 4.45, 6.1, 6.5], [-1.1, 4.7, 6.62, 6.0], [-.3, 5.0, 7.03, 6.2],
  [-10.2, 10.1, 8.45, 4.6], [-9.7, 10.5, 9.0, 5.05],
];

function pennant(x, z, color, phase) {
  const geometry = new PlaneGeometry(1, 1, 14, 3);
  const { position, uv } = geometry.attributes;
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide }));
  mesh.position.set(x + .078, 2.03, z);
  mesh.rotation.y = .34;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  function move(seconds) {
    const breeze = .68 + .32 * Math.sin(seconds * .92 + phase);
    for (let i = 0; i < position.count; i++) {
      const length = uv.getX(i);
      const height = uv.getY(i) - .5;
      const wave = length * 8.5 - seconds * 5 + phase;
      position.setXYZ(i,
        length * (.92 + .16 * breeze),
        height * .37 * (1 - .95 * length) - length * .09 + Math.sin(wave) * length * .12 * breeze,
        .18 * Math.sin(wave + .5) * length * breeze);
    }
    position.needsUpdate = true;
  }
  move(0);
  return { mesh, move };
}

export function createHarborWind() {
  const group = new Group();
  const pennants = [
    pennant(-2.95, -3.9, "#ad674e", .7),
    pennant(7.22, 5.91, "#d4ad6b", 1.64),
    pennant(9.98, -7.26, "#758a70", 3.45),
  ];
  group.add(...pennants.map(({ mesh }) => mesh));
  const outline = new Shape();
  outline.moveTo(-.5, 0);
  outline.quadraticCurveTo(-.15, -.31, .49, .03);
  outline.quadraticCurveTo(.12, .26, -.5, 0);
  const leaves = new InstancedMesh(new ShapeGeometry(outline, 5),
    new MeshBasicMaterial({ side: DoubleSide }), paths.length);
  const transform = new Object3D();
  const colors = ["#98632e", "#c18846", "#b99e59", "#7d774c", "#b4764e"];
  const tint = new Color();
  // Instances are animated across the quay, so their initial bounds cannot be used for culling.
  leaves.frustumCulled = false;
  leaves.visible = false;
  leaves.raycast = () => {};
  group.add(leaves);

  return {
    group,
    leaves,
    move(seconds) {
      for (const flag of pennants) flag.move(seconds);
      let drawn = 0;
      for (const [index, [x, z, offset, distance]] of paths.entries()) {
        const cycle = (seconds + 9.1 - offset) % 12.5;
        const duration = 3.25 + (index % 4) * .32;
        if (cycle >= duration) continue;
        const t = cycle / duration;
        const phase = index * 1.47;
        const sway = Math.sin(t * 11 + phase);
        const lift = Math.sin(t * Math.PI);
        transform.position.set(x + t * distance + sway * .13,
          .27 + lift * (.52 + (index % 3) * .29) + sway * .15 * lift,
          z - t * (1.45 + (index % 3) * .42) + sway * .26);
        transform.rotation.set(.85 + t * 9.8 + phase, .4 + sway * .9, phase + t * 7.0);
        transform.scale.setScalar((.26 + (index % 4) * .038) * Math.min(1, t * 9, (1 - t) * 7));
        transform.updateMatrix();
        leaves.setMatrixAt(drawn, transform.matrix);
        leaves.setColorAt(drawn, tint.set(colors[index % colors.length]));
        drawn++;
      }
      leaves.count = drawn;
      leaves.visible = drawn > 0;
      if (drawn) {
        leaves.instanceMatrix.needsUpdate = true;
        leaves.instanceColor.needsUpdate = true;
      }
    },
  };
}
