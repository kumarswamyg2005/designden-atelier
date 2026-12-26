import { stagesOf, statusText, statusTone } from "../lib/orders";

const MARKS = {
  done: <path d="m6 6 12 12M18 6 6 18" />, // a cross-stitch
  now: <><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="1.500" /></>, // a button being sewn on
  todo: <circle cx="12" cy="12" r="2" strokeWidth="1.500" />, // a chalk dot
  stopped: <path d="M5 12h14" />,
};
const SPOKEN = { done: "done", now: "in progress", todo: "still to come", stopped: "stopped here" };

/** Order progress as a line of stitches, sewn stage by stage. `small` is the version for tables; `flat` stays on one line on phones. */
export const Stitch = ({ order, small, flat }) => {
  const stages = stagesOf(order);
  return (
    <ol className={`stitch ${small ? "stitch--small" : flat ? "stitch--flat" : "stitch--full"}`} style={{ "--n": stages.length }} aria-label="Order progress">
      {stages.map(({ label, state, sewn }, i) => (
        <li key={label} data-state={state} aria-current={state === "now" ? "step" : undefined}>
          <span className="stitch__mark"><svg viewBox="0 0 24 24" aria-hidden="true">{MARKS[state]}</svg></span>
          {i < stages.length - 1 && <span className="stitch__line" style={{ "--sewn": `${sewn}%` }} />}
          <span className={small ? "sr" : ""}>{label}</span>
          <span className="sr">, {SPOKEN[state]}</span>
          {!small && state === "now" && <span className="stitch__detail">{statusText(order.status)}</span>}
        </li>
      ))}
    </ol>
  );
};

export const Status = ({ order }) => <span className={`status status--${statusTone(order.status)}`}>{statusText(order.status)}</span>;

export const Progress = ({ order }) => <><Status order={order} /><Stitch order={order} small /></>;
