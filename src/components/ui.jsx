import { useEffect, useId, useRef } from "react";
import { Link } from "react-router-dom";
import { errorText } from "../lib/format";

const PATHS = {
  bell: "M6 16V10a6 6 0 0 1 12 0v6l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0",
  bag: "M5 8h14l1 12.5H4zM8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6 6 18",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1-4 4-5.5 7.5-5.5s6.500 1.500 7.500 5.500",
  heart: "M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 7.500 2.800C19.500 15.400 12 20 12 20z",
  star: "m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.900-5.200 2.900 1-5.900L3.500 9.700l5.900-.8z",
};
export const Icon = ({ name, filled }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" style={filled ? { fill: "currentColor" } : undefined}>
    <path d={PATHS[name]} />
  </svg>
);

/** The drafted front of a shirt: seam line, notches, grain line. */
export const PatternPiece = ({ className }) => (
  <svg className={`pattern ${className || ""}`} viewBox="0 0 120 140" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
    <path d="M42 8c4 9 32 9 36 0l26 13 12 32-19 8-4-10v80H27V51l-4 10-19-8 12-32z" />
    <path d="M44 14c5 9 27 9 32 0m21 11-9 24v77H32V49l-9-24" strokeDasharray="4 3" />
    <path d="M60 46v58m0-58-4 7m4-7 4 7m-4 51-4-7m4 7 4-7M27 84h-6m72 0h6" />
  </svg>
);

/** Page frame: title for the tab, heading, optional intro and actions. */
export const Page = ({ title, tab, lead, back, actions, children }) => (
  <div className="page wrap">
    <title>{`${tab || title} | DesignDen`}</title>
    <header className="page__head">
      <div>
        {back && <Link className="back" to={back[0]}>{back[1]}</Link>}
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
    {children}
  </div>
);

export const Bones = ({ rows = 4 }) => (
  <div className="stack" role="status" data-loading>
    <span className="sr">Loading</span>
    {Array.from({ length: rows }, (_, i) => <span key={i} className="bone" style={{ width: `${[92, 70, 84, 58][i % 4]}%`, height: i ? 16 : 28 }} />)}
  </div>
);

export const Problem = ({ error, retry, what = "This page" }) => (
  <div className="note note--bad" role="alert">
    <p><strong>{what} could not be loaded.</strong> {errorText(error)}</p>
    {retry && <p><button type="button" className="link" onClick={retry}>Try again</button></p>}
  </div>
);

export const Empty = ({ title, children, action }) => (
  <div className="empty">
    <PatternPiece />
    <div>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action && <Link className="btn btn--plain" to={action[0]}>{action[1]}</Link>}
    </div>
  </div>
);

/** Shows loading, error, or the children once `request` (from useGet) has data. */
export const Result = ({ request, what, rows, children }) =>
  request.data ? children(request.data)
  : request.error ? <Problem error={request.error} retry={request.reload} what={what} />
  : <Bones rows={rows} />;

/** A labelled input, select (give `options`) or textarea, with hint and error linked to it. */
export const Field = ({ label, hint, error, as: Tag = "input", options, className = "", ...props }) => {
  const id = useId();
  const Control = options ? "select" : Tag;
  const describedBy = [error && `${id}-e`, hint && `${id}-h`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <Control id={id} className="input" aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...props}>
        {options?.map((option) => {
          const [value, text] = Array.isArray(option) ? option : [option, option];
          return <option key={value} value={value}>{text}</option>;
        })}
      </Control>
      {error && <span className="field__error" id={`${id}-e`}>{error}</span>}
      {hint && <span className="field__hint" id={`${id}-h`}>{hint}</span>}
    </div>
  );
};

/** A row of choices shown as buttons. */
export const Options = ({ legend, name, options, value, onChange, disabled = [] }) => (
  <fieldset className="stack stack--tight">
    <legend className="legend">{legend}</legend>
    <div className="options">
      {options.map((option) => (
        <label className="option" key={option}>
          <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} disabled={disabled.includes(option)} />
          <span>{option}</span>
        </label>
      ))}
    </div>
  </fieldset>
);

