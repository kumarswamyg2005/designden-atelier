import { OrderBook } from "../../components/OrderTable";
import { Figures, Page, Result } from "../../components/ui";
import { useGet } from "../../hooks";
import { money } from "../../lib/format";

const Dashboard = () => {
  const request = useGet("/delivery/api/orders");
  return (
    <Page title="Deliveries" lead="Open one to pick it up, set off, or hand it over.">
      <Result request={request} what="Your deliveries" rows={6}>
        {({ orders }) => {
          const among = (...statuses) => orders.filter((order) => statuses.includes(order.status)).length;
          return (
            <>
              <Figures items={[["To pick up", among("ready_for_pickup")], ["With you", among("picked_up", "in_transit")], ["At the door today", among("out_for_delivery")], ["Delivered", among("delivered")]]} />
              <OrderBook
                orders={orders} caption="Your deliveries" turn="To do"
                columns={[
                  ["Goes to", ({ shippingAddress: to = {} }) => <>{to.street}<div className="muted small">{to.city} {to.zipCode}</div></>],
                  ["To collect", (order) => (order.paymentMethod === "cod" && order.paymentStatus === "pending" ? <strong className="num">{money(order.totalAmount)}</strong> : <span className="muted">Nothing</span>), "r"],
                ]}
              />
            </>
          );
        }}
      </Result>
    </Page>
  );
};

export default Dashboard;
