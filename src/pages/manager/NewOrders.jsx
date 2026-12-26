import { Link } from "react-router-dom";
import { OrderTable } from "../../components/OrderTable";
import { Empty, Page, Result } from "../../components/ui";
import { useGet } from "../../hooks";
import { isCustom } from "../../lib/orders";

const NewOrders = () => {
  const request = useGet("/manager/pending");
  return (
    <Page title="New orders" lead="Custom pieces need a designer. Ready-made pieces only need a courier.">
      <Result request={request} what="The new orders">
        {({ orders }) => (orders.length
          ? <OrderTable orders={orders} caption="New orders" columns={[["Needs", (order) => <Link to={`/manager/order/${order._id}`}>{isCustom(order) ? "Choose a designer" : "Choose a courier"}</Link>]]} />
          : <Empty title="Every order has been handed on" action={["/manager/dashboard", "See all orders"]}>New ones appear here as soon as a customer checks out.</Empty>)}
      </Result>
    </Page>
  );
};

export default NewOrders;
