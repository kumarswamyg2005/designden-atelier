import { useState } from "react";
import { OrderTable } from "../../components/OrderTable";
import { Empty, Field, Page, Result } from "../../components/ui";
import { useGet } from "../../hooks";
import { count, personName } from "../../lib/format";
import { CLOSED, STATUSES, isCustom, statusText } from "../../lib/orders";

const Orders = () => {
  const request = useGet("/admin/api/orders");
  const [filter, setFilter] = useState({ search: "", status: "", kind: "" });
  const set = (name) => (event) => setFilter({ ...filter, [name]: event.target.value });
  const fits = (order) =>
    `${order.orderNumber} ${personName(order.userId)} ${order.userId?.email}`.toLowerCase().includes(filter.search.trim().toLowerCase()) &&
    (!filter.status || (filter.status === "open" ? !CLOSED.includes(order.status) : order.status === filter.status)) &&
    (!filter.kind || isCustom(order) === (filter.kind === "custom"));
  return (
    <Page title="Orders">
      <Result request={request} what="The orders" rows={7}>
        {({ orders }) => {
          const shown = orders.filter(fits);
          return (
            <>
              <div className="filters filters--three">
                <Field label="Find an order" type="search" placeholder="Number, name or email" value={filter.search} onChange={set("search")} className="filters__search" />
                <Field label="Status" value={filter.status} onChange={set("status")} options={[["", "Any status"], ["open", "Everything in progress"], ...STATUSES.map((status) => [status, statusText(status)])]} />
                <Field label="Kind" value={filter.kind} onChange={set("kind")} options={[["", "Any kind"], ["custom", "Made to order"], ["shop", "Ready-made"]]} />
              </div>
              <p className="small muted" role="status" style={{ marginBottom: 20 }}>{count(shown.length, "order")}</p>
              {shown.length ? <OrderTable orders={shown} caption="Orders" columns={[["Kind", (order) => (isCustom(order) ? "Made to order" : "Ready-made")]]} /> : <Empty title={orders.length ? "No order matches that" : "No orders yet"} />}
            </>
          );
        }}
      </Result>
    </Page>
  );
};

export default Orders;
