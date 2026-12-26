import { OrderBook } from "../../components/OrderTable";
import { Figures, Page, Result } from "../../components/ui";
import { useGet } from "../../hooks";
import { personName } from "../../lib/format";
import { MAKING, MOVING, NEW } from "../../lib/orders";

const Dashboard = () => {
  const request = useGet("/manager/api/orders");
  return (
    <Page title="Orders" lead="Everything you run, and new orders nobody has taken yet.">
      <Result request={request} what="The orders" rows={7}>
        {({ orders }) => {
          const among = (statuses) => orders.filter((order) => statuses.includes(order.status)).length;
          return (
            <>
              <Figures items={[["New", among(NEW)], ["Designs to check", among(["design_ready"])], ["Being made", among(MAKING)], ["Waiting for a courier", among(["production_completed"])], ["On the way", among(MOVING)]]} />
              <OrderBook orders={orders} caption="Orders" columns={[["Designer", (order) => personName(order.designerId) || <span className="muted">None</span>]]} />
            </>
          );
        }}
      </Result>
    </Page>
  );
};

export default Dashboard;
