import { useLocation, useParams } from "react-router-dom";
import { OrderActions } from "../components/OrderActions";
import { Chat, DesignFiles, OrderItems } from "../components/OrderParts";
import { Stitch } from "../components/Stitch";
import { Page, Result } from "../components/ui";
import { useGet, useRefresh, useUser } from "../hooks";
import { day, money, personName, time } from "../lib/format";
import { CLOSED, NEW, isCustom, itemName, milestoneText, statusText } from "../lib/orders";
import { HOME_OF, orderPath } from "../lib/roles";

const PAID = { pending: "Not paid yet", completed: "Paid (simulated)", failed: "Failed", refunded: "Refunded (simulated)" };
const METHODS = { card: "Card", upi: "UPI", netbanking: "Net banking", cod: "Cash on delivery", wallet: "Wallet" };
const ALL = { customer: "All my orders", designer: "All my orders", manager: "All orders", delivery: "All deliveries", admin: "All orders" };

const Contact = ({ person }) => <>{personName(person)}{person.contactNumber && <><br /><a href={`tel:${person.contactNumber}`}>{person.contactNumber}</a></>}</>;

const Facts = ({ order, role }) => {
  const { shippingAddress: to = {}, deliveryPartner: partner, estimatedDelivery: due, deliverySlot: slot, liveTracking: live } = order;
  const place = live?.isActive && live.currentLocation;
  return (
    <aside className="split__side stack stack--loose order__facts">
      <section>
        <h2>Order</h2>
        <dl className="facts">
          <dt>Number</dt><dd>{order.orderNumber}</dd>
          <dt>Placed</dt><dd>{day(order.createdAt)}</dd>
          {role !== "delivery" && <><dt>Total</dt><dd className="num strong">{money(order.totalAmount)}</dd></>}
          {order.designerFee > 0 && role !== "delivery" && <><dt>Design fee</dt><dd className="num">{money(order.designerFee)}, included</dd></>}
          <dt>Payment</dt><dd>{METHODS[order.paymentMethod]}: {PAID[order.paymentStatus]}{role === "delivery" && order.paymentMethod === "cod" && order.paymentStatus === "pending" && <strong><br />Collect {money(order.totalAmount)}</strong>}</dd>
        </dl>
      </section>
      <section>
        <h2>People</h2>
        <dl className="facts">
          {role !== "customer" && order.userId && <><dt>Customer</dt><dd><Contact person={order.userId} /></dd></>}
          {order.designerId && <><dt>Designer</dt><dd>{personName(order.designerId)}</dd></>}
          {order.managerId && role !== "customer" && <><dt>Manager</dt><dd>{personName(order.managerId)}</dd></>}
          {order.deliveryPersonId && <><dt>Courier</dt><dd><Contact person={order.deliveryPersonId} /></dd></>}
          {!order.designerId && !order.deliveryPersonId && role === "customer" && <><dt>With</dt><dd>our workroom</dd></>}
        </dl>
      </section>
      <section>
        <h2>Delivery</h2>
        <dl className="facts">
          <dt>To</dt>
          <dd>{to.name && <>{to.name}<br /></>}{to.street && <>{to.street}<br /></>}{[to.city, to.state].filter(Boolean).join(", ")} {to.zipCode}{to.phone && <><br /><a href={`tel:${to.phone}`}>{to.phone}</a></>}</dd>
          {slot?.date && <><dt>Agreed for</dt><dd>{day(slot.date)}, {slot.timeSlot}</dd></>}
          {due?.from && !CLOSED.includes(order.status) && <><dt>Expected</dt><dd>{day(due.from)} to {day(due.to)}</dd></>}
          {partner?.trackingNumber && <><dt>Tracking</dt><dd>{partner.partnerName}<br /><span className="small">{partner.trackingNumber}</span></dd></>}
          {place && <><dt>Last seen</dt><dd>{place.address || (Number.isFinite(place.lat) && <a href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=15/${place.lat}/${place.lng}`} target="_blank" rel="noreferrer">On the map</a>)}<br /><span className="small muted">{time(place.updatedAt)}</span></dd></>}
          {order.deliveredAt && <><dt>Delivered</dt><dd>{time(order.deliveredAt)}{order.proofOfDelivery?.receivedBy && <>, to {order.proofOfDelivery.receivedBy}</>}</dd></>}
        </dl>
      </section>
    </aside>
  );
};

const Stages = ({ order }) => {
  const request = useGet(`/api/order/${order._id}/milestones`);
  const { reload } = request;
  useRefresh(reload, 30);
  const list = request.data?.milestones || [];
  if (!list.length) return null;
  return (
    <section className="section">
      <h2 style={{ marginBottom: 16 }}>In the workroom</h2>
      <ul className="log">{list.map((stage) => <li key={stage._id}><span className="small muted">{time(stage.completedAt || stage.createdAt)}</span><div><strong>{milestoneText(stage.milestone)}</strong>{stage.notes && <p>{stage.notes}</p>}</div></li>)}</ul>
    </section>
  );
};

const plain = (text = "") => text.toLowerCase().replace(/[\s_]+/g, " ").trim();
const Timeline = ({ timeline }) => (
  <details className="order__log">
    <summary><h2>What has happened so far</h2></summary>
    <ul className="log">
      {[...timeline].reverse().map((entry, i) => (
        <li key={i}><span className="small muted">{time(entry.at)}</span><div>{entry.note && plain(entry.note) !== plain(entry.status) ? entry.note : statusText(entry.status)}{entry.location && <span className="muted">, {entry.location}</span>}</div></li>
      ))}
    </ul>
  </details>
);

/** One order, for everyone who works on it. What they can do depends on who they are and where the order is. */
const OrderPage = () => {
  const { id } = useParams();
  const { state } = useLocation();
  const { role } = useUser();
  const request = useGet(orderPath(role, id));
  useRefresh(request.reload, 30);
  const order = request.data?.order;
  const title = order ? `${itemName(order.items[0])}${order.items.length > 1 ? ` and ${order.items.length - 1} more` : ""}` : "Order";
  return (
    <Page title={title} back={[HOME_OF[role], ALL[role]]}>
      <Result request={request} what="This order" rows={7}>
        {() => (
          <>
            {state?.placed && NEW.concat("assigned_to_designer").includes(order.status) && <p className="note note--ok" style={{ marginBottom: 32 }}><strong>Thank you, your order is in.</strong> Its number is {order.orderNumber}. This page shows every step from here to your door.</p>}
            <div className="order__line"><Stitch order={order} /></div>
            <div className="split">
              <div>
                {/* A new status brings new forms, never half-filled old ones */}
                <OrderActions order={order} reload={request.reload} />
                <section className="section"><h2 style={{ marginBottom: 20 }}>{isCustom(order) ? "What is being made" : "What was ordered"}</h2><OrderItems order={order} /></section>
                {order.designFiles?.length > 0 && !["design_pending_customer_approval", "design_ready"].includes(order.status) && role !== "delivery" && <section className="section"><h2 style={{ marginBottom: 16 }}>Finished design</h2><DesignFiles files={order.designFiles} /></section>}
                {isCustom(order) && role !== "delivery" && <Stages key={order.progressPercentage} order={order} />}
                {order.chatEnabled && order.designerId && ["customer", "designer", "manager"].includes(role) && <Chat order={order} />}
                {order.timeline?.length > 0 && <Timeline timeline={order.timeline} />}
              </div>
              <Facts order={order} role={role} />
            </div>
          </>
        )}
      </Result>
    </Page>
  );
};

export default OrderPage;
