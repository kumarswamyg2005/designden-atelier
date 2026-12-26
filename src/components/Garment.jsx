import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { PatternPiece } from "./ui";

/**
 * The turnable 3D garment. `spec` comes from lib/garments. Three.js is loaded only when this is shown.
 * `ref` gives { capture() } for the picture that goes with an order, and { turn(view) }.
 */
export const Garment = ({ ref, spec, color, fabric, print, graphic, placement = "Front", text, label, controls = true, still }) => {
  const host = useRef(null);
  const scene = useRef(null);
  const look = useRef({});
  const [state, setState] = useState({ phase: "loading", percent: 0 });
  const [view, setView] = useState(graphic && placement === "Back" ? "back" : "front");
  const [attempt, setAttempt] = useState(0);

  const turn = (next) => {
    setView(next);
    scene.current?.turn(next);
  };
  useImperativeHandle(ref, () => ({ capture: () => scene.current?.capture() ?? null, turn }), []);

  useEffect(() => {
    look.current = { color, fabric, print, graphic, placement, text };
    scene.current?.show(look.current);
  }, [color, fabric, print, graphic, placement, text]);

  useEffect(() => {
    let live = true;
    const start = async () => {
      try {
        const { createGarmentScene } = await import("../lib/garmentScene");
        if (!live) return;
        scene.current ??= createGarmentScene(host.current, { still });
        scene.current.show(look.current);
        await scene.current.load(spec, (percent) => live && setState({ phase: "loading", percent }));
        if (live) setState({ phase: "ready" });
      } catch (error) {
        console.warn("The 3D garment could not be shown:", error);
        if (live) setState({ phase: "failed" });
      }
    };
    start();
    return () => { live = false; };
  }, [spec, still, attempt]);

  useEffect(() => () => {
    scene.current?.destroy();
    scene.current = null;
  }, []);

  const onKeyDown = (event) => {
    const angle = { ArrowLeft: -0.2, ArrowRight: 0.2 }[event.key];
    if (!angle) return;
    event.preventDefault();
    scene.current?.nudge(angle);
  };
  const retry = () => {
    setState({ phase: "loading", percent: 0 });
    setAttempt((n) => n + 1);
  };

  return (
    <div className={`stand ${controls ? "stand--turns" : ""}`} data-phase={state.phase}>
      <div
        ref={host} className="stand__cloth" role="img" tabIndex={state.phase === "ready" ? 0 : undefined} onKeyDown={onKeyDown}
        aria-label={`${label}, shown in 3D. Use the left and right arrow keys to turn it.`}
      />
      {state.phase === "loading" && (
        <div className="stand__cover" role="status" data-loading>
          <PatternPiece />
          <p>Laying out the pattern{state.percent ? `, ${state.percent}%` : ""}</p>
        </div>
      )}
      {state.phase === "failed" && (
        <div className="stand__cover" role="alert">
          <PatternPiece />
          <p><strong>The 3D view could not be shown.</strong><br />Your choices are kept, and you can carry on without it.</p>
          <button type="button" className="btn btn--plain btn--small" onClick={retry}>Try again</button>
        </div>
      )}
      {controls && state.phase === "ready" && (
        <div className="stand__views" role="group" aria-label="Turn the garment">
          {["front", "side", "back"].map((name) => (
            <button key={name} type="button" aria-pressed={view === name} onClick={() => turn(name)}>{name[0].toUpperCase() + name.slice(1)}</button>
          ))}
        </div>
      )}
    </div>
  );
};
