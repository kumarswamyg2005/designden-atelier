import { useState } from "react";
import { useDispatch } from "react-redux";
import { AddressForm } from "../components/AddressForm";
import { Confirm, Field, Page, Result } from "../components/ui";
import { useAction, useForm, useGet, useUser } from "../hooks";
import { personName } from "../lib/format";
import { phone, required } from "../lib/rules";
import { http } from "../services/api";
import { updateUser } from "../store";

const TwoStep = () => {
  const dispatch = useDispatch();
  const { twoFactorEnabled } = useUser();
  const [sentTo, setSentTo] = useState("");
  const [run, busy] = useAction();
  const turn = (on) => { setSentTo(""); dispatch(updateUser({ twoFactorEnabled: on })); };
  const start = () => run(async () => setSentTo((await http.post("/api/auth/2fa/setup")).email));
  const verify = useForm({ token: (value) => (/^\d{6}$/.test(value.trim()) ? "" : "Enter the 6 digits from the email") }, ({ token }) =>
    run(async () => { await http.post("/api/auth/2fa/verify", { token: token.trim() }); turn(true); }, "Login codes are on"));
  const stop = useForm({ password: required("your password") }, ({ password }) =>
    run(async () => { await http.post("/api/auth/2fa/disable", { password }); turn(false); }, "Login codes are off"));

  return (
    <section className="sheet stack">
      <h2>Login codes</h2>
      <p>With this on, logging in takes your password and a 6-digit code we email you. Someone who learns your password still cannot get in.</p>
      <p><span className={`status status--${twoFactorEnabled ? "ok" : "idle"}`}>{twoFactorEnabled ? "On" : "Off"}</span></p>
      {twoFactorEnabled ? (
        <form className="form" onSubmit={stop.submit} noValidate>
          <Field label="Your password" name="password" type="password" autoComplete="current-password" error={stop.errors.password} />
          <div><button className="btn btn--danger" disabled={busy}>Turn login codes off</button></div>
        </form>
      ) : sentTo ? (
        <form className="form" onSubmit={verify.submit} noValidate>
          <Field label={`Code sent to ${sentTo}`} name="token" inputMode="numeric" autoComplete="one-time-code" maxLength={6} error={verify.errors.token} autoFocus />
          <div className="row"><button className="btn" disabled={busy}>Turn login codes on</button><button type="button" className="link" disabled={busy} onClick={start}>Send a new code</button></div>
        </form>
      ) : <div><button type="button" className="btn" disabled={busy} onClick={start}>{busy ? "Sending…" : "Turn login codes on"}</button></div>}
    </section>
  );
};

const Addresses = () => {
  const request = useGet("/api/customer/addresses");
  const [open, setOpen] = useState(null); // an address, or {} for a new one
  const [removing, setRemoving] = useState(null);
  const [run, busy] = useAction();
  const save = (address) => run(async () => {
    if (open._id) await http.put(`/api/customer/addresses/${open._id}`, address);
    else await http.post("/api/customer/addresses", address);
    await request.reload();
    setOpen(null);
  }, "Address saved");
  const remove = () => run(async () => {
    await http.delete(`/api/customer/addresses/${removing._id}`);
    await request.reload();
    setRemoving(null);
  }, "Address deleted");
  return (
    <section className="sheet stack">
      <div className="row row--between"><h2>Delivery addresses</h2><button type="button" className="btn btn--plain btn--small" onClick={() => setOpen({})}>Add an address</button></div>
      <Result request={request} what="Your addresses" rows={3}>
        {({ addresses }) => (addresses.length ? (
          <ul>
            {addresses.map((address) => (
              <li className="line" key={address._id} style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
                <div>{address.street}<br />{address.city}, {address.state} {address.pincode}{address.isDefault && <div className="small muted">Used first at checkout</div>}</div>
                <div className="row"><button type="button" className="link" onClick={() => setOpen(address)}>Edit</button><button type="button" className="link link--bad" onClick={() => setRemoving(address)}>Delete</button></div>
              </li>
            ))}
          </ul>
        ) : <p className="muted">None saved. The address you use at checkout can be saved there too.</p>)}
      </Result>
      {open && <AddressForm address={open} busy={busy} onSave={save} onClose={() => setOpen(null)} />}
      {removing && <Confirm title="Delete this address?" action="Delete address" danger busy={busy} onConfirm={remove} onClose={() => setRemoving(null)}><p>{removing.street}, {removing.city}. Orders already on their way are not affected.</p></Confirm>}
    </section>
  );
};

const Contact = () => {
  const user = useUser();
  const dispatch = useDispatch();
  const [run, busy] = useAction();
  const { errors, submit } = useForm({ contactNumber: phone }, ({ contactNumber }) =>
    run(async () => dispatch(updateUser({ contactNumber: (await http.put("/api/customer/profile", { contactNumber: contactNumber.trim() })).user.contactNumber })), "Number saved"));
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Field label="Mobile number" name="contactNumber" type="tel" defaultValue={user.contactNumber} autoComplete="tel-national" error={errors.contactNumber} hint="The courier calls this number" />
      <div><button className="btn btn--plain" disabled={busy}>Save number</button></div>
    </form>
  );
};

const Account = () => {
  const user = useUser();
  const isCustomer = user.role === "customer";
  return (
    <Page title="Account and security">
      <div className="account">
        <section className="sheet stack">
          <h2>Your details</h2>
          <dl className="facts">
            <dt>Name</dt><dd>{personName(user)}</dd><dt>Username</dt><dd>{user.username}</dd><dt>Email</dt><dd>{user.email}</dd>
            {!isCustomer && user.contactNumber && <><dt>Mobile</dt><dd>{user.contactNumber}</dd></>}
          </dl>
          {isCustomer && <Contact />}
        </section>
        <TwoStep />
        {isCustomer && <Addresses />}
      </div>
    </Page>
  );
};

export default Account;
