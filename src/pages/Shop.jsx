import { useSearchParams } from "react-router-dom";
import { ProductCard } from "../components/ProductCard";
import { Empty, Field, Page, Result, Tabs } from "../components/ui";
import { useGet } from "../hooks";
import { count } from "../lib/format";
import { SIZES } from "../lib/garments";

const SORTS = [["", "Newest first"], ["price-asc", "Price, low to high"], ["price-desc", "Price, high to low"], ["name", "Name"]];
const PRICES = [["", "Any price"], ["-1000", "Up to ₹1,000"], ["1000-2000", "₹1,000 to ₹2,000"], ["2000-", "₹2,000 and over"]];

/** Ready-made clothes. The filters live in the address, so a filtered rack can be shared and reloaded. */
const Shop = () => {
  const [params, setParams] = useSearchParams();
  const get = (name) => params.get(name) || "";
  const set = (name, value) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set(name, value); else next.delete(name);
    return next;
  }, { replace: true });

  const [minPrice, maxPrice] = get("price").split("-");
  const query = new URLSearchParams(Object.entries({ category: get("category"), gender: get("gender"), size: get("size"), sort: get("sort"), search: get("search"), minPrice, maxPrice }).filter(([, value]) => value));
  const products = useGet(`/api/shop/products?${query}`);
  const categories = useGet("/api/categories");
  const filtered = ["category", "gender", "size", "price", "search"].some(get);

  return (
    <Page title="Shop" lead="Ready-made pieces from our workroom, dispatched as soon as you order.">
      <Tabs label="Kind of garment" value={get("category")} onChange={(value) => set("category", value)} tabs={[["", "Everything"], ...(categories.data?.categories || []).map((name) => [name, /[^s]$/.test(name) && name !== "Dress" ? `${name}s` : name === "Dress" ? "Dresses" : name])]} />
      <form className="filters" role="search" onSubmit={(event) => { event.preventDefault(); set("search", new FormData(event.currentTarget).get("search").trim()); }}>
        <Field key={get("search")} label="Search" name="search" type="search" defaultValue={get("search")} placeholder="Polo, denim, hoodie…" className="filters__search" onBlur={(event) => set("search", event.target.value.trim())} />
        <Field label="For" options={[["", "Everyone"], "Men", "Women"]} value={get("gender")} onChange={(event) => set("gender", event.target.value)} />
        <Field label="Size" options={[["", "Any size"], ...SIZES]} value={get("size")} onChange={(event) => set("size", event.target.value)} />
        <Field label="Price" options={PRICES} value={get("price")} onChange={(event) => set("price", event.target.value)} />
        <Field label="Order" options={SORTS} value={get("sort")} onChange={(event) => set("sort", event.target.value)} />
      </form>
      <Result request={products} what="The shop">
        {({ products: list }) => (
          <>
            <p className="row small muted" role="status" style={{ marginBottom: 20 }}>
              {count(list.length, "piece")}
              {filtered && <button type="button" className="link" onClick={() => setParams({}, { replace: true })}>Clear all filters</button>}
            </p>
            {list.length
              ? <><h2 className="unseen">Pieces</h2><div className="rack">{list.map((product) => <ProductCard key={product._id} product={product} />)}</div></>
              : <Empty title="Nothing on the rack matches that" action={["/customer/design-studio", "Design it yourself"]}>Try fewer filters, or have exactly what you were looking for made.</Empty>}
          </>
        )}
      </Result>
    </Page>
  );
};

export default Shop;
