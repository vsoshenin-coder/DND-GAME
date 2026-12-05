import React, { useEffect, useRef, useState } from "react";
import { lighthouseLevels, lighthouseMovement, lighthousePosition, lighthouseStairDestination, stageMovement } from "./tavernMovement.js";

const moves = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] };
const floorLabels = { lower: "Первый", upper: "Второй", lantern: "Третий" };
const noStairs = [];

export function TavernBoard({ harbor, onSelectPlayer, ...props }) {
  return <StageBoard {...props} onSelectPlayer={onSelectPlayer} movement={stageMovement(harbor)}
    theme={harbor ? "harbor" : undefined} title={harbor ? "План гавани" : "План зала"}
    instructions={onSelectPlayer ? "Выберите фишку и перетащите её на свободное место."
      : harbor ? "Перетащите свою фишку на набережную или мостки." : "Перетащите свою фишку или выберите место на полу."} />;
}

export function LighthouseBoard({ floor, onFloorChange, players, playerId, onMove, ...props }) {
  const movement = lighthouseMovement(floor);
  const party = players.map((player, index) => ({ ...player, position: lighthousePosition(player, index) }));
  const own = party.find((player) => player.id === playerId);
  const heroFloor = own?.position.floor;
  const staircases = heroFloor ? movement.layout.circles
    .filter(({ to }) => to && (floor === heroFloor || to === heroFloor))
    .map((circle) => {
      const { to } = circle;
      const target = floor === heroFloor ? to : floor;
      const ascending = lighthouseLevels.indexOf(target) > lighthouseLevels.indexOf(heroFloor);
      return { circle, point: lighthouseStairDestination(heroFloor, target), arrow: ascending ? "↑" : "↓",
        label: `${ascending ? "Подняться" : "Спуститься"} на ${floorLabels[target].toLowerCase()} этаж` };
    }) : noStairs;
  const instructions = floor === heroFloor ? "Нажмите на лестницу или перетащите на неё фишку."
    : staircases.length ? "Нажмите на лестницу, чтобы перевести фишку сюда."
      : "Откройте на плане этаж, на котором находится фишка.";
  return <StageBoard {...props} movement={movement} theme="lighthouse" title="План маяка"
    playerId={playerId} players={party.filter((player) => player.position.floor === floor)}
    actorOptions={party} staircases={staircases} onMove={async (point) => {
      await onMove({ floor, ...point });
      if (point.floor) onFloorChange(point.floor);
    }}
    instructions={own ? instructions : undefined}>
    <label className="tavern-board-select">Этаж <select aria-label="Этаж на плане" value={floor} onChange={(event) => onFloorChange(event.target.value)}>
      {lighthouseLevels.map((name) => <option key={name} value={name}>{floorLabels[name]}</option>)}
    </select></label>
  </StageBoard>;
}

