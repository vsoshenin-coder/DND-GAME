import pirateUrl from "./assets/miran-pirate.glb?url";
import drakkarUrl from "./assets/miran-drakkar.glb?url";
import shipUrl from "./assets/miran-ship.glb?url";
import fishingUrl from "./assets/miran-fishing.glb?url";

export const harborShips = [
  {
    url: pirateUrl, position: [4.7, -11.77], length: 13.8, yaw: Math.PI / 2, waterline: 20,
    moorings: [[0.75, 0.32, -7.65], [8.7, 0.32, -7.65]],
    title: "Pirate Ship for Battle", author: "daydev",
    source: "https://sketchfab.com/3d-models/pirate-ship-for-battle-df4c3435b1804be2ab22751982dd3602",
  },
  {
    url: drakkarUrl, position: [4.35, 16.45], length: 11.2, yaw: -Math.PI / 2, waterline: -0.68, shadeLift: 0.155,
    title: "Viking Drakkar Ship", author: "Ismaele.Giraldo",
    source: "https://sketchfab.com/3d-models/viking-drakkar-ship-1bc700e554e949b5b668cef84cc69f0c",
  },
  {
    url: shipUrl, position: [0.35, 1.47], length: 4.05, yaw: -Math.PI / 2, waterline: -0.32,
    title: "Ship", author: "Neooguz",
    source: "https://sketchfab.com/3d-models/ship-6ea58eddc58749f6b23d4e332a3228e5",
  },
  {
    url: fishingUrl, position: [8.25, 1.49], length: 4, yaw: 0, waterline: -43,
    title: "Fishing Ship game-ready asset", author: "Dominik Biały",
    source: "https://sketchfab.com/3d-models/fishing-ship-game-ready-asset-f791868a8b5f4996a49a3c8cd99336f6",
  },
];
