const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const wave = (frequency, time) => Math.sin(2 * Math.PI * frequency * time);
const patterns = {
  tavern: { beat: 0.5, notes: [57, 60, 64, 67, 64, 60, 55, 57, 53, 57, 60, 64, 62, 60, 55, 57], bass: [45, 48, 41, 43] },
  sea: { beat: 0.8, notes: [52, 59, 64, 59, 54, 59, 66, 59, 52, 57, 64, 57, 50, 57, 62, 57], bass: [40, 42, 40, 38] },
  fog: { beat: 0.72, notes: [48, 55, 58, 55, 47, 54, 57, 54, 46, 53, 56, 53, 47, 54, 57, 54], bass: [36, 35, 34, 35] },
  danger: { beat: 0.28, notes: [45, 52, 48, 52, 45, 55, 48, 52, 44, 51, 47, 51, 44, 54, 47, 51], bass: [33, 33, 32, 32] },
};

function trackSample(id, pattern, t) {
  const step = Math.min(pattern.notes.length - 1, Math.floor(t / pattern.beat));
  const local = t - step * pattern.beat;
  const note = hz(pattern.notes[step]);
  const bass = hz(pattern.bass[Math.floor(step / 4)]);
  const phrase = t - Math.floor(step / 4) * pattern.beat * 4;
  const attack = Math.min(1, local / 0.025);
  const release = Math.min(1, (pattern.beat - local) / 0.1);
  const decay = Math.exp(-local * (id === "sea" || id === "fog" ? 2 : 5));
  const pluck = (wave(note, local) + wave(note * 2, local) * 0.24 + wave(note * 3, local) * 0.07) * attack * release * decay;
  const undertone = (wave(bass, phrase) + wave(bass * 1.5, phrase) * 0.25) *
    Math.sin(Math.PI * phrase / (pattern.beat * 4)) ** 2;
  return 0.19 * pluck + 0.12 * undertone;
}

function effectSample(id, t, noise) {
  if (id === "lighthouse-drip") {
    const echo = t < .16 ? 0 : .23 * wave(780, t - .16) * Math.exp(-(t - .16) * 13);
    return .19 * (wave(960 - t * 560, t) * Math.exp(-t * 15) + echo);
  }
  if (id === "lighthouse-creak") {
    const pressure = Math.sin(Math.PI * Math.min(1, t / .92)) ** 2;
    return .14 * pressure * (wave(108 + 47 * t, t) * .44 + noise * (1.1 + .4 * wave(21, t)));
  }
  if (id === "lighthouse-murmur") {
    const syllables = Math.max(0, wave(2.2, t)) ** 2;
    const whisper = wave(99 + 9 * wave(1.7, t), t) + wave(238, t) * .31 + noise * 1.7;
    return .048 * syllables * whisper;
  }
  if (id === "bell") return 0.34 * (wave(446, t) + 0.31 * wave(1194, t) + 0.18 * wave(1663, t)) * Math.exp(-t * 3);
  if (id === "knock") {
    const elapsed = t % 0.18;
    return t < 0.52 ? Math.exp(-elapsed * 42) * (wave(92, elapsed) * 0.38 + noise * 0.2) : 0;
  }
  return (id === "thunder" ? 0.36 : 0.16) * (noise * 0.68 + wave(42, t) * 0.32) * Math.exp(-t * 2);
}

export function createStageAudio() {
  const context = new AudioContext();
  const level = context.createGain();
  level.connect(context.destination);
  const buffers = new Map();
  let current = null;
  let activeTrack = "";

  function bufferFor(id, loop) {
    if (buffers.has(id)) return buffers.get(id);
    const pattern = patterns[id];
    const duration = loop ? pattern.beat * pattern.notes.length : 1.65;
    const rate = 22050;
    const buffer = context.createBuffer(1, Math.ceil(duration * rate), rate);
    const samples = buffer.getChannelData(0);
    let random = 3731;
    let noise = 0;
    for (let index = 0; index < samples.length; index++) {
      const t = index / rate;
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      noise = noise * 0.91 + (random / 2147483648 - 1) * 0.09;
      const fade = Math.max(0, Math.min(1, t / 0.018, (duration - t) / 0.035));
      samples[index] = fade * (loop ? trackSample(id, pattern, t) : effectSample(id, t, noise));
    }
    buffers.set(id, buffer);
    return buffer;
  }

  return {
    resume() { return context.resume(); },
    suspend() { return context.suspend(); },
    setMusic(track, volume) {
      level.gain.setTargetAtTime(volume / 100, context.currentTime, 0.12);
      if (track === activeTrack) return;
      current?.stop();
      current = null;
      activeTrack = track;
      if (!patterns[track]) return;
      current = context.createBufferSource();
      current.buffer = bufferFor(track, true);
      current.loop = true;
      current.connect(level);
      current.start();
    },
    playEffect(id) {
      const source = context.createBufferSource();
      source.buffer = bufferFor(id, false);
      source.connect(level);
      source.start();
    },
    dispose() { if (context.state !== "closed") void context.close(); },
  };
}
