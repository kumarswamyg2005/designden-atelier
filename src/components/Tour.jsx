import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast, useUser } from "../hooks";
import { personName } from "../lib/format";
import { HOME_OF } from "../lib/roles";
import { forgetPlace, keepPlace, placeOf } from "../lib/tour";
import { goToStop, startTour } from "../store";
import { Stitch } from "./Stitch";
import { Icon, Modal } from "./ui";

const STUDIO = "/customer/design-studio";
const STAND = ".studio__stand";

/** `target` is what the note is about, `clear` something else that must stay in the light, `tries` the events that count as trying it. */
const STOPS = [
  {
    path: STUDIO, target: STAND, tries: ["pointerdown", "keydown"], title: "This is your garment",
    text: "It shows every choice you make, as you make it.", ask: "Drag it round to see the back.", done: "That is how to look it over from any side.",
  },
  {
    path: STUDIO, target: "fieldset:has([name=color])", clear: STAND, tries: ["input"], title: "Pick a colour",
    text: "Everything else here works the same way.", ask: "Choose a swatch and watch the garment.", done: "The cloth changes as you choose.",
  },
  {
    path: STUDIO, target: ".field:has([name=customText])", clear: STAND, tries: ["input"], title: "Add your own words",
    text: "A name, a date, an old joke. Just above, artwork can go on the front, the back or all over.", ask: "Type something short.", done: "There it is, on the front.",
  },
  {
    path: STUDIO, target: ".studio__total", clear: STAND, title: "The price, and what comes next",
    text: "Choose a size and a name, then add it to your cart. The designer’s fee, tax and delivery are listed at checkout, before you order. Not sure yet? Save it for later.",
  },
  {
    path: "/marketplace", target: ".makers > li, .empty", title: "A designer refines it",
    text: "Each one sets their own fee and time. Choose somebody at checkout, or let our manager match you.",
  },
];
const LAST = STOPS.length + 1;
const AFTER = "After you order";

const isStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

/** One stroke of chalk round a box, not quite straight and running past its start, as a hand draws it. */
const chalkLoop = (w, h) => {
  const r = Math.min(16, w / 4, h / 4);
  return `M${r + 6} 3C${w * 0.3} -2 ${w * 0.7} 4 ${w - r} 1Q${w + 1} 0 ${w - 1} ${r}C${w + 2} ${h * 0.35} ${w - 3} ${h * 0.7} ${w} ${h - r}`
    + `Q${w} ${h + 1} ${w - r} ${h - 1}C${w * 0.65} ${h + 3} ${w * 0.3} ${h - 3} ${r} ${h}Q-1 ${h} 1 ${h - r}C-3 ${h * 0.6} 3 ${h * 0.35} 0 ${r}Q0 -3 ${r + 4} -3L${r + 34} -1`;
};

const headerEnd = () => document.querySelector(".top").getBoundingClientRect().bottom;
const isPhone = () => innerWidth < 600;
const isStacked = () => innerWidth < 860; // the studio keeps the garment above the choices

/** Where the note goes: [x, y, side]. Under or over its target if there is room, else beside it; on phones at the bottom. */
const placeNote = (target, w, h) => {
  const [vw, vh, top] = [document.documentElement.clientWidth, innerHeight, headerEnd() + 12];
  const low = vh - h - (isPhone() ? 12 : 24);
  if (!target) return [(vw - w) / 2, low, "none"];
  if (isPhone()) return (target.top + target.bottom) / 2 > low ? [(vw - w) / 2, clamp(target.top - h - 24, top, low), "over"] : [(vw - w) / 2, low, "low"];
  const x = clamp(target.left, 16, vw - w - 16);
  const y = clamp((target.top + target.bottom - h) / 2, top, low);
  const gap = 36;
  if (target.bottom + gap <= low) return [x, Math.max(target.bottom + gap, top), "under"];
  if (target.top - gap - h >= top) return [x, target.top - gap - h, "over"];
  if (target.right + gap + w <= vw - 16) return [target.right + gap, y, "right"];
  if (target.left - gap - w >= 16) return [target.left - gap - w, y, "left"];
  return [x, low, "none"];
};

