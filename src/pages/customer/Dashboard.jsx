import { useState } from "react";
import { useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import { Stitch } from "../../components/Stitch";
import { Empty, Page, Result, Tabs, Thumb } from "../../components/ui";
import { useGet, useUser } from "../../hooks";
import { day, money, personName } from "../../lib/format";
import { CLOSED, itemImage, itemName, statusText, statusTone } from "../../lib/orders";
import { startTour } from "../../store";

const VIEWS = [["open", "In progress"], ["closed", "Finished"]];

const Dashboard = () => {
  const user = useUser();
  const dispatch = useDispatch();
  const request = useGet("/customer/api/orders");
  const [view, setView] = useState("open");
  return (
    <Page title={`Hello, ${personName(user).split(" ")[0]}`} tab="My orders" actions={<Link className="btn" to="/customer/design-studio">Start a new design</Link>}>
      <Result request={request} what="Your orders" rows={6}>
        {({ orders }) => {
          if (!orders.length) return <Empty title="No orders yet" action={["/customer/design-studio", "Open the design studio"]}>Design a garment or buy one from <Link to="/shop">the shop</Link>. You can follow it here, stitch by stitch. New here? <button type="button" className="link" onClick={() => dispatch(startTour())}>Show me how it works</button></Empty>;
          const waiting = orders.filter((order) => order.status === "design_pending_customer_approval");
          const shown = orders.filter((order) => CLOSED.includes(order.status) === (view === "closed"));
          return (
            <>
              {waiting.length > 0 && (
                <div className="note note--warn" style={{ marginBottom: 32 }}>
                  {waiting.map((order) => <p key={order._id}><strong>A design is waiting for you.</strong> <Link to={`/customer/order/${order._id}`}>Check {itemName(order.items[0])}</Link> so it can be cut.</p>)}
                </div>
              )}
              <Tabs label="Orders" tabs={VIEWS.map(([key, text]) => [key, `${text} (${orders.filter((order) => CLOSED.includes(order.status) === (key === "closed")).length})`])} value={view} onChange={setView} />
              {!shown.length && <p className="muted">{view === "open" ? "Nothing in progress at the moment." : "Orders move here once they are delivered or cancelled."}</p>}
              <ul className="slips">
                {shown.map((order) => {
                  const [first] = order.items;
                  return (
                    <li key={order._id} className="slip">
                      <Thumb src={itemImage(first)} color={first.designId?.color} />
                      <div className="slip__what">
                        <h2><Link to={`/customer/order/${order._id}`}>{itemName(first)}{order.items.length > 1 && ` and ${order.items.length - 1} more`}</Link></h2>
                        <p className={`status status--${statusTone(order.status)}`}>{statusText(order.status)}</p>
                        <p className="muted small">{order.orderNumber}, {day(order.createdAt)}, <span className="num">{money(order.totalAmount)}</span></p>
                      </div>
                      <Stitch order={order} flat />
                    </li>
                  );
                })}
              </ul>
            </>
          );
        }}
      </Result>
    </Page>
  );
};

export default Dashboard;
