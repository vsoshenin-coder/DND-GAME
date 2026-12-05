import React, { useEffect, useRef, useState } from "react";
import { PlayerStage } from "./playerStage.jsx";
import mediaOptions from "./sessionMedia.json";

export const sessionsPath = "/sessions/";

async function requestSession(code, { action = "", fields, csrfToken, signal } = {}) {
  const response = await fetch(`/api/sessions/${code ? `${code}/` : ""}${action}`, {
    signal,
    ...(fields && {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
      body: JSON.stringify(fields),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "Не удалось связаться с сервером сессий.");
  return data;
}

function PlayerIdentifiers({ required = false }) {
  return (
    <label>
      <span>Логины или ID игроков</span>
      <textarea name="playerIdentifiers" rows={2} maxLength={1500} required={required} placeholder="Логин, #42" />
      <small>Разделяйте запятыми или вводите по одному на строку. ID виден в профиле.</small>
    </label>
  );
}

function SessionList({ data, busy, createRoom, onNavigate }) {
  return (
    <div className="session-list">
      <section aria-labelledby="rooms-title">
        <h2 id="rooms-title">Мои сессии</h2>
        {data.rooms.length ? (
          <ul className="session-rooms">
            {data.rooms.map((room) => (
              <li key={room.code}>
                <a href={`${sessionsPath}${room.code}/`} onClick={onNavigate}>{room.name}</a>
                <small>{room.role === "gm" ? "Вы ведёте" : `Ведущий: ${room.gm}`} · {room.durationHours} ч</small>
              </li>
            ))}
          </ul>
        ) : <p>Приглашённые сессии появятся здесь после того, как ведущий добавит ваш аккаунт.</p>}
      </section>
      {data.canHost && (
        <form className="session-editor" onSubmit={createRoom}>
          <h2>Новая сессия</h2>
          <label>
            <span>Название</span>
            <input name="name" defaultValue="Корабль-призрак" required maxLength={120} />
          </label>
          <label>
            <span>Длительность</span>
            <select name="durationHours"><option value="3">3 часа</option><option value="5">5 часов</option></select>
          </label>
          <PlayerIdentifiers />
          <button className="session-button" type="submit" disabled={busy}>Создать сессию</button>
        </form>
      )}
    </div>
  );
}

function PlayerList({ players }) {
  return players.length ? (
    <ul className="session-players">
      {players.map((player) => <li key={player.id}>{player.name}{player.username && <small>{player.username} · ID {player.id}</small>}</li>)}
    </ul>
  ) : <p>Ведущий пока никого не добавил.</p>;
}

function SessionControl({ data, busy, updateScene, revealSinger, addPlayers, updateMedia }) {
  const [preview, setPreview] = useState(null);
  const index = preview ?? data.currentScene;
  const scene = data.scenes[index];
  const stagePath = `${sessionsPath}${data.code}/`;
  const activeTrack = mediaOptions.tracks.find(({ id }) => id === data.music.track);
  return (
    <div className="session-room session-room--gm">
        <nav className="session-scenes" aria-label="Сцены сценария">
          <h2>Сцены</h2>
          <ol>
            {data.scenes.map((item, position) => (
              <li key={item.title}>
                <button type="button" onClick={() => setPreview(position)} aria-pressed={index === position}>
                  {item.title}{position === data.currentScene && <small>Открыта игрокам</small>}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      <article className="session-narration">
        <div className="story-theme">{index !== data.currentScene ? "Предпросмотр" : "Текущая сцена"}</div>
        <h2>{scene.title}</h2>
        <p>{scene.narration}</p>
        <div className="session-notes">
          <h3>Заметки ведущего</h3>
          <p>{scene.notes}</p>
          {scene.checks.length > 0 && <ul>{scene.checks.map((check) => <li key={check}>{check}</li>)}</ul>}
        </div>
        {index !== data.currentScene && (
          <button className="session-button" type="button" disabled={busy} onClick={() => updateScene(index)}>Показать игрокам</button>
        )}
        {index === data.currentScene && scene.visual === "lighthouse-interior" && (
          <button className="session-button" type="button" disabled={busy}
            onClick={() => revealSinger(!data.scene.singerRevealed)}>
            {data.scene.singerRevealed ? "Скрыть Певчего" : "Показать Певчего"}
          </button>
        )}
      </article>
      <div className="session-control-tools">
        <section aria-labelledby="session-music-title">
          <h2 id="session-music-title">Музыка</h2>
          <p className="control-status" role="status">{activeTrack ? `Играет «${activeTrack.label}»` : "Музыка выключена"}</p>
          <form className="session-editor" onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            updateMedia({ track: fields.get("track") });
          }}>
            <label><span>Фон</span><select name="track" defaultValue={data.music.track || mediaOptions.tracks[0].id}>
              {mediaOptions.tracks.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <div className="control-buttons">
              <button className="session-button" type="submit" disabled={busy}>Запустить</button>
              <button className="session-button" type="button" disabled={busy || !activeTrack} onClick={() => updateMedia({ track: "" })}>Остановить</button>
            </div>
          </form>
          <label className="control-volume">
            <span>Громкость · {data.music.volume}%</span>
            <select aria-label="Громкость" value={data.music.volume} disabled={busy} onChange={(event) => updateMedia({ volume: Number(event.target.value) })}>
              {[0, 20, 35, 55, 70, 85, 100].map((volume) => <option key={volume} value={volume}>{volume}%</option>)}
            </select>
          </label>
        </section>
        <section aria-labelledby="session-effects-title">
          <h2 id="session-effects-title">Эффекты</h2>
          <div className="control-buttons">{mediaOptions.effects.map(({ id, label }) => (
            <button className="session-button" key={id} type="button" disabled={busy} onClick={() => updateMedia({ effect: id })}>{label}</button>
          ))}</div>
        </section>
        <section className="session-members" aria-labelledby="room-players-title">
          <h2 id="room-players-title">Игроки</h2>
          <PlayerList players={data.players} />
          <form className="session-editor" onSubmit={addPlayers}>
            <PlayerIdentifiers required />
            <button className="session-button" type="submit" disabled={busy}>Добавить игроков</button>
            <label>
              <span>Ссылка для приглашённых</span>
              <input type="url" readOnly value={new URL(stagePath, window.location.origin).href} onFocus={(event) => event.currentTarget.select()} />
            </label>
          </form>
        </section>
      </div>
    </div>
  );
}

export function Sessions({ account, code, control, headingRef, onNavigate, navigatePage }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mutation = useRef(null);
  const userId = account?.user?.id;

  useEffect(() => {
    return () => mutation.current?.abort();
  }, []);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    let nextRefresh;
    async function loadRoom() {
      try {
        const response = await requestSession(code, { action: control ? "control/" : "", signal: controller.signal });
        setData((previous) => {
          if (previous?.stageVersion > response.stageVersion) return previous;
          if (!previous || response.scene?.visual !== previous.scene?.visual || !response.players || !previous.players) return response;
          const positions = new Map(previous.players.map(({ id, position }) => [id, position]));
          return {
            ...response,
            players: response.players.map((player) => {
              const position = positions.get(player.id);
              return position?.version > (player.position?.version ?? 0) ? { ...player, position } : player;
            }),
          };
        });
        setError("");
        if (code && !control) nextRefresh = window.setTimeout(loadRoom, 1000);
      } catch (failure) {
        if (controller.signal.aborted) return;
        setError(failure.message);
        if (code && !control) nextRefresh = window.setTimeout(loadRoom, 5000);
      }
    }
    void loadRoom();
    return () => {
      controller.abort();
      window.clearTimeout(nextRefresh);
    };
  }, [code, control, userId]);

  async function submit(fields, action, onSuccess = setData) {
    if (mutation.current) return;
    const controller = new AbortController();
    mutation.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await requestSession(code, { fields, action, csrfToken: account.csrfToken, signal: controller.signal });
      onSuccess(response);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function createRoom(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    fields.durationHours = Number(fields.durationHours);
    void submit(fields, "", (room) => navigatePage(`${sessionsPath}${room.code}/`));
  }

  function addPlayers(event) {
    event.preventDefault();
    const form = event.currentTarget;
    void submit(Object.fromEntries(new FormData(form)), "players/", (room) => {
      form.reset();
      setData(room);
    });
  }

  if (code && !control && data?.scene && userId) {
    return (
      <PlayerStage
        data={data}
        error={error}
        headingRef={headingRef}
        account={account}
        requestSession={requestSession}
        moveOwnActor={async (point, playerId) => {
          const visual = data.scene.visual;
          const fields = { ...point, visual, ...(data.role === "gm" ? { playerId } : {}) };
          const { position } = await requestSession(code, { action: "tavern-position/", fields, csrfToken: account.csrfToken });
          setData((room) => room?.scene?.visual !== visual ? room : ({
            ...room,
            players: room.players.map((player) => player.id === playerId && position.version > (player.position?.version ?? 0)
              ? { ...player, position } : player),
          }));
        }}
        renameOwnActor={(name) => setData((room) => ({
          ...room,
          players: room.players.map((player) => player.id === userId ? { ...player, name } : player),
        }))}
      />
    );
  }

  return (
    <section className="sessions" aria-labelledby="session-title">
      <header className="session-heading">
        <h1 id="session-title" ref={headingRef} tabIndex={-1}>{control ? "Пульт ведущего" : code ? "Игровая сессия" : "Сессии"}</h1>
        {control && data && (
          <div className="control-heading">
            <p>{data.name}</p>
            <a className="control-stage-link" href={`${sessionsPath}${code}/`} target="_blank" rel="noopener">Открыть игровой экран</a>
          </div>
        )}
      </header>
      {error && <p className="session-error" role="alert">{error}</p>}
      {account === null ? <p role="status">Проверяем аккаунт…</p> : !userId ? (
        <p>Войдите или создайте аккаунт игрока через меню «Войти». Ведущий сможет добавить вас по логину или ID.</p>
      ) : !data ? (!error && <p role="status">Загружаем сессии…</p>) : control ? (
        <SessionControl data={data} busy={busy} updateScene={(index) => submit({ index }, "scene/")}
          revealSinger={(singerRevealed) => submit({ singerRevealed }, "scene/")}
          addPlayers={addPlayers} updateMedia={(fields) => submit(fields, "media/")} />
      ) : (
        <SessionList data={data} busy={busy} createRoom={createRoom} onNavigate={onNavigate} />
      )}
    </section>
  );
}
