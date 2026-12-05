import React, { useEffect, useRef, useState } from "react";

const viewpoints = [
  { id: "island", label: "Весь остров", target: [0, 4.65, 0.9], offset: [13, 9.5, 28] },
  { id: "shore", label: "С воды", target: [-2.7, 3.6, 4.1], offset: [-5.7, 4.1, 21] },
  { id: "lamp", label: "У фонаря", target: [1, 8.7, -1.6], offset: [8.6, 1.4, 11] },
];

export function LighthouseView({ title }) {
  const host = useRef(null);
  const scene = useRef(null);
  const [status, setStatus] = useState("loading");
  const [viewpoint, setViewpoint] = useState(viewpoints[0].id);
  const [motion, setMotion] = useState(true);

  useEffect(() => {
    let active = true;
    import("./lighthouseScene.js").then(({ createLighthouseScene }) => {
      if (!active) return;
      scene.current = createLighthouseScene(host.current, viewpoints[0], () => setStatus("unavailable"));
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

  return (
    <>
      <div className="player-viewport" ref={host} hidden={status === "unavailable"}
        data-detail={viewpoint === "island" ? undefined : ""} />
      <p className="tavern-name">{title}</p>
      {status !== "ready" && <p className="player-stage-status" role="status">
        {status === "loading" ? "Собираем сцену маяка…" : "3D-вид недоступен. Журнал и лист героя доступны внизу."}
      </p>}
      {status === "ready" && <div className="player-camera-controls">
        <select className="player-viewpoint" value={viewpoint} aria-label="Ракурс маяка" onChange={(event) => {
          const next = viewpoints.find(({ id }) => id === event.target.value);
          if (!next) return;
          setViewpoint(next.id);
          scene.current?.moveTo(next);
        }}>
          {viewpoints.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
        <button type="button" className="player-camera player-lighthouse-motion" aria-label="Движение тумана и света"
          aria-pressed={motion} onClick={() => {
            scene.current?.setMotion(!motion);
            setMotion(!motion);
          }}>Движение</button>
      </div>}
    </>
  );
}
