import React, { useEffect, useRef, useState } from "react";
import { hallViewpoints } from "./tavernCameras.js";
import { harborViewpoints } from "./harborCameras.js";

export function TavernView({ immersive = false, harbor = false, players, playerId, onInteract }) {
  const viewpoints = harbor ? harborViewpoints : hallViewpoints;
  const host = useRef(null);
  const room = useRef(null);
  const anchors = useRef({});
  const waypointButtons = useRef({});
  const [state, setState] = useState("loading");
  const [inHall, setInHall] = useState(immersive);
  const [viewpointId, setViewpointId] = useState(viewpoints[0].id);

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
        onProject(positions, waypoints) {
          for (const [id, x, y, visible] of positions) {
            const anchor = anchors.current[id];
            if (!anchor) continue;
            anchor.style.left = `clamp(var(--tavern-name-margin), ${x}%, calc(100% - var(--tavern-name-margin)))`;
            anchor.style.top = `${y}%`;
            anchor.style.visibility = visible ? "visible" : "hidden";
          }
          for (const [id, x, y, visible, side] of waypoints) {
            const button = waypointButtons.current[id];
            if (!button) continue;
            button.style.left = `${x}%`;
            button.style.top = `${y}%`;
            button.style.visibility = visible ? "visible" : "hidden";
            if (button.dataset.side !== side) button.dataset.side = side;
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
    if (!inHall) {
      room.current?.setCamera(true);
      setInHall(true);
    }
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
          {viewpoints.map(({ id, label, destination }) => (
            <button
              key={id}
              type="button"
              className="tavern-waypoint"
              aria-label={`Перейти ${destination}`}
              ref={(node) => { waypointButtons.current[id] = node; }}
              style={{ visibility: "hidden" }}
              onClick={() => {
                host.current?.querySelector("canvas")?.focus({ preventScroll: true });
                goToViewpoint(id);
              }}
            >
              <span className="tavern-waypoint-mark" aria-hidden="true" />
              <span className="tavern-waypoint-label" aria-hidden="true">{label}</span>
            </button>
          ))}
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
            {inHall && (
              <select className="player-viewpoint" aria-label="Точка обзора" value={viewpointId} onChange={(event) => goToViewpoint(event.target.value)}>
                {viewpoints.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            )}
            <button className="player-camera" type="button" onClick={() => {
              room.current?.setCamera(!inHall);
              setInHall(!inHall);
            }}>{inHall ? "Общий план" : harbor ? "В гавань" : "В зал"}</button>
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
