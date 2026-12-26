import { useState } from "react";
import { useAction, useForm, useGet } from "../hooks";
import { day, money, personName } from "../lib/format";
import { PAYOUT, PAY_BY, PAY_FIELDS } from "../lib/payouts";
import { http } from "../services/api";
import { Field, Modal, Result, Table } from "./ui";

/** Money designers have asked for. Approve, then mark as sent; or turn down with a reason. */
export const Payouts = ({ base, onChange }) => {
  const request = useGet(`${base}/payout/requests`);
  const [refusing, setRefusing] = useState(null);
  const [run, busy] = useAction();
  const answer = (row, action, done, adminNotes) => run(async () => {
    await http.put(`${base}/payout/${row._id}/process`, { action, adminNotes });
    setRefusing(null);
    await Promise.all([request.reload(), onChange?.()]);
  }, done);
  const { errors, submit } = useForm({ notes: (value) => (value.trim() ? "" : "Tell the designer why") }, ({ notes }) => answer(refusing, "reject", "Payout turned down", notes.trim()));
  return (
    <section className="section">
      <h2 style={{ marginBottom: 20 }}>Payouts</h2>
      <Result request={request} what="The payouts" rows={3}>
        {({ requests }) => (requests.length ? (
          <Table caption="Payout requests" rows={requests} columns={[
            ["Designer", (row) => personName(row.designerId) || "Deleted account"],
            ["Requested", (row) => <span className="nowrap">{day(row.createdAt)}</span>],
            ["Pay by", (row) => <>{PAY_BY[row.paymentMethod]}<div className="small muted">{PAY_FIELDS[row.paymentMethod]?.map(([name]) => row.paymentDetails?.[name]).filter(Boolean).join(", ")}</div></>],
            ["State", (row) => { const [text, tone] = PAYOUT[row.status]; return <><span className={`status status--${tone}`}>{text}</span>{row.adminNotes && <div className="small muted">{row.adminNotes}</div>}</>; }],
            ["Amount", (row) => <span className="num strong">{money(row.amount)}</span>, "r"],
            ["", (row) => (
              <div className="row">
                {row.status === "pending" && <button type="button" className="link" disabled={busy} onClick={() => answer(row, "approve", "Payout approved")}>Approve</button>}
                {["approved", "processing"].includes(row.status) && <button type="button" className="link" disabled={busy} onClick={() => answer(row, "complete", "Marked as paid")}>Mark as paid</button>}
                {["pending", "approved"].includes(row.status) && <button type="button" className="link link--bad" disabled={busy} onClick={() => setRefusing(row)}>Turn down</button>}
              </div>
            ), "r"],
          ]} />
        ) : <p className="muted">No designer has asked for a payout yet.</p>)}
      </Result>
      {refusing && (
        <Modal title="Turn this payout down?" onClose={() => setRefusing(null)}>
          <form className="form" onSubmit={submit} noValidate>
            <p>{money(refusing.amount)} goes back to {personName(refusing.designerId)}’s available balance.</p>
            <Field as="textarea" label="Reason" name="notes" maxLength={500} error={errors.notes} hint="The designer sees this" />
            <div className="modal__foot"><button type="button" className="btn btn--plain" onClick={() => setRefusing(null)}>Go back</button><button className="btn btn--danger" disabled={busy}>Turn down</button></div>
          </form>
        </Modal>
      )}
    </section>
  );
};
