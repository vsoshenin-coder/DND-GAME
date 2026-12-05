import React, { useEffect, useRef, useState } from "react";
import { hallViewpoints } from "./tavernCameras.js";
import { harborViewpoints } from "./harborCameras.js";

export function TavernView({ immersive = false, harbor = false, players, playerId, onInteract }) {
  const viewpoints = harbor ? harborViewpoints : hallViewpoints;
  const host = useRef(null);
  const room = useRef(null);
  const anchors = useRef({});
  const [state, setState] = useState("loading");
  const [viewpointId, setViewpointId] = useState(viewpoints[0].id);
  const [shuttersOpen, setShuttersOpen] = useState(true);
  const [harborMotion, setHarborMotion] = useState(true);

  useEffect(() => {
    let active = true;
    import("./tavernInterior.js").then(({ createTavernInterior }) => {
      if (!active) return;
      room.current = createTavernInterior(host.current, {
        immersive,
        harbor,
        viewpoints,
        onInteract,
        onUnavailable: () => setState("unavailable"),
        onHarborMotionChange: setHarborMotion,
        onProject(positions) {
          for (const [id, x, y, visible] of positions) {
            const anchor = anchors.current[id];
            if (!anchor) continue;
            anchor.style.left = `clamp(var(--tavern-name-margin), ${x}%, calc(100% - var(--tavern-name-margin)))`;
            anchor.style.top = `${y}%`;
            anchor.style.visibility = visible ? "visible" : "hidden";
          }
        },
      });
      setState("ready");
    }).catch(() => {
      if (active) setState("unavailable");
    });
    return () => {
      active = false;
      room.current?.dispose();
      room.current = null;
    };
  }, [harbor, immersive, onInteract, viewpoints]);

  useEffect(() => {
    if (state === "ready" && players) room.current?.setActors(players, playerId);
  }, [state, players, playerId]);

  function goToViewpoint(id) {
    const viewpoint = viewpoints.find((item) => item.id === id);
    if (!viewpoint) return;
    room.current?.moveToViewpoint(viewpoint);
    setViewpointId(id);
  }

  if (immersive) {
    return (
      <>
        <div className="player-viewport" ref={host} hidden={state === "unavailable"} />
        {state !== "ready" && (
          <p className="player-stage-status" role="status">
            {state === "loading" ? (harbor ? "Открываем гавань…" : "Открываем таверну…") : "3D-вид недоступен. Журнал и лист героя доступны внизу."}
          </p>
        )}
        {state !== "unavailable" && <div className="tavern-anchors">
          {players.map(({ id, name }) => {
            const placement = {
              className: "tavern-anchor",
              style: { visibility: "hidden" },
              ref: (node) => { anchors.current[id] = node; },
            };
            return id === playerId ? (
              <button key={id} {...placement} type="button" aria-label={`Открыть лист героя ${name}`} onClick={() => onInteract("character")}>{name}</button>
            ) : <span key={id} {...placement}>{name}</span>;
          })}
        </div>}
        {state === "ready" && (
          <div className="player-camera-controls">
            <select className="player-viewpoint" aria-label={harbor ? "Зона пирса" : "Зона таверны"}
              value={viewpointId} onChange={(event) => goToViewpoint(event.target.value)}>
              {viewpoints.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
            {!harbor && <button className="player-camera player-shutters" type="button"
              aria-pressed={shuttersOpen}
              onClick={() => {
                room.current?.setShutters(!shuttersOpen);
                setShuttersOpen(!shuttersOpen);
              }}>Ставни</button>}
            {harbor && <button className="player-camera player-harbor-motion" type="button"
              aria-pressed={harborMotion} aria-label="Движение воды и ветер"
              onClick={() => room.current?.setHarborMotion(!harborMotion)}>Движение</button>}
          </div>
        )}
      </>
    );
  }

  return (
    <figure className="tavern-view">
      <div className="tavern-viewport" ref={host} hidden={state === "unavailable"} />
      {state === "loading" && <p className="tavern-status" role="status">Загружаем таверну…</p>}
      {state === "unavailable" && <p className="tavern-status" role="status">3D-вид таверны недоступен.</p>}
      {state === "ready" && (
        <figcaption>
          <span>Перетащите, чтобы осмотреть зал</span>
          <button type="button" className="text-action" onClick={() => room.current?.reset()}>Исходный ракурс</button>
        </figcaption>
      )}
    </figure>
  );
}
