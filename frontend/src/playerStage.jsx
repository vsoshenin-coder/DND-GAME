import React, { useEffect, useRef, useState } from "react";
import { TavernView } from "./tavernView.jsx";
import { LighthouseBoard, TavernBoard } from "./tavernBoard.jsx";
import { LighthouseView } from "./lighthouseView.jsx";
import { LighthouseInteriorView } from "./lighthouseInteriorView.jsx";
import { harborShips } from "./harborShips.js";
import { useStageMedia } from "./stageMedia.jsx";

const number = (value) => value ?? "—";
const bonus = (value) => value == null ? "—" : value >= 0 ? `+${value}` : value;

function openControlWindow(event) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const popup = window.open(event.currentTarget.href, "dnd-stage-control", "popup,width=1180,height=850");
  if (popup) {
    popup.opener = null;
    popup.focus();
    event.preventDefault();
  }
}

function SheetEntries({ title, entries, format }) {
  if (!entries.length) return null;
  return (
    <details className="sheet-section">
      <summary>{title}</summary>
      <ul>{entries.map((entry) => (
        <li key={entry.id}>
          <strong>{entry.name}</strong>{format && <span> {format(entry)}</span>}
          {entry.details && <p>{entry.details}</p>}
        </li>
      ))}</ul>
    </details>
  );
}

function Sheet({ character }) {
  const { hp, maxHp, ac, initiative, speed, proficiency } = character.combat;
  const stats = [["Хиты", maxHp == null ? "—" : `${number(hp)} / ${maxHp}`], ["Класс доспеха", number(ac)],
    ["Инициатива", bonus(initiative)], ["Скорость", speed == null ? "—" : `${speed} фт.`], ["Бонус мастерства", bonus(proficiency)]];
  const identity = [character.race, ...character.classes.map(({ name, subclass, level }) => `${name}${subclass ? ` (${subclass})` : ""} · ур. ${level}`), character.background].filter(Boolean).join(" · ");
  return (
    <>
      <h3>{character.name}</h3>
      {identity && <p className="sheet-muted">{identity}</p>}
      <dl className="sheet-stats">
        {stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <h4>Характеристики</h4>
      <dl className="sheet-abilities">
        {character.abilities.map(({ name, score, modifier, save }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{number(score)} <small>{bonus(modifier)}</small></dd>
            <dd className="sheet-save">Спасбросок {bonus(save)}</dd>
          </div>
        ))}
      </dl>
      <details className="sheet-section">
        <summary>Навыки</summary>
        <dl className="sheet-skills">
          {character.skills.map(({ name, bonus: value }) => <div key={name}><dt>{name}</dt><dd>{bonus(value)}</dd></div>)}
        </dl>
      </details>
      <SheetEntries title="Умения и способности" entries={character.features} />
      <SheetEntries title="Атаки" entries={character.attacks} format={(attack) => [bonus(attack.attack_bonus), attack.damage_and_type].filter(Boolean).join(" · ")} />
      <SheetEntries title="Снаряжение" entries={character.items} format={({ quantity }) => `× ${quantity}`} />
      <SheetEntries title="Заклинания" entries={character.spells} format={({ level }) => level ? `· ур. ${level}` : "· заговор"} />
      {character.description && <details className="sheet-section"><summary>О персонаже</summary><p>{character.description}</p></details>}
    </>
  );
}

function CharacterPanel({ code, account, requestSession, renameOwnActor, viewedPlayerId }) {
  const [characters, setCharacters] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const work = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const action = viewedPlayerId ? `character/?player=${viewedPlayerId}` : "character/";
    requestSession(code, { action, signal: controller.signal })
      .then((data) => setCharacters(data.characters))
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => {
      controller.abort();
      work.current?.abort();
    };
  }, [code, requestSession, viewedPlayerId]);

  async function create(event) {
    event.preventDefault();
    if (work.current) return;
    const controller = new AbortController();
    work.current = controller;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const data = await requestSession(code, { action: "character/", fields, csrfToken: account.csrfToken, signal: controller.signal });
      setCharacters(data.characters);
      renameOwnActor(data.characters[0].name);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      work.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <>
      {error && <p className="session-error" role="alert">{error}</p>}
      {characters === null ? (!error && <p role="status">Загружаем лист героя…</p>) : characters.length ? (
        <>
          {characters.length > 1 && <label className="sheet-select">Персонаж <select value={selected ?? characters[0].id} onChange={(event) => setSelected(Number(event.target.value))}>
            {characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
          </select></label>}
          <Sheet character={characters.find(({ id }) => id === selected) ?? characters[0]} />
        </>
      ) : viewedPlayerId ? <p className="sheet-muted">У этого игрока пока нет героя в сессии.</p> : (
        <form className="session-editor" onSubmit={create}>
          <p className="sheet-muted">Создайте черновик героя для этой сессии. Его имя появится в зале.</p>
          <label><span>Имя</span><input name="name" maxLength={120} required /></label>
          <label><span>Описание</span><textarea name="description" rows={4} maxLength={2000} required /></label>
          <button className="session-button" type="submit" disabled={busy}>Создать черновик героя</button>
        </form>
      )}
    </>
  );
}

function StagePanel({ title, kind, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
    <dialog className={`player-panel player-panel--${kind}`} ref={dialog} onClose={onClose} aria-labelledby="stage-panel-title">
      <header>
        <h2 id="stage-panel-title">{title}</h2>
        <button className="text-action player-panel-close" type="button" aria-label="Закрыть" onClick={() => dialog.current.close()}>×</button>
      </header>
      {children}
    </dialog>
  );
}

