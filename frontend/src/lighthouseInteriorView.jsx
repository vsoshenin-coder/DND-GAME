import React, { useCallback, useEffect, useRef, useState } from "react";
import { lighthouseStairDestination } from "./tavernMovement.js";

const views = {
  doorway: { label: "У двери", level: "entrance", target: [0, 1.16, 3.13], offset: [1.71, 2.05, 6.35] },
  lower: { label: "Первый этаж", level: "lower", target: [0, 1.14, -.18], offset: [2.28, 4.42, 8.53] },
  books: { label: "Книги", level: "lower", target: [-1.34, .27, .73], offset: [.72, 2.64, 4.08] },
  upper: { label: "Второй этаж", level: "upper", target: [0, 4.6, -.15], offset: [2.3, 4.05, 8.32] },
  map: { label: "Карта", level: "upper", target: [-1.5, 4.96, -2.51], offset: [1.35, .49, 2.68] },
  chandelier: { label: "Люстра", level: "upper", target: [.82, 5.85, -.44], offset: [.66, .72, 2.88] },
  lantern: { label: "Фонарь", level: "lantern", target: [0, 7.83, -.18], offset: [2.28, 3.28, 8.52] },
  lens: { label: "Линза", level: "lantern", target: [.15, 8.12, -.54], offset: [1.05, .6, 3.63] },
};
const portalHints = {
  entrance: { lower: "Войти в маяк" },
  lower: { upper: "Подняться на второй этаж" },
  upper: { lower: "Спуститься на первый этаж", lantern: "Подняться к фонарю" },
  lantern: { upper: "Спуститься на второй этаж" },
};