export const Stepper = ({ label, value, onChange, max = 100, busy }) => (
  <div className="stepper" role="group" aria-label={label}>
    <button type="button" aria-label="One less" disabled={busy || value <= 1} onClick={() => onChange(value - 1)}>−</button>
    <output aria-live="polite">{value}</output>
    <button type="button" aria-label="One more" disabled={busy || value >= max} onClick={() => onChange(value + 1)}>+</button>
  </div>
);

/** A measuring tape from 0 to 100. */
export const Tape = ({ label, value, onChange, step = 5 }) => {
  const id = useId();
  return (
    <div className="tape">
      <div className="tape__top"><label htmlFor={id} className="legend">{label}</label><output htmlFor={id}>{value}%</output></div>
      <input id={id} type="range" min="0" max="100" step={step} value={value} style={{ "--at": `${value}%` }} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
};

export const Modal = ({ title, onClose, wide, children }) => {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref} className={`modal ${wide ? "modal--wide" : ""}`} aria-labelledby={id}
      onCancel={(event) => {
        // Closing a file picker inside the dialog sends a "cancel" through here as well
        if (event.target !== ref.current) return;
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => event.target === ref.current && onClose()}
    >
      <div className="modal__head">
        <h3 id={id}>{title}</h3>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="modal__body">{children}</div>
    </dialog>
  );
};

/** Asks before something that cannot be undone. */
export const Confirm = ({ title, children, action, danger, busy, onConfirm, onClose }) => (
  <Modal title={title} onClose={onClose}>
    {children}
    <div className="modal__foot">
      <button type="button" className="btn btn--plain" onClick={onClose}>Go back</button>
      <button type="button" className={`btn ${danger ? "btn--danger" : ""}`} disabled={busy} onClick={onConfirm}>{action}</button>
    </div>
  </Modal>
);

export const Tabs = ({ label, tabs, value, onChange }) => (
  <div className="tabs" role="group" aria-label={label}>
    {tabs.map(([key, text]) => (
      <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>
    ))}
  </div>
);

/** Columns are [heading, (row) => cell, "r" for right-aligned]. Becomes stacked rows on phones. */
export const Table = ({ caption, columns, rows, rowKey = (row) => row._id }) => (
  <table className="table">
    <caption className="sr">{caption}</caption>
    <thead><tr>{columns.map(([heading, , align], i) => <th key={i} className={align} scope="col">{heading || <span className="sr">Actions</span>}</th>)}</tr></thead>
    <tbody>
      {rows.map((row) => (
        <tr key={rowKey(row)}>
          {columns.map(([heading, cell, align], i) => <td key={i} className={align} data-label={heading}><div>{cell(row)}</div></td>)}
        </tr>
      ))}
    </tbody>
  </table>
);

export const Stars = ({ value, total }) =>
  value > 0 ? (
    <span className="stars"><Icon name="star" filled /><span className="num">{Number(value).toFixed(1)}</span>{total > 0 && <span className="muted">({total})</span>}</span>
  ) : <span className="muted">No ratings yet</span>;

export const Rate = ({ value, onChange, legend = "Your rating" }) => (
  <fieldset>
    <legend className="legend">{legend}</legend>
    <div className="rate">
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n}>
          <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} aria-label={`${n} out of 5`} />
          <Icon name="star" />
        </label>
      ))}
    </div>
  </fieldset>
);

export const Figures = ({ items }) => (
  <dl className="figures">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
);

export const Thumb = ({ src, alt = "", small, color }) =>
  src ? <img className={`thumb ${small ? "thumb--small" : ""}`} src={src} alt={alt} loading="lazy" />
  : <span className={`thumb thumb--chip ${small ? "thumb--small" : ""}`} style={color ? { "--cloth": color } : undefined}><PatternPiece /></span>;
