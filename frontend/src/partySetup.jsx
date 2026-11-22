import React, { useEffect, useState } from "react";
import { AdventurePicture, ModelCredit } from "./catalog.jsx";

const maxPlayers = 8;
const blankCharacter = { name: "", description: "" };
const durations = [3, 5];

function readPlan(key) {
  const defaults = { count: 4, duration: 3, gmId: "", characters: [] };
  try {
    const saved = JSON.parse(window.localStorage.getItem(key));
    if (!saved || !Number.isInteger(saved.count) || saved.count < 1 || saved.count > maxPlayers) return defaults;
    return {
      count: saved.count,
      duration: durations.includes(saved.duration) ? saved.duration : defaults.duration,
      gmId: typeof saved.gmId === "string" ? saved.gmId : "",
      // Older drafts may contain a free-text GM or a date entered before scheduling is available.
      ...(typeof saved.gm === "string" && { gm: saved.gm }),
      ...(typeof saved.date === "string" && { date: saved.date }),
      characters: Array.isArray(saved.characters) ? saved.characters.slice(0, saved.count).map((character) => ({
        name: typeof character?.name === "string" ? character.name : "",
        description: typeof character?.description === "string" ? character.description : "",
      })) : [],
    };
  } catch {
    return defaults;
  }
}

export function PartySetup({ adventure, headingRef }) {
  const storageKey = `dnd-party-plan:${adventure.id}`;
  const [plan, setPlan] = useState(() => readPlan(storageKey));
  const [feedback, setFeedback] = useState(null);
  const [gameMasters, setGameMasters] = useState(null);
  const [gameMastersError, setGameMastersError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadGameMasters() {
      try {
        const response = await fetch("/api/account/game-masters/", { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load game masters");
        const data = await response.json();
        setGameMasters(data.gameMasters);
      } catch (error) {
        if (error.name !== "AbortError") setGameMastersError(true);
      }
    }
    void loadGameMasters();
    return () => controller.abort();
  }, []);

  const gameMaster = gameMasters?.find(({ id, displayName }) => plan.gmId
    ? String(id) === plan.gmId
    : displayName.toLowerCase() === plan.gm?.trim().toLowerCase());
  const gmValue = gameMaster ? String(gameMaster.id) : "";

  function updatePlan(field, value) {
    setFeedback(null);
    setPlan((current) => ({ ...current, [field]: value }));
  }

  function updateCharacter(index, field, value) {
    setFeedback(null);
    setPlan((current) => {
      const characters = [...current.characters];
      characters[index] = { ...(characters[index] ?? blankCharacter), [field]: value };
      return { ...current, characters };
    });
  }

  function savePlan(event) {
    event.preventDefault();
    const characters = Array.from({ length: plan.count }, (_, index) => {
      const character = plan.characters[index] ?? blankCharacter;
      return { name: character.name.trim(), description: character.description.trim() };
    });
    const missing = characters.findIndex(({ description }) => !description);
    if (missing !== -1) {
      const field = event.currentTarget.elements.namedItem(`description-${missing}`);
      field.setCustomValidity("Добавьте описание персонажа.");
      field.reportValidity();
      return;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ ...plan, gmId: gmValue || plan.gmId, characters }));
      setFeedback({ message: "План сохранён в этом браузере." });
    } catch {
      setFeedback({ error: true, message: "Не удалось сохранить план в этом браузере." });
    }
  }

  return (
    <section className="party-setup" aria-labelledby="party-title" style={{ "--accent": adventure.color }}>
      <div className="party-layout">
        <section className="party-intro" aria-labelledby="party-prologue-title">
          <header className="party-heading">
            <p className="story-theme">{adventure.title}</p>
            <h1 id="party-title" ref={headingRef} tabIndex={-1}>Подготовка партии</h1>
          </header>
          <AdventurePicture adventureId={adventure.id} className="party-cover" scene={adventure.partyCover} />
          <div className="party-prologue">
            <h2 id="party-prologue-title">Пролог</h2>
            <p>{adventure.prologue}</p>
            <ModelCredit credit={adventure.credit} />
          </div>
        </section>
        <form className="party-form" onSubmit={savePlan}>
          <div className="party-actions">
            {feedback && <p className={feedback.error ? "party-error" : "party-hint"} role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
            <button type="submit" className="party-save">Сохранить план</button>
          </div>
          <div className="party-options">
            <label>
              Игроков
              <select value={plan.count} onChange={(event) => updatePlan("count", Number(event.target.value))} aria-describedby="party-count-note">
                {Array.from({ length: maxPlayers }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
              </select>
              <span id="party-count-note" className="party-hint">Ведущий отдельно.</span>
            </label>
            <fieldset className="party-duration">
              <legend>Длительность</legend>
              <div>
                {durations.map((hours) => (
                  <label key={hours}>
                    <input type="radio" name="duration" value={hours} checked={plan.duration === hours} onChange={() => updatePlan("duration", hours)} />
                    {hours === 3 ? "3 часа" : "5 часов"}
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              Ведущий
              <select
                value={gmValue}
                disabled={!gameMasters?.length}
                onChange={(event) => {
                  const gmId = event.target.value;
                  setFeedback(null);
                  setPlan((current) => ({ ...current, gmId, gm: undefined }));
                }}
              >
                <option value="">
                  {gameMastersError ? "Список недоступен" : !gameMasters ? "Загружаем…" : gameMasters.length ? "Выберите ведущего" : "Нет ведущих"}
                </option>
                {gameMasters?.map(({ id, displayName }) => <option key={id} value={id}>{displayName}</option>)}
              </select>
            </label>
          </div>
          <section className="party-characters" aria-labelledby="party-characters-title">
            <h2 id="party-characters-title">Персонажи</h2>
            <p className="party-hint" id="party-character-hint">{adventure.characterPrompt}</p>
            <div className="party-character-grid">
              {Array.from({ length: plan.count }, (_, index) => {
                const character = plan.characters[index] ?? blankCharacter;
                return (
                  <fieldset className="party-character" key={index}>
                    <legend>Игрок {index + 1}</legend>
                    <label>
                      Имя персонажа <span className="party-hint">· необязательно</span>
                      <input value={character.name} onChange={(event) => updateCharacter(index, "name", event.target.value)} maxLength={120} />
                    </label>
                    <label>
                      Описание персонажа
                      <textarea
                        name={`description-${index}`}
                        value={character.description}
                        onChange={(event) => {
                          event.currentTarget.setCustomValidity("");
                          updateCharacter(index, "description", event.target.value);
                        }}
                        rows={2}
                        maxLength={2000}
                        aria-describedby="party-character-hint"
                        required
                      />
                    </label>
                  </fieldset>
                );
              })}
            </div>
          </section>
        </form>
      </div>
    </section>
  );
}
