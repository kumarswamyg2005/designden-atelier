import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useLocation } from "react-router-dom";
import craft from "../assets/images/atelier-craft.jpeg";
import { Field } from "../components/ui";
import { useAction, useForm } from "../hooks";
import { errorText } from "../lib/format";
import { HOME_OF } from "../lib/roles";
import { required } from "../lib/rules";
import { http } from "../services/api";
import { setUser } from "../store";

/** Password first, then a code when the account asks for one. */
const Login = () => {
  const dispatch = useDispatch();
  const { state } = useLocation();
  const { user } = useSelector((store) => store.session);
  const [account, setAccount] = useState(null); // email and password, while we wait for the code
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [run, resending] = useAction();

  const logIn = async (details) => {
    setBusy(true);
    setProblem("");
    try {
      const answer = await http.post("/api/auth/login", details);
      if (answer.requires2FA) setAccount(details);
      else dispatch(setUser(answer.user));
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  const first = useForm({ email: required("your email or username"), password: required("your password") }, ({ email, password }) => logIn({ email: email.trim(), password }));
  const second = useForm({ code: (value) => (/^\d{6}$/.test(value.trim()) ? "" : "Enter the 6 digits from the email") }, ({ code }) => logIn({ ...account, twoFactorCode: code.trim() }));

  // Back to where they were stopped, if that page is for them; the page itself checks the role
  if (user) return <Navigate to={state?.from || HOME_OF[user.role]} replace />;
  return (
    <div className="door">
      <title>Log in | DesignDen</title>
      <div className="door__form">
        {account ? (
          <form className="form" onSubmit={second.submit} noValidate>
            <div className="stack stack--tight"><h1>Enter your code</h1><p className="muted">We sent 6 digits to the email address of this account. They work for 5 minutes.</p></div>
            {problem && <p className="note note--bad" role="alert">{problem}</p>}
            <Field label="Code from the email" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} error={second.errors.code} autoFocus />
            <button className="btn btn--wide" disabled={busy}>{busy ? "Checking…" : "Log in"}</button>
            <div className="row row--between">
              <button type="button" className="link" disabled={resending} onClick={() => run(() => http.post("/api/auth/login", account), "A new code is on its way")}>Send a new code</button>
              <button type="button" className="link" onClick={() => { setAccount(null); setProblem(""); }}>Use another account</button>
            </div>
          </form>
        ) : (
          <form className="form" onSubmit={first.submit} noValidate>
            <div className="stack stack--tight"><h1>Log in</h1>{state?.from && <p className="muted">You will go straight back to where you were.</p>}</div>
            {problem && <p className="note note--bad" role="alert">{problem}</p>}
            <Field label="Email or username" name="email" autoComplete="username" autoCapitalize="none" error={first.errors.email} />
            <Field label="Password" name="password" type="password" autoComplete="current-password" error={first.errors.password} />
            <button className="btn btn--wide" disabled={busy}>{busy ? "Checking…" : "Log in"}</button>
            <p>New here? <Link to="/signup" state={state}>Create an account</Link></p>
          </form>
        )}
      </div>
      <img className="door__photo" src={craft} alt="" />
    </div>
  );
};

export default Login;
