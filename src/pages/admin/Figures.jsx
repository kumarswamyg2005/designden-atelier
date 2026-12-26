import { Empty, Figures as Ledger, Page, Result } from "../../components/ui";
import { useGet } from "../../hooks";
import { count, money } from "../../lib/format";
import { statusText } from "../../lib/orders";

const MONTHS = 6;
const PAYMENTS = { card: "Card", upi: "UPI", netbanking: "Net banking", wallet: "Wallet", cod: "Cash on delivery" };

/** Amounts per group, biggest first. */
const tally = (orders, groupOf, valueOf = () => 1) => {
  const totals = {};
  for (const order of orders) totals[groupOf(order)] = (totals[groupOf(order)] || 0) + valueOf(order);
  return Object.entries(totals).sort(([, a], [, b]) => b - a);
};

/** Labelled bars in a real table, so the figures can be read as well as seen. */
const Bars = ({ caption, heading, rows, show = (value) => value }) => {
  const most = Math.max(...rows.map(([, value]) => value), 1);
  return (
    <table className="bars">
      <caption>{caption}</caption>
      <thead className="sr"><tr><th scope="col">{heading}</th><th scope="col">Amount</th></tr></thead>
      <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td><i style={{ width: `${(value / most) * 100}%` }} /><span className="num">{show(value)}</span></td></tr>)}</tbody>
    </table>
  );
};

const Figures = () => {
  const request = useGet("/admin/api/orders");
  return (
    <Page title="Figures" lead="Worked out from all orders. Cancelled and returned ones are left out of the money.">
      <Result request={request} what="The figures" rows={7}>
        {({ orders }) => {
          if (!orders.length) return <Empty title="No orders to count yet" />;
          const kept = orders.filter((order) => !["cancelled", "returned"].includes(order.status));
          const total = kept.reduce((sum, order) => sum + order.totalAmount, 0);
          const now = new Date();
          const months = Array.from({ length: MONTHS }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1 - i), 1)).map((from) => {
            const to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
            return [from.toLocaleString("en-IN", { month: "long", year: "numeric" }), kept.filter(({ createdAt }) => new Date(createdAt) >= from && new Date(createdAt) < to).reduce((sum, order) => sum + order.totalAmount, 0)];
          });
          return (
            <>
              <Ledger items={[["Ordered in all", money(total)], ["Orders", kept.length], ["Average order", money(Math.round(total / (kept.length || 1)))], ["Cancelled", orders.filter((order) => order.status === "cancelled").length], ["Still to be paid", money(kept.filter((order) => order.paymentStatus === "pending").reduce((sum, order) => sum + order.totalAmount, 0))]]} />
              <div className="charts">
                <Bars caption="Value of orders placed, by month" heading="Month" rows={months} show={money} />
                <Bars caption="Where orders are now" heading="Status" rows={tally(orders, (order) => statusText(order.status))} show={(n) => count(n, "order")} />
                <Bars caption="How customers pay" heading="Payment" rows={tally(kept, (order) => PAYMENTS[order.paymentMethod])} show={(n) => count(n, "order")} />
                <Bars caption="Made to order and ready-made" heading="Kind" rows={tally(kept, (order) => (order.orderType === "custom" ? "Made to order" : "Ready-made"), (order) => order.totalAmount)} show={money} />
              </div>
            </>
          );
        }}
      </Result>
    </Page>
  );
};

export default Figures;