/** Scroll so that the target and its note both fit, clear of whatever stays on top. */
const bring = (target, clear, noteHeight) => {
  if (getComputedStyle(target).position === "sticky") return;
  const box = target.getBoundingClientRect();
  const top = isStacked() && clear ? clear.getBoundingClientRect().bottom + 20 : headerEnd() + 28;
  const bottom = innerHeight - noteHeight - (isPhone() ? 32 : 64);
  if (box.top >= top && box.bottom <= bottom) return;
  scrollBy({ top: box.top - top - Math.max(0, (bottom - top - box.height) / 2), behavior: isStill() ? "auto" : "smooth" });
};

/** The page in half shade, a chalk mark round one thing on it, and a note about that thing. The page itself keeps working. */
const Stop = ({ at, go, end }) => {
  const stop = STOPS[at - 1];
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const arrived = useRef(0);
  const last = useRef(null); // where things were drawn last, to move on from there
  const [found, setFound] = useState({});
  const [tried, setTried] = useState(0);
  const note = useRef(null);
  const nextButton = useRef(null);
  const [light, sideLight, ring, thread] = [useRef(null), useRef(null), useRef(null), useRef(null)];
  const isHere = pathname === stop.path;
  const isShown = isHere && found.path === pathname;

  useEffect(() => {
    if (pathname === stop.path) arrived.current = at;
    else if (arrived.current === at) end(); // the customer went somewhere else
    else navigate(stop.path);
  }, [at, stop, pathname, navigate, end]);

  useEffect(() => {
    if (!isHere) { last.current = null; return; }
    const began = performance.now();
    let [frame, before, key, shift, isPlaced] = [0, began, "", [0, 0, 0, 0, 0, 0], false];

    const draw = (now) => {
      frame = requestAnimationFrame(draw);
      const target = document.querySelector(stop.target);
      if (!target && now - began < 6000) return; // the page is still loading; after that the note goes on alone
      const clear = stop.clear && document.querySelector(stop.clear);
      const [w, h] = [note.current.offsetWidth, note.current.offsetHeight];
      if (!isPlaced) {
        isPlaced = true;
        if (target) bring(target, clear, h);
        setFound({ at, path: stop.path });
      }

      const box = target?.getBoundingClientRect();
      const [x, y, side] = placeNote(box, w, h);
      // The chalk mark goes just outside its target, but stays on the screen
      const [left, top] = box ? [Math.max(box.left - 10, 8), Math.max(box.top - 10, headerEnd() + 8)] : [0, 0];
      const [wide, high] = box ? [Math.min(box.right + 10, document.documentElement.clientWidth - 8) - left, Math.min(box.bottom + 10, innerHeight - 8) - top] : [0, 0];
      const isInView = wide > 24 && high > 24;
      const goal = [x, y, left - 6, top - 6, isInView ? wide + 12 : 0, isInView ? high + 12 : 0];

      // A new stop or side starts from the last place and eases over. Scrolling is followed exactly.
      if (key !== side) {
        key = side;
        shift = last.current && !isStill() ? last.current.map((value, i) => value - goal[i]) : shift.map(() => 0);
      }
      const rest = Math.exp((before - now) / 85);
      before = now;
      shift = shift.map((value) => (Math.abs(value) < 0.3 ? 0 : value * rest));
      const drawn = goal.map((value, i) => value + shift[i]);
      const lit = clear?.getBoundingClientRect();
      const state = [...drawn, lit?.top, lit?.height, wide, high].join();
      if (state === draw.state && ring.current?.firstChild.hasAttribute("d")) return;
      draw.state = state;
      last.current = drawn;

      note.current.style.transform = `translate(${drawn[0]}px, ${drawn[1]}px)`;
      const put = (element, values) => ["x", "y", "width", "height"].forEach((name, i) => element.setAttribute(name, Math.max(values[i], name === "x" || name === "y" ? -99 : 0)));
      put(light.current, drawn.slice(2));
      put(sideLight.current, lit ? [lit.left, Math.max(lit.top, headerEnd()), lit.width, lit.bottom - Math.max(lit.top, headerEnd())] : [0, 0, 0, 0]);
      if (!ring.current) return;
      ring.current.setAttribute("transform", `translate(${left} ${top})`);
      for (const line of ring.current.children) line.setAttribute("d", isInView ? chalkLoop(wide, high) : "");
      const [from, to] = side === "over" ? [drawn[1] + h, top] : [top + high, drawn[1]];
      thread.current.setAttribute("d", isInView && ["under", "over", "low"].includes(side) && to - from > 8 && to - from < 90 ? `M${drawn[0] + 40} ${from}V${to}` : "");
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [at, stop, isHere, light, sideLight, ring, thread]);

  useEffect(() => {
    if (found.at !== at || !stop.tries) return;
    const target = document.querySelector(stop.target);
    const tick = () => setTried(at);
    stop.tries.forEach((name) => target?.addEventListener(name, tick));
    return () => stop.tries.forEach((name) => target?.removeEventListener(name, tick));
  }, [at, stop, found]);

  useEffect(() => { if (isShown) nextButton.current.focus({ preventScroll: true }); }, [at, isShown]);
  useEffect(() => {
    const escape = (event) => event.key === "Escape" && end();
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [end]);

  const isDone = tried === at;
  return (
    <div className="tour" data-shown={isShown}>
      <svg className="tour__shade" aria-hidden="true">
        <mask id="tour-light">
          <rect width="100%" height="100%" fill="#fff" />
          <rect ref={light} rx="3" /><rect ref={sideLight} />
        </mask>
        <rect width="100%" height="100%" mask="url(#tour-light)" />
        {found.at === at && (
          <g key={at}>
            <g ref={ring} className="tour__chalk"><path pathLength="1" /><path pathLength="1" /></g>
            <path ref={thread} className="tour__thread" />
          </g>
        )}
      </svg>
      <section className="tour__note" ref={note} role="dialog" aria-labelledby="tour-title" aria-describedby="tour-text">
        <button type="button" className="icon-btn tour__close" aria-label="Close the tutorial" onClick={end}><Icon name="close" /></button>
        <div key={at} className="tour__words" aria-live="polite">
          <h2 id="tour-title">{stop.title}</h2>
          <p id="tour-text">{stop.text}</p>
          {stop.ask && (
            <p className="tour__try" data-done={isDone}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{isDone ? <path d="m6 6 12 12M18 6 6 18" pathLength="1" /> : <circle cx="12" cy="12" r="2.500" />}</svg>
              {isDone ? stop.done : stop.ask}
            </p>
          )}
        </div>
        <div className="tour__foot">
          <div className="tour__count" role="img" aria-label={`Stop ${at} of ${STOPS.length}`}>{STOPS.map(({ title }, i) => <i key={title} data-sewn={i < at} />)}</div>
          {at > 1 && <button type="button" className="btn btn--plain btn--small" onClick={() => go(at - 1)}>Back</button>}
          <button type="button" className="btn btn--small" ref={nextButton} onClick={() => go(at + 1)}>Next</button>
        </div>
      </section>
    </div>
  );
};

/** A shirt drafted in chalk, then sewn, then coloured. Plays once. */
const Fitting = () => (
  <div className="fitting" aria-hidden="true">
    <svg viewBox="0 0 120 140">
      <mask id="fitting-sewn"><path className="fitting__sewn" d="M97 25 88 49v77H32V49l-9-24" pathLength="1" /></mask>
      <path className="fitting__cloth" d="M42 8c4 9 32 9 36 0l26 13 12 32-19 8-4-10v80H27V51l-4 10-19-8 12-32z" pathLength="1" />
      <path className="fitting__grain" d="M60 46v58m0-58-4 7m4-7 4 7m-4 51-4-7m4 7 4-7M27 84h-6m72 0h6" />
      <path className="fitting__seam" d="M97 25 88 49v77H32V49l-9-24" mask="url(#fitting-sewn)" />
      <path className="fitting__needle" d="M-1 0h13m-3-1.200h1.500" />
    </svg>
  </div>
);

const Welcome = ({ name, reached, go, end }) => (
  <Modal title="Your first fitting" wide onClose={end}>
    <div className="welcome">
      <Fitting />
      <div className="stack">
        {reached > 0 ? (
          <>
            <h2>Welcome back, {name}</h2>
            <p>Last time you got as far as “{STOPS[reached - 1]?.title || AFTER}”. You can carry on from there.</p>
            <div className="row">
              <button type="button" className="btn" autoFocus onClick={() => go(reached)}>Carry on</button>
              <button type="button" className="btn btn--plain" onClick={() => go(1)}>Start again</button>
              <button type="button" className="btn btn--plain" onClick={end}>Not now</button>
            </div>
          </>
        ) : (
          <>
            <h2>Welcome, {name}</h2>
            <p>In about a minute you will turn a garment round, colour it and put your words on it. Then you will meet the designers and see what happens after you order.</p>
            <p className="muted">You can stop at any time. What you design on the way is kept.</p>
            <div className="row">
              <button type="button" className="btn" autoFocus onClick={() => go(1)}>Start the fitting</button>
              <button type="button" className="btn btn--plain" onClick={end}>Not now</button>
            </div>
          </>
        )}
      </div>
    </div>
  </Modal>
);

const JOURNEY = ["pending", "design_in_progress", "design_pending_customer_approval", "in_production", "out_for_delivery", "delivered"];

/** An example order going through all its stages, on the same stitched line that real orders have. */
const After = ({ go, leave, end }) => {
  const [stage, setStage] = useState(() => (isStill() ? JOURNEY.length - 1 : 0));
  useEffect(() => {
    if (stage === JOURNEY.length - 1) return;
    const timer = setTimeout(() => setStage(stage + 1), 850);
    return () => clearTimeout(timer);
  }, [stage]);
  return (
    <Modal title={AFTER} wide onClose={end}>
      <div className="stack after">
        <p>Every order has a page with this line on it. It is sewn on, stage by stage, as your garment moves along.</p>
        <Stitch order={{ status: JOURNEY[stage], orderType: "custom" }} flat />
        <dl>
          <dt>Approval is up to you</dt><dd>The bell at the top tells you when your design is ready. Nothing is cut until you say yes, and you can ask for changes.</dd>
          <dt>Keep the delivery code until the door</dt><dd>Four digits appear on the order page when the courier is close. Read them out once you have the parcel in front of you.</dd>
          <dt>In a hurry?</dt><dd><button type="button" className="link" onClick={() => leave("/shop")}>The shop</button> has ready-made pieces that skip the design stages.</dd>
        </dl>
        <div className="modal__foot">
          <button type="button" className="btn btn--plain" onClick={() => go(LAST - 1)}>Back</button>
          <button type="button" className="btn" autoFocus onClick={() => leave(STUDIO)}>Go to my design</button>
        </div>
      </div>
    </Modal>
  );
};

const Guide = ({ user }) => {
  const at = useSelector((state) => state.tour);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const { pathname } = useLocation();

  useEffect(() => {
    const reached = at === null ? placeOf(user.id) : null;
    if (reached === null) return;
    // Cut off on the page of the stop itself: go straight on. Anywhere else, ask on the customer's own page.
    if (STOPS[reached - 1]?.path === pathname) dispatch(goToStop(reached));
    else if (pathname === HOME_OF.customer) dispatch(startTour());
  }, [at, pathname, user.id, dispatch]);

  const go = useCallback((next) => { keepPlace(user.id, next); dispatch(goToStop(next)); }, [dispatch, user.id]);
  const finish = useCallback(() => { forgetPlace(); dispatch(goToStop(null)); }, [dispatch]);
  const end = useCallback(() => { finish(); toast("The tutorial is in your account menu whenever you want it."); }, [finish, toast]);

  if (at === null) return null;
  if (at === 0) return <Welcome name={personName(user).split(" ")[0]} reached={placeOf(user.id)} go={go} end={end} />;
  if (at === LAST) return <After go={go} leave={(path) => { finish(); navigate(path); }} end={finish} />;
  return <Stop at={at} go={go} end={end} />;
};

/** The tutorial for customers. It starts by itself after signing up, and from the account menu, My orders and Help at any time. */
export const Tour = () => {
  const user = useUser();
  return user?.role === "customer" ? <Guide key={user.id} user={user} /> : null;
};
