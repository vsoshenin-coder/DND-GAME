import React, { useRef, useState } from "react";
import { stageMovement } from "./tavernMovement.js";

const moves = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] };

export function TavernBoard({ harbor, players, playerId, onSelectPlayer, onMove, onClose }) {
  const { layout, position, isWalkable, route } = stageMovement(harbor);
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

  function worldPoint(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.round((minX + (event.clientX - bounds.left) / bounds.width * width) * 100) / 100,
      z: Math.round((minZ + (event.clientY - bounds.top) / bounds.height * depth) * 100) / 100,
    };
  }

  async function commit(point) {
    if (!ownPosition || saving.current || Math.hypot(point.x - ownPosition.x, point.z - ownPosition.z) < 0.12) return;
    if (!route(ownPosition, point)) {
      setFeedback("Выберите свободное место в проходе.");
      return;
    }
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
    <section className={harbor ? "tavern-board tavern-board--harbor" : "tavern-board"} aria-labelledby="tavern-board-title">
      <header>
        <h2 id="tavern-board-title">{harbor ? "План гавани" : "План зала"}</h2>
        <button type="button" className="text-action" onClick={onClose} aria-label="Закрыть план">×</button>
      </header>
      {onSelectPlayer && players.length > 0 && (
        <label className="tavern-board-select">Фишка <select value={playerId} onChange={(event) => onSelectPlayer(Number(event.target.value))}>
          {players.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select></label>
      )}
      <div
        className="tavern-board-floor"
        style={{ aspectRatio: width / depth }}
        onPointerDown={(event) => {
          if (!ownPosition || event.button !== 0 || !event.isPrimary || saving.current) return;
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
        {[...(layout.surfaces ?? []), ...layout.obstacles].map(({ name, kind, rect: [x1, x2, z1, z2] }, index) => (
          <div key={index} aria-hidden="true" className={`tavern-board-object tavern-board-object--${kind}`}
            style={{ left: percentX(x1), top: percentZ(z1), width: `${(x2 - x1) / width * 100}%`, height: `${(z2 - z1) / depth * 100}%` }}>
            {(kind === "stage" || kind === "bar" || kind === "building") && name && <span>{name}</span>}
          </div>
        ))}
        {players.map((player, index) => {
          const own = player.id === playerId;
          const point = (own && preview) || position(player, index);
          const style = { left: percentX(point.x), top: percentZ(point.z) };
          const initials = [...player.name.trim()].slice(0, 1).join("").toUpperCase();
          return own ? (
            <button key={player.id} type="button" className="tavern-board-token tavern-board-token--own" style={style}
              data-invalid={Boolean(preview && !isWalkable(preview))} aria-label={`Фишка героя ${player.name}`} title={player.name}
              onKeyDown={(event) => {
                const direction = moves[event.key];
                if (!direction) return;
                event.preventDefault();
                void commit({ x: ownPosition.x + direction[0], z: ownPosition.z + direction[1] });
              }}>{initials}</button>
          ) : <span className="tavern-board-token" key={player.id} style={style} title={player.name}>{initials}</span>;
        })}
      </div>
      <p role="status">{feedback || (!ownPosition
        ? "Добавьте игроков на пульте ведущего."
        : onSelectPlayer ? "Выберите фишку и перетащите её на свободное место."
          : harbor ? "Перетащите свою фишку на набережную или мостки." : "Перетащите свою фишку или выберите место на полу.")}</p>
    </section>
  );
}
