import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AccountAccess } from "./account.jsx";
import { adventurePath, catalogPath, partyPath } from "./adventurePaths.js";
import { AdventureStory } from "./adventureStory.jsx";
import { adventures } from "./adventures.js";
import { Catalog, CatalogStory } from "./catalog.jsx";
import { PartySetup } from "./partySetup.jsx";
import { Sessions, sessionsPath } from "./sessions.jsx";
import "./style.css";
import "./tavernInterface.css";

let worldModule;

function loadWorld() {
  worldModule ??= import("./world.js").catch((error) => {
    worldModule = undefined;
    throw error;
  });
  return worldModule;
}

function readPage(pathname) {
  const session = /^\/sessions(?:\/([0-9a-f-]{36})(?:\/(control))?)?\/?$/.exec(pathname);
  if (session) return { view: "sessions", adventureId: null, roomCode: session[1] ?? null, roomControl: Boolean(session[2]) };
  const match = /^\/catalog(?:\/([^/]+)(?:\/(party))?)?\/?$/.exec(pathname);
  if (!match) return { view: "intro", adventureId: null };
  const adventureId = adventures.find(({ id }) => id === match[1])?.id ?? null;
  if (!adventureId) return { view: "catalog", adventureId: null };
  return { view: match[2] ? "party-setup" : "catalog-story", adventureId };
}

const streaks = Array.from({ length: 32 }, (_, index) => ({
  "--angle": `${index * 137.508}deg`,
  "--length": `${12 + (index * 17) % 27}vmax`,
  "--delay": `${(index * 31) % 185}ms`,
  "--strength": (30 + (index * 13) % 56) / 100,
}));

function JumpEffect() {
  return (
    <div className="jump-effect" aria-hidden="true">
      <div className="jump-clouds" />
      <div className="jump-tunnel">
        {streaks.map((style, index) => <i key={index} style={style} />)}
      </div>
      <div className="jump-glow" />
    </div>
  );
}

