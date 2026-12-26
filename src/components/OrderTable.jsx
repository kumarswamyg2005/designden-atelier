import { useState } from "react";
import { Link } from "react-router-dom";
import { useUser } from "../hooks";
import { day, money, personName } from "../lib/format";
import { CLOSED, TURN, itemImage, itemName } from "../lib/orders";
import { orderPath } from "../lib/roles";
import { Progress } from "./Stitch";
import { Empty, Field, Table, Tabs, Thumb } from "./ui";

const Piece = ({ order, role }) => {
  const [first] = order.items;
  return (
    <div className="piece-cell">
      <Thumb small src={itemImage(first)} color={first.designId?.color} />
      <div><Link className="strong" to={orderPath(role, order._id)}>{itemName(first)}{order.items.length > 1 && ` and ${order.items.length - 1} more`}</Link><div className="muted small">{order.orderNumber}</div></div>
    </div>
  );
};

export const OrderTable = ({ orders, caption, columns = [] }) => {
  const { role } = useUser();
  return (
    <Table
      caption={caption} rows={orders}
      columns={[
        ["Order", (order) => <Piece order={order} role={role} />],
        ["Customer", (order) => personName(order.userId)],
        ["Placed", (order) => <span className="nowrap">{day(order.createdAt)}</span>],
        ["Progress", (order) => <Progress order={order} />],
        ...columns,
        ...(role === "delivery" ? [] : [["Total", (order) => <span className="num">{money(order.totalAmount)}</span>, "r"]]),
      ]}
    />
  );
};

const words = (order) => `${order.orderNumber} ${personName(order.userId)} ${order.items.map(itemName).join(" ")}`.toLowerCase();

/** A role's orders: those waiting for them first, then the rest. */
export const OrderBook = ({ orders, caption, columns, turn = "Your turn" }) => {
  const { role } = useUser();
  const groups = {
    turn: orders.filter((order) => TURN[role].includes(order.status)),
    others: orders.filter((order) => !TURN[role].includes(order.status) && !CLOSED.includes(order.status)),
    closed: orders.filter((order) => CLOSED.includes(order.status)),
  };
  const [view, setView] = useState("turn");
  const [search, setSearch] = useState("");
  const shown = groups[view].filter((order) => words(order).includes(search.trim().toLowerCase()));
  const tabs = [["turn", turn], ["others", "With others"], ["closed", "Finished"]].filter(([key]) => key !== "others" || role !== "delivery");
  return (
    <>
      <div className="book__top">
        <Tabs label="Orders" value={view} onChange={setView} tabs={tabs.map(([key, text]) => [key, `${text} (${groups[key].length})`])} />
        <Field label="Find an order" type="search" placeholder="Number, name or piece" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      {shown.length ? <OrderTable orders={shown} caption={caption} columns={columns} />
        : <Empty title={search ? "No order matches that" : { turn: "Nothing is waiting for you", others: "Nothing is with anyone else", closed: "Nothing finished yet" }[view]}>{!search && view === "turn" && "New work appears here, and in your notifications."}</Empty>}
    </>
  );
};