function StageBoard({ movement, title, theme, instructions, players, playerId, actorOptions = players,
  onSelectPlayer, onMove, onClose, staircases = noStairs, children }) {
  const { layout, position, isWalkable, route } = movement;
  const [minX, maxX, minZ, maxZ] = layout.bounds;
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const percentX = (x) => `${(x - minX) / width * 100}%`;
  const percentZ = (z) => `${(z - minZ) / depth * 100}%`;
  const [preview, setPreview] = useState(null);
  const [feedback, setFeedback] = useState("");
  const drag = useRef(null);
  const saving = useRef(false);
  const ownIndex = players.findIndex(({ id }) => id === playerId);
  const ownPosition = ownIndex < 0 ? null : position(players[ownIndex], ownIndex);
  const stairAt = ({ x, z }) => staircases.find(({ circle }) =>
    (x - circle.x) ** 2 + (z - circle.z) ** 2 <= circle.radius ** 2);
  const overStairs = preview && stairAt(preview);

  useEffect(() => {
    drag.current = null;
    setPreview(null);
    setFeedback("");
  }, [movement, playerId]);

  function worldPoint(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.round((minX + (event.clientX - bounds.left) / bounds.width * width) * 100) / 100,
      z: Math.round((minZ + (event.clientY - bounds.top) / bounds.height * depth) * 100) / 100,
    };
  }

  async function commit(point) {
    if (!ownPosition || saving.current || Math.hypot(point.x - ownPosition.x, point.z - ownPosition.z) < 0.12) return;
    const staircase = stairAt(point);
    if (staircase) {
      await save(staircase.point);
    } else if (!route(ownPosition, point)) {
      setFeedback("Выберите свободное место в проходе.");
    } else {
      await save(point);
    }
  }

  async function save(point) {
    if (saving.current) return;
    saving.current = true;
    setFeedback("");
    try {
      await onMove(point);
    } catch (error) {
      setFeedback(error.message);
    } finally {
      saving.current = false;
    }
  }

  return (
    <section className={`tavern-board${theme ? ` tavern-board--${theme}` : ""}`} aria-labelledby="tavern-board-title">
      <header>
        <h2 id="tavern-board-title">{title}</h2>
        <button type="button" className="text-action" onClick={onClose} aria-label="Закрыть план">×</button>
      </header>
      {children}
      {onSelectPlayer && actorOptions.length > 0 && (
        <label className="tavern-board-select">Фишка <select value={playerId} onChange={(event) => onSelectPlayer(Number(event.target.value))}>
          {actorOptions.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select></label>
      )}
      <div
        className="tavern-board-floor"
        style={{ aspectRatio: width / depth }}
        onPointerDown={(event) => {
          if (!ownPosition || event.button !== 0 || !event.isPrimary || saving.current) return;
          if (event.target.closest(".lighthouse-board-stairs")) return;
          const point = worldPoint(event);
          const fromToken = Boolean(event.target.closest(".tavern-board-token--own"));
          drag.current = {
            id: event.pointerId, x: event.clientX, y: event.clientY,
            offsetX: fromToken ? ownPosition.x - point.x : 0,
            offsetZ: fromToken ? ownPosition.z - point.z : 0,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start?.id !== event.pointerId || Math.hypot(start.x - event.clientX, start.y - event.clientY) < 4) return;
          const { x, z } = worldPoint(event);
          setPreview({ x: x + start.offsetX, z: z + start.offsetZ });
        }}
        onPointerUp={(event) => {
          const start = drag.current;
          if (start?.id !== event.pointerId) return;
          drag.current = null;
          setPreview(null);
          const point = worldPoint(event);
          void commit({ x: point.x + start.offsetX, z: point.z + start.offsetZ });
        }}
        onPointerCancel={() => {
          drag.current = null;
          setPreview(null);
        }}
      >
        {layout.radius && <div className="lighthouse-board-circle" aria-hidden="true"
          style={{ left: percentX(-layout.radius), top: percentZ(-layout.radius),
            width: `${layout.radius * 2 / width * 100}%`, height: `${layout.radius * 2 / depth * 100}%` }} />}
        {[...(layout.surfaces ?? []), ...layout.obstacles, ...(layout.circles ?? []).map(({ x, z, radius, ...circle }) =>
          ({ ...circle, rect: [x - radius, x + radius, z - radius, z + radius] }))]
          .map(({ name, kind, to, rect: [x1, x2, z1, z2] }, index) => {
            const style = { left: percentX(x1), top: percentZ(z1),
              width: `${(x2 - x1) / width * 100}%`, height: `${(z2 - z1) / depth * 100}%` };
            const className = `tavern-board-object tavern-board-object--${kind}`;
            const staircase = to && staircases.find(({ circle }) => circle.to === to);
            if (kind === "stairs" && staircase) {
              return <button key={`stairs-${staircase.circle.x}-${staircase.circle.z}`} type="button"
                className={`${className} lighthouse-board-stairs`} style={style}
                data-drop-target={overStairs === staircase} aria-label={staircase.label} title={staircase.label}
                onClick={() => void save(staircase.point)}>
                <span>{name} <span aria-hidden="true">{staircase.arrow}</span></span>
              </button>;
            }
            return <div key={index} aria-hidden="true" className={className} style={style}>
              {["stage", "bar", "building", "stairs", "lantern"].includes(kind) && name && <span>{name}</span>}
            </div>;
          })}
        {players.map((player, index) => {
          const own = player.id === playerId;
          const point = (own && preview) || position(player, index);
          const style = { left: percentX(point.x), top: percentZ(point.z) };
          const initials = [...player.name.trim()].slice(0, 1).join("").toUpperCase();
          return own ? (
            <button key={player.id} type="button" className="tavern-board-token tavern-board-token--own" style={style}
              data-invalid={Boolean(preview && !overStairs && !isWalkable(preview))} aria-label={`Фишка героя ${player.name}`} title={player.name}
              onKeyDown={(event) => {
                const direction = moves[event.key];
                if (!direction) return;
                event.preventDefault();
                void commit({ x: ownPosition.x + direction[0], z: ownPosition.z + direction[1] });
              }}>{initials}</button>
          ) : <span className="tavern-board-token" key={player.id} style={style} title={player.name}>{initials}</span>;
        })}
      </div>
      <p role="status">{feedback || (actorOptions.some(({ id }) => id === playerId)
        ? instructions : "Добавьте игроков на пульте ведущего.")}</p>
    </section>
  );
}