function App() {
  const [view, setView] = useState(() => readPage(window.location.pathname).view);
  const [selected, setSelected] = useState(() => readPage(window.location.pathname).adventureId);
  const [roomCode, setRoomCode] = useState(() => readPage(window.location.pathname).roomCode ?? null);
  const [roomControl, setRoomControl] = useState(() => Boolean(readPage(window.location.pathname).roomControl));
  const [account, setAccount] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loadedModels, setLoadedModels] = useState([]);
  const viewport = useRef(null);
  const scene = useRef(null);
  const navigation = useRef(0);
  const pagePath = useRef(window.location.pathname);
  const mapHeading = useRef(null);
  const storyHeading = useRef(null);
  const catalogHeading = useRef(null);
  const catalogReturnFocus = useRef(null);
  const labels = useRef(new Map());
  const touchStart = useRef(null);
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyPage = useCallback((pathname) => {
    const previous = readPage(pagePath.current);
    const next = readPage(pathname);
    pagePath.current = pathname;
    navigation.current += 1;
    scene.current?.dispose();
    scene.current = null;
    setLoadedModels([]);
    setSelected(next.view === "catalog" ? previous.adventureId : next.adventureId);
    setRoomCode(next.roomCode ?? null);
    setRoomControl(Boolean(next.roomControl));
    setView(next.view);
  }, []);

  useEffect(() => {
    function handleHistory() {
      applyPage(window.location.pathname);
    }
    window.addEventListener("popstate", handleHistory);
    return () => {
      window.removeEventListener("popstate", handleHistory);
      navigation.current += 1;
      scene.current?.dispose();
    };
  }, [applyPage]);

  useEffect(() => {
    if (view === "map") (selected ? storyHeading : mapHeading).current?.focus({ preventScroll: true });
    if (view === "catalog-story" || view === "party-setup" || view === "sessions") {
      window.scrollTo(0, 0);
      storyHeading.current?.focus({ preventScroll: true });
    }
    if (view === "catalog") (catalogReturnFocus.current ?? catalogHeading.current)?.focus();
  }, [view, selected, roomCode, roomControl]);

  function navigatePage(pathname) {
    if (pathname !== window.location.pathname) {
      const { adventureId, view: nextView } = readPage(pathname);
      const parentPath = nextView === "party-setup" ? adventurePath(adventureId) : nextView === "catalog-story" ? catalogPath : null;
      const returnPath = pagePath.current === parentPath ? parentPath : null;
      window.history.pushState({ returnPath }, "", pathname);
    }
    applyPage(pathname);
  }

  function followPage(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const { pathname } = event.currentTarget;
    const { returnPath, fromCatalog } = window.history.state ?? {};
    if (pathname === returnPath || (fromCatalog && pathname === catalogPath)) window.history.back();
    else navigatePage(pathname);
  }

  function selectAdventure(id) {
    setSelected(id);
    scene.current?.focus(id, reduceMotion());
  }

  function returnToOverview() {
    setSelected(null);
    scene.current?.overview(reduceMotion());
  }

  function positionLabels(positions) {
    for (const [id, x, y, visible] of positions) {
      const label = labels.current.get(id);
      if (!label) continue;
      label.style.left = `${x}%`;
      label.style.top = `${y}%`;
      label.style.visibility = visible ? "visible" : "hidden";
    }
  }

  async function enterWorld() {
    const request = ++navigation.current;
    setSelected(null);
    setView("loading");
    try {
      const { createWorld } = await loadWorld();
      if (request !== navigation.current) return;
      scene.current = createWorld(viewport.current, {
        onSelect: selectAdventure,
        onEnter: (id) => navigatePage(partyPath(id)),
        onProject: positionLabels,
        onModelLoad(id) { setLoadedModels((loaded) => [...loaded, id]); },
        onUnavailable() {
          setUnavailable(true);
          navigatePage(catalogPath);
        },
      });
      setUnavailable(false);
      if (reduceMotion()) {
        setView("map");
        return;
      }
      setView("jump");
      scene.current.fly(() => {
        if (request === navigation.current) setView("map");
      });
    } catch {
      if (request !== navigation.current) return;
      setUnavailable(true);
      navigatePage(catalogPath);
    }
  }

  useEffect(() => {
    if (view === "map") scene.current?.startMap();
  }, [view]);

  function handleSwipe(event) {
    if (touchStart.current === null) return;
    const dx = event.changedTouches[0].clientX - touchStart.current.x;
    const dy = event.changedTouches[0].clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.abs(dx) < 36 || Math.abs(dx) <= Math.abs(dy)) return;
    const next = (adventures.findIndex(({ id }) => id === selected) + (dx < 0 ? 1 : -1));
    selectAdventure(adventures[(next + adventures.length) % adventures.length].id);
  }

  const onIntro = view === "intro" || view === "loading";
  const onCatalogStory = view === "catalog-story";
  const onPartySetup = view === "party-setup";
  const onSessions = view === "sessions";
  const active = adventures.find(({ id }) => id === selected);

  return (
    <main className={`experience experience--${view}${view === "map" && active ? " experience--island" : ""}`}>
      <div className="cloudscape" aria-hidden="true" />
      {view !== "catalog" && !onCatalogStory && !onPartySetup && !onSessions && <div className="world-viewport" ref={viewport} />}
      {view === "jump" && <JumpEffect />}

      <header className={`site-header ${view === "jump" ? "site-header--jump" : ""}`}>
        {onSessions ? (
          <a href={roomCode ? sessionsPath : catalogPath} className="catalog-nav" onClick={followPage}>
            <span className="emblem" aria-hidden="true"><i /></span>
            {roomCode ? "Мои сессии" : "Каталог"}
          </a>
        ) : onPartySetup && active ? (
          <a href={adventurePath(active.id)} className="catalog-nav" onClick={followPage}>
            <span className="emblem" aria-hidden="true"><i /></span>
            Вернуться к приключению
          </a>
        ) : onCatalogStory ? (
          <a href={catalogPath} className="catalog-nav" onClick={followPage}>
            <span className="emblem" aria-hidden="true"><i /></span>
            Вернуться в каталог
          </a>
        ) : view === "map" && active ? (
          <button type="button" className="catalog-nav overview-button" onClick={returnToOverview}>
            <span className="map-nav-icon" aria-hidden="true" />
            Вернуться к карте
          </button>
        ) : (
          <a href={view === "catalog" ? "/" : catalogPath} className="catalog-nav" onClick={followPage}>
            <span className="emblem" aria-hidden="true"><i /></span>
            <span>{view === "catalog" ? "На заставку" : "Каталог"}</span>
          </a>
        )}
        <div className="header-actions">
          {!onSessions && <a href={sessionsPath} className="nav-button text-action" onClick={followPage}>Сессии</a>}
          <AccountAccess account={account} setAccount={setAccount} />
        </div>
      </header>

      {onIntro && (
        <>
          <div className="portal" aria-hidden="true">
            <div className="portal-inner" />
          </div>
          <section className="hero">
            <div className="eyebrow">Мир приключений D&D</div>
            <h1>
              <button className="hero-action" type="button" disabled={view === "loading"} onClick={enterWorld}>
                За гранью <em>облаков</em>
                <span className="hero-cue" aria-live="polite">
                  {view === "loading" ? "Готовим переход…" : "Войти в мир"}
                </span>
              </button>
            </h1>
          </section>
        </>
      )}

      {view === "jump" && (
        <button className="text-action skip-button" type="button" onClick={() => {
          scene.current?.overview(true);
          setView("map");
        }}>Пропустить полёт</button>
      )}

      {view === "map" && (
        <>
          <div className="map-heading">
            <div className="eyebrow"><span aria-hidden="true" />Карта приключений</div>
            <h1 ref={mapHeading} tabIndex={-1}>Архипелаг</h1>
            <p id="camera-instructions" className="camera-instructions">
              <span className="camera-instructions-mouse">Перетаскивайте карту · приближайте колесом или клавишами + и −</span>
              <span className="camera-instructions-touch">Перетаскивайте карту · меняйте масштаб двумя пальцами</span>
            </p>
          </div>
          <div className="world-labels" hidden={Boolean(active)}>
            {adventures.map(({ id, title, color }) => (
              <button
                key={id}
                ref={(node) => {
                  if (node) labels.current.set(id, node);
                  else labels.current.delete(id);
                }}
                className="island-marker"
                type="button"
                style={{ "--accent": color }}
                aria-pressed={selected === id}
                onClick={() => selectAdventure(id)}
              ><i aria-hidden="true" />{title}</button>
            ))}
          </div>
          <section className="map-panel" aria-label="Сюжеты">
            {active && (
              <AdventureStory
                adventure={active}
                headingRef={storyHeading}
                onNavigate={followPage}
                onTouchStart={(event) => {
                  touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
                }}
                onTouchEnd={handleSwipe}
                onTouchCancel={() => { touchStart.current = null; }}
              />
            )}
            <div className="story-tabs">
              {adventures.map(({ id, title, color }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected === id}
                  style={{ "--accent": color }}
                  onClick={() => selectAdventure(id)}
                ><i aria-hidden="true" />{title}</button>
              ))}
              {!active && <button className="overview-button" type="button" onClick={returnToOverview}>Общий план</button>}
            </div>
            {adventures.filter(({ id, credit }) => credit && loadedModels.includes(id)).map(({ id, credit }) => (
              <p className="model-credit" key={id}>
                <a href={credit.source} target="_blank" rel="noreferrer">
                  {credit.title} · {credit.author}
                </a>
                {credit.license && (
                  <> · <a href={credit.license.url} target="_blank" rel="noreferrer">{credit.license.name}</a></>
                )}
                {" · адаптация"}
              </p>
            ))}
          </section>
        </>
      )}

      {view === "catalog" && (
        <Catalog
          headingRef={catalogHeading}
          unavailable={unavailable}
          returnFocus={catalogReturnFocus}
          returnId={selected}
          onNavigate={followPage}
        />
      )}
      {onCatalogStory && active && (
        <CatalogStory
          key={active.id}
          adventure={active}
          headingRef={storyHeading}
          onNavigate={followPage}
        />
      )}
      {onPartySetup && active && <PartySetup key={active.id} adventure={active} headingRef={storyHeading} />}
      {onSessions && (
        <Sessions
          key={`${roomCode ?? "list"}:${roomControl}:${account?.user?.id ?? "guest"}`}
          account={account}
          code={roomCode}
          control={roomControl}
          headingRef={storyHeading}
          onNavigate={followPage}
          navigatePage={navigatePage}
        />
      )}
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
