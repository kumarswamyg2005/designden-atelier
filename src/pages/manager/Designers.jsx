import { useState } from "react";
import { DesignerDetails } from "../../components/DesignerDetails";
import { Payouts } from "../../components/Payouts";
import { Empty, Field, Modal, Page, Result, Stars, Table } from "../../components/ui";
import { useAction, useForm, useGet } from "../../hooks";
import { money, personName } from "../../lib/format";
import { PAY_BY } from "../../lib/payouts";
import { http } from "../../services/api";

const PayNow = ({ person, onClose, onPaid }) => {
  const [run, busy] = useAction();
  const { available } = person.earnings;
  const { errors, submit } = useForm({ amount: (value) => (Number(value) >= 1 && Number(value) <= available ? "" : `Enter from ₹1 to ${money(available)}`) }, ({ amount, paymentMethod, notes }) =>
    run(async () => { await http.post("/manager/api/payout/create", { designerId: person._id, amount: Number(amount), paymentMethod, notes: notes.trim() || undefined }); await onPaid(); onClose(); }, `${money(amount)} recorded as paid`));
  return (
    <Modal title={`Pay ${personName(person)}`} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <p className="note">This records a payment you have already made. DesignDen does not move money.</p>
        <Field label="Amount, in rupees" name="amount" type="number" step="0.01" defaultValue={available} error={errors.amount} hint={`${money(available)} is available`} />
        <Field label="Paid by" name="paymentMethod" options={Object.entries(PAY_BY)} />
        <Field label="Note" name="notes" maxLength={300} hint="Optional" />
        <div className="modal__foot"><button type="button" className="btn btn--plain" onClick={onClose}>Go back</button><button className="btn" disabled={busy}>Record payment</button></div>
      </form>
    </Modal>
  );
};

const Designers = () => {
  const request = useGet("/manager/api/designers");
  const [open, setOpen] = useState(null);
  const [paying, setPaying] = useState(null);
  return (
    <Page title="Designers" lead="Who is free, what they have earned, and what they are owed.">
      <Result request={request} what="The designers" rows={6}>
        {({ designers }) => (designers.length ? (
          <Table caption="Designers" rows={designers} columns={[
            ["Designer", (person) => <><button type="button" className="link strong" onClick={() => setOpen(person)}>{personName(person)}</button><div className="muted small">{person.designerProfile?.specializations?.slice(0, 3).join(", ")}</div></>],
            ["Now", (person) => <span className={`status status--${!person.approved ? "idle" : person.isAvailable ? "ok" : "warn"}`}>{!person.approved ? "Not approved yet" : person.isAvailable ? "Taking orders" : "Not taking orders"}</span>],
            ["Rating", (person) => <Stars value={person.rating} />],
            ["Orders", (person) => <span className="num">{person.orderCount}</span>, "r"],
            ["Earned", (person) => <span className="num">{money(person.earnings.total)}</span>, "r"],
            ["Available", (person) => <span className="num strong">{money(person.earnings.available)}</span>, "r"],
            ["", (person) => person.earnings.available >= 1 && <button type="button" className="link" onClick={() => setPaying(person)}>Pay</button>, "r"],
          ]} />
        ) : <Empty title="No designers yet">They appear here once they sign up.</Empty>)}
      </Result>
      {/* A payment changes what is owed, so the list of requests is read again too */}
      <Payouts key={request.data?.designers.reduce((sum, person) => sum + person.earnings.paid, 0)} base="/manager/api" onChange={request.reload} />
      {open && <DesignerDetails designer={open} url={`/manager/api/designers/${open._id}`} onClose={() => setOpen(null)} />}
      {paying && <PayNow person={paying} onClose={() => setPaying(null)} onPaid={request.reload} />}
    </Page>
  );
};

export default Designers;