export function PlayerStage({ data, error, headingRef, account, requestSession, renameOwnActor, moveOwnActor }) {
  const [panel, setPanel] = useState(null);
  const [boardScene, setBoardScene] = useState(null);
  const [selectedActor, setSelectedActor] = useState(null);
  const [lighthouseFloor, setLighthouseFloor] = useState("lower");
  const inTavern = data.scene.visual === "big-catfish";
  const inHarbor = data.scene.visual === "miran-harbor";
  const inLighthouse = data.scene.visual === "lighthouse-fog";
  const inLighthouseInterior = data.scene.visual === "lighthouse-interior";
  const hasBoard = inTavern || inHarbor || inLighthouseInterior;
  const hasDiorama = hasBoard || inLighthouse;
  const boardOpen = hasBoard && boardScene === data.scene.visual;
  const asGm = data.role === "gm";
  const actorId = asGm
    ? (data.players.find(({ id }) => id === selectedActor)?.id ?? data.players[0]?.id)
    : account.user.id;
  const media = useStageMedia(data.music, data.effect);
  const soundAction = media.sound ? "Выключить звук" : "Включить звук";
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, [headingRef]);
  return (
    <section className={`player-stage${hasDiorama ? " player-stage--diorama" : ""}${inLighthouse || inLighthouseInterior ? " player-stage--lighthouse" : ""}`}
      aria-labelledby="player-stage-title">
      <h1 id="player-stage-title" className="player-sr-only" ref={headingRef} tabIndex={-1}>{data.name}</h1>
      {(inTavern || inHarbor) && <p className="tavern-name">{inHarbor ? "Пирс Мирана" : "Большой Сом"}</p>}
      {inTavern && <TavernView immersive players={data.players} playerId={actorId} onInteract={setPanel} />}
      {inHarbor && <TavernView immersive harbor players={data.players} playerId={actorId} onInteract={setPanel} />}
      {inLighthouse && <LighthouseView title={data.scene.title} />}
      {inLighthouseInterior && <LighthouseInteriorView title={data.scene.title}
        singerRevealed={data.scene.singerRevealed} playAmbient={media.playAmbient}
        players={data.players} playerId={actorId} onFloorChange={setLighthouseFloor}
        moveActor={(point) => moveOwnActor(point, actorId)} />}
      {!hasDiorama && <p className="stage-scene-title">{data.scene.title}</p>}
      {media.overlay}
      {boardOpen && inLighthouseInterior && (
        <LighthouseBoard floor={lighthouseFloor} onFloorChange={setLighthouseFloor}
          players={data.players} playerId={actorId} onSelectPlayer={asGm ? setSelectedActor : undefined}
          onMove={(point) => moveOwnActor(point, actorId)} onClose={() => setBoardScene(null)} />
      )}
      {boardOpen && !inLighthouseInterior && (
        <TavernBoard key={data.scene.visual} harbor={inHarbor} players={data.players} playerId={actorId}
          onSelectPlayer={asGm ? setSelectedActor : undefined}
          onMove={(point) => moveOwnActor(point, actorId)} onClose={() => setBoardScene(null)} />
      )}
      {error && <p className="player-stage-status session-error" role="alert">{error}</p>}
      <div className="player-hud" aria-label="Действия игрока">
        <button type="button" className="player-hud-sound" aria-pressed={media.sound} aria-label={soundAction} onClick={media.toggleSound}>
          {hasDiorama ? "Звук" : soundAction}
        </button>
        {hasBoard && <button type="button" className="player-hud-map" aria-expanded={boardOpen}
          onClick={() => setBoardScene(boardOpen ? null : data.scene.visual)}>
          {inLighthouseInterior ? "План маяка" : inHarbor ? "План гавани" : "План зала"}
        </button>}
        <button type="button" className="player-hud-note" onClick={() => setPanel("note")}>Журнал</button>
        <button type="button" className="player-hud-sheet" disabled={!actorId} onClick={() => setPanel("character")}>
          Лист героя
        </button>
      </div>
      {media.soundError && <p className="player-stage-status session-error" role="alert">Не удалось включить звук в этом браузере.</p>}
      {asGm && <a className="stage-control-link" href={`/sessions/${data.code}/control/`} target="_blank" rel="noopener" onClick={openControlWindow}>Пульт ведущего</a>}
      {panel === "note" && (
        <StagePanel title={data.scene.title} kind="note" onClose={() => setPanel(null)}>
          <p>{data.scene.narration}</p>
          {inHarbor && <details>
            <summary>Авторы моделей кораблей</summary>
            <ul>
              {harborShips.map(({ title, author, source }) => (
                <li key={title}><a href={source} target="_blank" rel="noreferrer">{title}</a> · {author}</li>
              ))}
            </ul>
            <p>Адаптированные модели. Лицензия <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.</p>
          </details>}
        </StagePanel>
      )}
      {panel === "character" && (
        <StagePanel title="Лист героя" kind="sheet" onClose={() => setPanel(null)}>
          <CharacterPanel key={actorId} code={data.code} account={account} requestSession={requestSession}
            renameOwnActor={renameOwnActor} viewedPlayerId={asGm ? actorId : undefined} />
        </StagePanel>
      )}
    </section>
  );
}
