import { useState } from "react";
import { Link } from "react-router-dom";
import { Empty, Field, Figures, Modal, Page, Result, Table } from "../../components/ui";
import { useAction, useForm, useGet } from "../../hooks";
import { day, money } from "../../lib/format";
import { EARNING, PAYOUT, PAY_BY, PAY_FIELDS } from "../../lib/payouts";
import { http } from "../../services/api";

const Tag = ({ of: [text, tone] }) => <span className={`status status--${tone}`}>{text}</span>;

const PayoutForm = ({ available, minimum, onClose, onSent }) => {
  const [method, setMethod] = useState("bank_transfer");
  const [run, busy] = useAction();
  const fields = PAY_FIELDS[method];
  const { errors, submit } = useForm(
    { amount: (value) => (Number(value) >= minimum && Number(value) <= available ? "" : `Enter from ${money(minimum)} to ${money(available)}`), ...Object.fromEntries(fields.map(([name, , rule]) => [name, rule])) },
    (values) => run(async () => {
      await http.post("/api/designer/payout/request", { amount: Number(values.amount), paymentMethod: method, paymentDetails: Object.fromEntries(fields.map(([name]) => [name, values[name].trim()])) });
      await onSent();
      onClose();
    }, "Payout requested"),
  );
  return (
    <Modal title="Request a payout" onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <Field label="Amount, in rupees" name="amount" type="number" step="0.01" defaultValue={available} error={errors.amount} hint={`${money(available)} is available`} />
        <Field label="Pay me by" options={Object.entries(PAY_BY)} value={method} onChange={(event) => setMethod(event.target.value)} />
        {fields.map(([name, label]) => <Field key={name} label={label} name={name} autoComplete="off" error={errors[name]} />)}
        <div className="modal__foot"><button type="button" className="btn btn--plain" onClick={onClose}>Go back</button><button className="btn" disabled={busy}>Request payout</button></div>
      </form>
    </Modal>
  );
};

const Earnings = () => {
  const earnings = useGet("/api/designer/earnings");
  const requests = useGet("/api/designer/payout/requests");
  const rules = useGet("/api/platform/commission-info");
  const [asking, setAsking] = useState(false);
  const { minimumPayout = 500, payoutHoldDays = 7 } = rules.data?.commission || {};
  const available = earnings.data?.summary.availableBalance || 0;
  return (
    <Page
      title="Earnings" lead={`You keep your whole design fee. It is yours to withdraw ${payoutHoldDays} days after delivery.`}
      actions={earnings.data && <button type="button" className="btn" disabled={available < minimumPayout} onClick={() => setAsking(true)}>Request a payout</button>}
    >
      <Result request={earnings} what="Your earnings">
        {({ earnings: list, summary }) => (
          <>
            <Figures items={[["Available now", money(summary.availableBalance)], ["On hold", money(summary.pending)], ["In a payout", money(summary.processing)], ["Paid so far", money(summary.paid)]]} />
            {available < minimumPayout && <p className="muted" style={{ marginBottom: 32 }}>You can request a payout once {money(minimumPayout)} is available.</p>}
            <h2 style={{ marginBottom: 20 }}>By order</h2>
            {list.length ? (
              <Table caption="Earnings by order" rows={list} columns={[
                ["Order", (row) => (row.orderId ? <Link to={`/designer/order/${row.orderId._id}`}>{row.orderId.orderNumber}</Link> : "Deleted order")],
                ["Delivered", (row) => day(row.createdAt)],
                ["State", (row) => <><Tag of={EARNING[row.status]} />{row.status === "pending" && <div className="small muted">until {day(row.availableDate)}</div>}</>],
                ["Your fee", (row) => <span className="num strong">{money(row.designerEarning)}</span>, "r"],
              ]} />
            ) : <Empty title="Nothing earned yet">Your fee is added here when an order you designed is delivered.</Empty>}
          </>
        )}
      </Result>
      <section className="section">
        <h2 style={{ marginBottom: 20 }}>Payouts</h2>
        <Result request={requests} what="Your payouts" rows={2}>
          {({ requests: list }) => (list.length ? (
            <Table caption="Payout requests" rows={list} columns={[
              ["Requested", (row) => day(row.createdAt)], ["By", (row) => PAY_BY[row.paymentMethod]],
              ["State", (row) => <><Tag of={PAYOUT[row.status]} />{row.adminNotes && <div className="small muted">{row.adminNotes}</div>}</>],
              ["Amount", (row) => <span className="num strong">{money(row.amount)}</span>, "r"],
            ]} />
          ) : <p className="muted">None yet.</p>)}
        </Result>
      </section>
      {asking && <PayoutForm available={available} minimum={minimumPayout} onClose={() => setAsking(false)} onSent={() => Promise.all([earnings.reload(), requests.reload()])} />}
    </Page>
  );
};

export default Earnings;
