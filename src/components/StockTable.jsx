import { useState } from "react";
import { Link } from "react-router-dom";
import { money } from "../lib/format";
import { Empty, Field, Table, Tabs, Thumb } from "./ui";

const LOW = 10;
const stateOf = ({ inStock, stockQuantity = 0 }) => (stockQuantity <= 0 ? ["Sold out", "bad"] : !inStock ? ["Not on sale", "idle"] : stockQuantity <= LOW ? ["Running low", "warn"] : ["In stock", "ok"]);

const Count = ({ product, onSave, busy }) => (
  <form className="stock" onSubmit={(event) => { event.preventDefault(); onSave(product, Number(new FormData(event.currentTarget).get("stock"))); }}>
    <input key={product.stockQuantity} className="input" type="number" name="stock" min="0" step="1" required defaultValue={product.stockQuantity || 0} aria-label={`${product.name} in stock`} />
    <button className="btn btn--plain btn--small" disabled={busy}>Save</button>
  </form>
);

/** Products with their stock. `columns` adds what only one role may do. */
export const StockTable = ({ products, busy, onSave, columns = [] }) => {
  const [view, setView] = useState("all");
  const [search, setSearch] = useState("");
  const groups = { all: products, low: products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= LOW), out: products.filter((p) => !(p.stockQuantity > 0)) };
  const shown = groups[view].filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <>
      <div className="book__top">
        <Tabs label="Stock" value={view} onChange={setView} tabs={[["all", "Everything"], ["low", "Running low"], ["out", "Sold out"]].map(([key, text]) => [key, `${text} (${groups[key].length})`])} />
        <Field label="Find a product" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      {shown.length ? (
        <Table caption="Products and stock" rows={shown} columns={[
          ["Product", (product) => <div className="piece-cell"><Thumb small src={product.images?.[0]} /><div><Link className="strong" to={`/shop/product/${product._id}`}>{product.name}</Link><div className="muted small">{product.category}</div></div></div>],
          ["Price", (product) => <span className="num">{money(product.price)}</span>],
          ["State", (product) => { const [text, tone] = stateOf(product); return <span className={`status status--${tone}`}>{text}</span>; }],
          ["Pieces", (product) => <Count product={product} busy={busy} onSave={onSave} />],
          ...columns,
        ]} />
      ) : <Empty title={search ? "No product matches that" : "Nothing here, which is good"} />}
    </>
  );
};
