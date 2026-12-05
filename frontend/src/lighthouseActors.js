import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from "three";
import { makeActor } from "./stageActor.js";
import { lighthouseMovement, lighthousePosition } from "./tavernMovement.js";

const colors = ["#4c8586", "#a05b54", "#7d6593", "#75854d", "#5378a2", "#976480", "#8c784d", "#5a7970"];

function nameplate(name) {
  const drawing = document.createElement("canvas");
  drawing.width = 256;
  drawing.height = 64;
  const ink = drawing.getContext("2d");
  ink.font = "600 34px Georgia";
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.lineWidth = 6;
  ink.lineJoin = "round";
  ink.strokeStyle = "#281b2b";
  ink.fillStyle = "#ffecd0";
  ink.strokeText(name, 128, 33, 241);
  ink.fillText(name, 128, 33, 241);
  const map = new CanvasTexture(drawing);
  map.colorSpace = SRGBColorSpace;
  const text = new Sprite(new SpriteMaterial({ map, depthWrite: false, toneMapped: false }));
  text.scale.set(1.6, .4, 1);
  text.position.y = 1.65;
  return text;
}

export function createLighthouseActors(rooms) {
  const actors = new Map();
  let previous = 0;

  function remove(actor) {
    actor.removeFromParent();
    const materials = new Set();
    actor.traverse((part) => {
      if (!part.material) return;
      if (!part.isSprite) part.geometry.dispose();
      part.material.map?.dispose();
      materials.add(part.material);
    });
    materials.forEach((material) => material.dispose());
  }

  function settle(record) {
    const { actor, target } = record;
    rooms[target.floor].add(actor);
    actor.position.set(target.x, lighthouseMovement(target.floor).layout.elevation, target.z);
    record.path = [];
  }

  return {
    positionOnFloor(playerId, floor) {
      const record = actors.get(playerId);
      return record?.target.floor === floor ? record.actor.position : null;
    },
    set(players, playerId, animate) {
      const live = new Set();
      for (const [index, player] of players.entries()) {
        live.add(player.id);
        const target = lighthousePosition(player, index);
        const own = player.id === playerId;
        let record = actors.get(player.id);
        if (!record || record.name !== player.name || record.own !== own) {
          if (record) remove(record.actor);
          const actor = makeActor(colors[index % colors.length], own);
          actor.scale.setScalar(.55);
          actor.add(nameplate(player.name));
          record = { actor, target, name: player.name, own };
          actors.set(player.id, record);
          settle(record);
        } else if (target.floor !== record.target.floor || target.x !== record.target.x || target.z !== record.target.z) {
          const currentFloor = record.target.floor;
          record.target = target;
          const { position } = record.actor;
          const path = animate && currentFloor === target.floor
            && lighthouseMovement(currentFloor).route(position, target);
          if (path) record.path = path;
          else settle(record);
        }
      }
      for (const [id, record] of actors) {
        if (live.has(id)) continue;
        remove(record.actor);
        actors.delete(id);
      }
    },
    settle() {
      for (const record of actors.values()) if (record.path.length) settle(record);
    },
    move(time) {
      const step = Math.min(.1, time - previous) * 2.45;
      previous = time;
      if (step <= 0) return;
      for (const { actor, path } of actors.values()) {
        let remaining = step;
        while (path.length && remaining > 0) {
          const point = path[0];
          const dx = point.x - actor.position.x, dz = point.z - actor.position.z;
          const distance = Math.hypot(dx, dz);
          if (distance <= remaining) {
            actor.position.x = point.x;
            actor.position.z = point.z;
            path.shift();
            remaining -= distance;
          } else {
            actor.rotation.y = Math.atan2(dx, dz);
            actor.position.x += dx * remaining / distance;
            actor.position.z += dz * remaining / distance;
            remaining = 0;
          }
        }
      }
    },
  };
}