export function LighthouseInteriorView({ title, singerRevealed, playAmbient, players, playerId, onFloorChange, moveActor }) {
  const host = useRef(null);
  const scene = useRef(null);
  const previousReveal = useRef(false);
  const lastFollow = useRef(null);
  const travelling = useRef(false);
  const portalPress = useRef(null);
  const [status, setStatus] = useState("loading");
  const [view, setView] = useState("doorway");
  const [moving, setMoving] = useState(false);
  const [motion, setMotion] = useState(true);
  const [following, setFollowing] = useState(true);
  const [moveError, setMoveError] = useState("");
  const { level } = views[view];
  const hero = players.find(({ id }) => id === playerId);
  const heroFloor = hero?.position?.floor ?? "lower";
  const heroVersion = hero?.position?.version ?? 0;

  const goTo = useCallback((id, followPlayer = null) => {
    if (travelling.current || id === view || !scene.current) return;
    const canvas = host.current?.querySelector("canvas");
    canvas?.classList.remove("tavern-interactive");
    canvas?.removeAttribute("title");
    setMoveError("");
    const next = views[id];
    if (next.level !== level) playAmbient("lighthouse-creak");
    if (id !== "doorway" && id !== next.level) setFollowing(false);
    scene.current.follow(followPlayer);
    travelling.current = true;
    setMoving(true);
    setView(id);
    scene.current.moveTo(next, () => {
      travelling.current = false;
      setMoving(false);
    });
  }, [level, playAmbient, view]);

  useEffect(() => {
    let active = true;
    import("./lighthouseInteriorScene.js").then(({ createLighthouseInterior }) => {
      if (!active) return;
      scene.current = createLighthouseInterior(host.current, views.doorway, false, () => setStatus("unavailable"));
      setMotion(scene.current.motion);
      setStatus("ready");
    }).catch(() => {
      if (active) setStatus("unavailable");
    });
    return () => {
      active = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (status === "ready") scene.current.setActors(players, playerId);
  }, [status, players, playerId]);

  useEffect(() => {
    onFloorChange(level === "entrance" ? "lower" : level);
  }, [level, onFloorChange]);

  useEffect(() => {
    if (status !== "ready") return;
    const justRevealed = singerRevealed && !previousReveal.current;
    previousReveal.current = singerRevealed;
    scene.current.setRevealed(singerRevealed);
    if (!singerRevealed && view === "chandelier" && !moving) {
      goTo("upper");
    } else if (justRevealed && views[view].level === "upper" && !moving) {
      goTo("chandelier");
    }
  }, [status, singerRevealed, view, moving, goTo]);

  const hasHero = Boolean(hero);
  useEffect(() => {
    if (status !== "ready") return;
    const previous = lastFollow.current;
    const moved = previous?.id === playerId && heroVersion > previous.version;
    const enabled = previous?.enabled === false && following;
    if (travelling.current && following && (moved || enabled)) return;
    lastFollow.current = { id: playerId, version: heroVersion, enabled: following };

    if (!following || !hasHero || previous?.id !== playerId) scene.current.follow(null);
    if (following && hasHero && (moved || enabled)) {
      if (view === heroFloor) scene.current.follow(playerId);
      else goTo(heroFloor, playerId);
    }
  }, [status, hasHero, heroFloor, heroVersion, playerId, following, moving, view, goTo]);

  useEffect(() => {
    if (status !== "ready" || moving || (level !== "lower" && level !== "upper")) return;
    let timer;
    const sound = level === "lower" ? "lighthouse-drip" : "lighthouse-murmur";
    function schedule() {
      timer = window.setTimeout(() => {
        if (!document.hidden) playAmbient(sound);
        schedule();
      }, 3800 + Math.random() * 4200);
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, [status, level, moving, playAmbient]);

  function pointAtPortal(event) {
    const { target, clientX, clientY } = event;
    if (!(target instanceof HTMLCanvasElement) || travelling.current) return null;
    return scene.current?.portalAt(clientX, clientY);
  }

  async function activatePortal(id) {
    if (travelling.current || !scene.current) return;
    const point = hero && heroFloor === level ? lighthouseStairDestination(level, id) : null;
    if (!point) {
      goTo(id);
      return;
    }

    travelling.current = true;
    setMoving(true);
    setMoveError("");
    try {
      await moveActor(point);
      travelling.current = false;
      goTo(id, following ? playerId : null);
    } catch (error) {
      travelling.current = false;
      setMoving(false);
      setMoveError(error.message);
    }
  }

  const nearby = {
    lower: ["lower", "books", "upper", "doorway"],
    upper: ["upper", "map", ...(singerRevealed ? ["chandelier"] : []), "lantern", "lower"],
    lantern: ["lantern", "lens", "upper"],
  };
  return (
    <>
      <div className="player-viewport" ref={host} hidden={status === "unavailable"} data-detail=""
        onPointerMove={(event) => {
          const press = portalPress.current;
          if (press?.id === event.pointerId && Math.hypot(press.x - event.clientX, press.y - event.clientY) > 6)
            portalPress.current = null;
          if (event.pointerType === "mouse" && event.target instanceof HTMLCanvasElement) {
            const portal = !event.buttons && pointAtPortal(event);
            event.target.classList.toggle("tavern-interactive", Boolean(portal));
            if (portal) event.target.title = portalHints[level][portal];
            else event.target.removeAttribute("title");
          }
        }}
        onPointerDown={(event) => {
          const portal = event.isPrimary && event.button === 0 && pointAtPortal(event);
          portalPress.current = portal ? { id: event.pointerId, portal, x: event.clientX, y: event.clientY } : null;
        }}
        onPointerUp={(event) => {
          const start = portalPress.current;
          portalPress.current = null;
          if (start?.id === event.pointerId && Math.hypot(start.x - event.clientX, start.y - event.clientY) <= 6)
            void activatePortal(start.portal);
        }}
        onPointerCancel={() => { portalPress.current = null; }}
        onPointerLeave={(event) => {
          if (!(event.target instanceof HTMLCanvasElement)) return;
          event.target.classList.remove("tavern-interactive");
          event.target.removeAttribute("title");
        }}
      />
      <p className="tavern-name">{title}</p>
      {status !== "ready" && <p className="player-stage-status" role="status">
        {status === "loading" ? "Открываем маяк…" : "3D-вид недоступен. Журнал и лист героя доступны внизу."}
      </p>}
      {moveError && <p className="player-stage-status session-error" role="alert">{moveError}</p>}
      {status === "ready" && <div className="player-camera-controls">
        {level !== "entrance" && <select className="player-viewpoint" value={!singerRevealed && view === "chandelier" ? "upper" : view}
          aria-label="Ракурс внутри маяка" disabled={moving} onChange={(event) => void activatePortal(event.target.value)}>
          {nearby[level].map((id) => <option key={id} value={id}>{views[id].label}</option>)}
        </select>}
        {level === "entrance" && <button type="button" className="player-camera" disabled={moving}
          onClick={() => goTo("lower")}>Войти</button>}
        {level !== "entrance" && hasHero && <button type="button" className="player-camera player-lighthouse-follow"
          aria-label="Следовать за героем" aria-pressed={following} disabled={moving}
          onClick={() => setFollowing(!following)}>За героем</button>}
        <button type="button" className="player-camera player-lighthouse-motion" aria-label="Движение внутри маяка"
          aria-pressed={motion} onClick={() => {
            scene.current?.setMotion(!motion);
            setMotion(!motion);
          }}>Движение</button>
      </div>}
    </>
  );
}
