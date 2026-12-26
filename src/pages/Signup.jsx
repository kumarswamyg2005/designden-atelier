import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { Field, Page } from "../components/ui";
import { useForm, useToast } from "../hooks";
import { SPECIALIZATIONS } from "../lib/designers";
import { errorText, readFile } from "../lib/format";
import { HOME_OF } from "../lib/roles";
import { keepPlace } from "../lib/tour";
import { email, password, phone, pincode, required } from "../lib/rules";
import { http } from "../services/api";
import { setUser } from "../store";

const ROLES = [
  ["customer", "A customer", "Shop, design clothes and follow your orders."],
  ["designer", "A designer", "Refine customers’ designs and earn your fee on each order."],
  ["manager", "A manager", "Run orders, production and stock."],
  ["delivery", "A courier", "Pick up and deliver finished orders."],
];
const between = (low, high, message) => (value) => (value !== "" && Number(value) >= low && Number(value) <= high ? "" : message);
const MAX_WORK = 6;

const Signup = () => {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const { user } = useSelector((store) => store.session);
  const dispatch = useDispatch();
  const toast = useToast();
  const [role, setRole] = useState(HOME_OF[params.get("role")] && params.get("role") !== "admin" ? params.get("role") : "customer");
  const [work, setWork] = useState([]);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);

  const rules = {
    name: required("your name"),
    username: (value) => (/^[\w.-]{3,30}$/.test(value.trim()) ? "" : "Use 3 to 30 letters, digits, dots, dashes or underscores"),
    email,
    contactNumber: phone,
    password,
    again: (value, all) => (value === all.password ? "" : "The two passwords are different"),
    ...(role === "customer" && {
      // The address is optional, but half an address is no use
      street: (value, all) => (!value.trim() && (all.city + all.state + all.pincode).trim() ? "Enter the street" : ""),
      city: (value, all) => (!value.trim() && all.street.trim() ? "Enter the city" : ""),
      state: (value, all) => (!value.trim() && all.street.trim() ? "Enter the state" : ""),
      pincode: (value, all) => (all.street.trim() ? pincode(value) : ""),
    }),
    ...(role === "designer" && {
      bio: (value) => (value.trim().length >= 50 ? "" : `Write at least 50 characters (${value.trim().length} so far)`),
      experience: between(0, 60, "Enter years as a number"),
      designFee: between(100, 10000, "Enter a fee from ₹100 to ₹10,000"),
      turnaroundDays: between(1, 60, "Enter from 1 to 60 days"),
    }),
  };

  const { errors, submit } = useForm(rules, async (values, form) => {
    const specializations = new FormData(form).getAll("specializations");
    if (role === "designer" && !specializations.length) return setProblem("Tick at least one thing you work on.");
    setBusy(true);
    setProblem("");
    try {
      const answer = await http.post("/api/auth/signup", {
        role, name: values.name.trim(), username: values.username.trim(), email: values.email.trim(), contactNumber: values.contactNumber.trim(), password: values.password,
        ...(values.street?.trim() && { address: { street: values.street.trim(), city: values.city.trim(), state: values.state.trim(), pincode: values.pincode.trim() } }),
        ...(role === "designer" && {
          designerProfile: { bio: values.bio.trim(), specializations, experience: Number(values.experience), designFee: Number(values.designFee), turnaroundDays: Number(values.turnaroundDays), portfolio: work },
        }),
      });
      if (answer.requiresApproval) setWaiting(true);
      else {
        if (role === "customer") keepPlace(answer.user.id, 0);
        dispatch(setUser(answer.user));
      }
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  });

  const addWork = async (event) => {
    const files = [...event.target.files];
    event.target.value = "";
    try {
      const pictures = await Promise.all(files.slice(0, MAX_WORK - work.length).map(async (file) => ({ title: file.name.replace(/\.\w+$/, "").replace(/[-_]+/g, " "), image: await readFile(file, { maxMB: 1 }) })));
      setWork((current) => [...current, ...pictures]);
    } catch (error) {
      toast(errorText(error), "error");
    }
  };

  if (user) return <Navigate to={state?.from || HOME_OF[user.role]} replace />;
  if (waiting) {
    return (
      <Page title="Your account is waiting for approval" tab="Account created">
        <div className="stack"><p>An admin looks at every new {role === "delivery" ? "courier" : role} account before it opens. You can log in as soon as yours is approved.</p><p><Link to="/">Go to the home page</Link></p></div>
      </Page>
    );
  }
  return (
    <Page title="Create an account" lead={<>Already have one? <Link to="/login" state={state}>Log in</Link></>}>
      <form className="form signup" onSubmit={submit} noValidate>
        <fieldset>
          <legend className="legend" style={{ marginBottom: 8 }}>I am</legend>
          <div className="signup__roles">
            {ROLES.map(([value, title, text]) => (
              <label className="choice" key={value}>
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                <span><strong>{title}</strong><br /><span className="muted small">{text}</span></span>
              </label>
            ))}
          </div>
          {role !== "customer" && <p className="field__hint" style={{ marginTop: 8 }}>An admin approves this kind of account before you can log in.</p>}
        </fieldset>

        <div className="two">
          <Field label="Full name" name="name" autoComplete="name" error={errors.name} />
          <Field label="Username" name="username" autoComplete="off" autoCapitalize="none" error={errors.username} hint="Shown with your reviews" />
          <Field label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
          <Field label="Mobile number" name="contactNumber" type="tel" autoComplete="tel-national" error={errors.contactNumber} />
          <Field label="Password" name="password" type="password" autoComplete="new-password" error={errors.password} hint="8 characters or more, with a capital letter, a number and a symbol" />
          <Field label="Password again" name="again" type="password" autoComplete="new-password" error={errors.again} />
        </div>

        {role === "customer" && (
          <fieldset className="stack">
            <legend><h2>Where we deliver</h2></legend>
            <p className="muted">You can leave this out and add it when you order.</p>
            <Field label="Street and house number" name="street" autoComplete="street-address" error={errors.street} />
            <div className="two">
              <Field label="City" name="city" autoComplete="address-level2" error={errors.city} />
              <Field label="State" name="state" autoComplete="address-level1" error={errors.state} />
              <Field label="Pincode" name="pincode" inputMode="numeric" maxLength={6} autoComplete="postal-code" error={errors.pincode} />
            </div>
          </fieldset>
        )}

        {role === "designer" && (
          <fieldset className="stack stack--loose">
            <legend><h2>Your work</h2></legend>
            <Field as="textarea" label="About you" name="bio" maxLength={600} error={errors.bio} hint="What you make and how you work. Customers read this first." />
            <fieldset className="stack stack--tight">
              <legend className="legend">I work on</legend>
              <div className="options">
                {SPECIALIZATIONS.map((name) => <label className="option" key={name}><input type="checkbox" name="specializations" value={name} /><span>{name}</span></label>)}
              </div>
            </fieldset>
            <div className="two">
              <Field label="Years of experience" name="experience" type="number" min="0" max="60" error={errors.experience} />
              <Field label="Fee per order, in rupees" name="designFee" type="number" min="100" max="10000" step="50" defaultValue="500" error={errors.designFee} hint="You keep all of it" />
              <Field label="Days you usually need" name="turnaroundDays" type="number" min="1" max="60" defaultValue="7" error={errors.turnaroundDays} />
            </div>
            <div className="stack stack--tight">
              <span className="legend">Pictures of your work</span>
              {work.length > 0 && (
                <ul className="uploads">
                  {work.map((item, i) => (
                    <li key={item.image.slice(-40) + i}>
                      <img src={item.image} alt="" />
                      <input className="input" aria-label={`Title of picture ${i + 1}`} value={item.title} maxLength={80} onChange={(event) => setWork(work.map((other, at) => (at === i ? { ...other, title: event.target.value } : other)))} />
                      <button type="button" className="link link--bad" onClick={() => setWork(work.filter((_, at) => at !== i))}>Remove</button>
                    </li>
                  ))}
                </ul>
              )}
              {work.length < MAX_WORK && <label className="btn btn--plain btn--small upload">Add pictures<input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={addWork} /></label>}
              <span className="field__hint">Up to {MAX_WORK}, each under 1 MB. You can add more later.</span>
            </div>
          </fieldset>
        )}

        {problem && <p className="note note--bad" role="alert">{problem}</p>}
        <div><button className="btn" disabled={busy}>{busy ? "Creating…" : "Create account"}</button></div>
      </form>
    </Page>
  );
};

export default Signup;
