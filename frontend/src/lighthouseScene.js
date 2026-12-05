import { Color, DirectionalLight, FogExp2, HemisphereLight, PointLight, Scene } from "three";
import { mountLighthouseViewport } from "./lighthouseViewport.js";
import { buildLighthouseAtmosphere } from "./lighthouseAtmosphere.js";
import { buildLighthouseIsland, lampPosition } from "./lighthouseIsland.js";

export function createLighthouseScene(host, openingView, onUnavailable) {
  const scene = new Scene();
  scene.background = new Color("#151121");
  scene.fog = new FogExp2("#58436b", .012);
  scene.add(new HemisphereLight("#e3d3ff", "#5a325b", 1.68));
  const moonlight = new DirectionalLight("#e9d8ff", 1.48);
  moonlight.position.set(-12, 15, 3);
  scene.add(moonlight);
  const light = new PointLight("#ffc38a", 16, 8.5, 1.85);
  light.position.copy(lampPosition);
  scene.add(light, buildLighthouseIsland());
  const atmosphere = buildLighthouseAtmosphere();
  scene.add(atmosphere.group);

  return mountLighthouseViewport(host, openingView, onUnavailable, {
    scene, label: "Остров с маяком. Перетащите для поворота, прокрутите для приближения.",
    move(phase, camera) {
      atmosphere.move(phase, camera);
      light.intensity = 16 + Math.sin(phase * 2.45) * .55;
    },
  });
}
