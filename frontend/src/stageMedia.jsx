import React, { useCallback, useEffect, useRef, useState } from "react";
import { createStageAudio } from "./stageAudio.js";

export function useStageMedia({ track, volume }, effect) {
  const audio = useRef(null);
  const lastEffect = useRef(null);
  const [sound, setSound] = useState(false);
  const [soundError, setSoundError] = useState(false);
  const [visual, setVisual] = useState(null);

  useEffect(() => () => audio.current?.dispose(), []);
  useEffect(() => {
    if (sound) audio.current?.setMusic(track, volume);
  }, [sound, track, volume]);
  useEffect(() => {
    if (!effect || effect.at === lastEffect.current) return;
    lastEffect.current = effect.at;
    if (Math.abs(Date.now() - Date.parse(effect.at)) > 4500) return;
    if (sound) audio.current?.playEffect(effect.id);
    if (effect.id === "thunder" || effect.id === "mist") setVisual(effect);
  }, [effect, sound]);

  async function toggleSound() {
    try {
      audio.current ??= createStageAudio();
      if (sound) await audio.current.suspend();
      else await audio.current.resume();
      setSound(!sound);
      setSoundError(false);
    } catch {
      setSoundError(true);
    }
  }

  const playAmbient = useCallback((id) => {
    if (sound) audio.current?.playEffect(id);
  }, [sound]);

  return {
    sound,
    soundError,
    toggleSound,
    playAmbient,
    overlay: visual && (
      <div key={visual.at} className={`stage-effect stage-effect--${visual.id}`} aria-hidden="true"
        onAnimationEnd={() => setVisual((current) => current?.at === visual.at ? null : current)} />
    ),
  };
}
