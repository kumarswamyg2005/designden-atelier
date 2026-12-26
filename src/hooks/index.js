import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { http } from "../services/api";
import { setUser, showToast } from "../store";
import { errorText } from "../lib/format";

export const useUser = () => useSelector((state) => state.session.user);

export function useToast() {
  const dispatch = useDispatch();
  return useCallback((text, tone) => dispatch(showToast(text, tone)), [dispatch]);
}

export function useLogout() {
  const dispatch = useDispatch();
  const toast = useToast();
  return async () => {
    try {
      await http.post("/api/auth/logout");
      dispatch(setUser(null));
    } catch (error) {
      toast(`You are still logged in. ${errorText(error)}`, "error");
    }
  };
}

/** Load a URL. `reload` fetches it again and keeps the old data on screen meanwhile. Pass null to wait. */
export function useGet(url) {
  const [state, setState] = useState({});
  const wanted = useRef(url);
  const load = useCallback(
    () => http.get(url).then((data) => ({ url, data }), (error) => ({ url, error })).then((next) => {
      // A refresh that fails keeps what is on the page, with anything being typed there
      if (wanted.current === url) setState((now) => (next.error && now.url === url && now.data ? { ...now, error: next.error } : next));
    }),
    [url],
  );
  useEffect(() => {
    wanted.current = url;
    if (url) load();
    return () => { wanted.current = undefined; };
  }, [url, load]);
  const { data, error } = state.url === url ? state : {};
  return { data, error, loading: !data && !error, reload: load };
}

/** Run something that can fail: tracks when it is busy and reports the outcome in a toast. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const run = async (work, done) => {
    setBusy(true);
    try {
      const result = await work();
      if (done) toast(done);
      return result ?? true;
    } catch (error) {
      toast(errorText(error), "error");
      return null;
    } finally {
      setBusy(false);
    }
  };
  return [run, busy];
}

/**
 * Form checks. `rules` maps a field name to (value, allValues) => message or nothing.
 * Shows each message at its field and moves focus to the first one.
 */
export function useForm(rules, onSubmit) {
  const [errors, setErrors] = useState({});
  const submit = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const found = {};
    for (const [name, rule] of Object.entries(rules)) {
      if (!(name in values) && !form.elements[name]) continue;
      const message = rule(values[name] ?? "", values);
      if (message) found[name] = message;
    }
    setErrors(found);
    const [first] = Object.keys(found);
    if (!first) return onSubmit(values, form);
    const element = form.elements[first];
    (element?.focus ? element : element?.[0])?.focus();
  };
  return { errors, submit };
}

/** Call `work` again every so often while the page is being looked at. */
export function useRefresh(work, seconds) {
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && work(), seconds * 1000);
    return () => clearInterval(timer);
  }, [work, seconds]);
}
