import { Link, useSearchParams } from "react-router-dom";
import { Empty, Field, Page, Result, Stars } from "../components/ui";
import { useGet } from "../hooks";
import { SPECIALIZATIONS } from "../lib/designers";
import { count, money } from "../lib/format";

const SORTS = [["rating", "Best rated"], ["experience", "Most experienced"], ["orders", "Most orders"], ["turnaround", "Fastest"], ["newest", "Newest"]];

const Designers = () => {
  const [params, setParams] = useSearchParams();
  const get = (name) => params.get(name) || "";
  const set = (name, value) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set(name, value); else next.delete(name);
    if (name !== "page") next.delete("page");
    return next;
  }, { replace: true });
  const request = useGet(`/api/marketplace/designers?limit=10&${params}`);

  return (
    <Page title="Designers" lead="Each one takes your 3D design, refines it with you, and prepares it for the workroom.">
      <form className="filters" role="search" onSubmit={(event) => { event.preventDefault(); set("search", new FormData(event.currentTarget).get("search").trim()); }}>
        <Field key={get("search")} label="Search" name="search" type="search" defaultValue={get("search")} placeholder="A name or a style" className="filters__search" onBlur={(event) => set("search", event.target.value.trim())} />
        <Field label="Works on" options={[["", "Anything"], ...SPECIALIZATIONS]} value={get("specialization")} onChange={(event) => set("specialization", event.target.value)} />
        <Field label="Rating" options={[["", "Any rating"], ["4", "4 and over"], ["4.5", "4.5 and over"]]} value={get("minRating")} onChange={(event) => set("minRating", event.target.value)} />
        <Field label="Order" options={SORTS} value={get("sortBy") || "rating"} onChange={(event) => set("sortBy", event.target.value)} />
        <label className="check filters__check"><input type="checkbox" checked={get("available") === "true"} onChange={(event) => set("available", event.target.checked ? "true" : "")} /> Taking orders now</label>
      </form>
      <Result request={request} what="The designers">
        {({ designers, pagination }) => (
          <>
            <p className="row small muted" role="status">
              {count(pagination.totalDesigners, "designer")}
              {[...params.keys()].some((key) => key !== "page" && key !== "sortBy") && <button type="button" className="link" onClick={() => setParams({}, { replace: true })}>Clear all filters</button>}
            </p>
            {!designers.length && <Empty title="No designer matches that">Try another style or a lower rating.</Empty>}
            <ul className="makers">
              {designers.map((person) => (
                <li key={person._id}>
                  <div className="makers__work" aria-hidden="true">
                    {person.portfolio.filter(({ image }) => image).slice(0, 2).map((work) => <img key={work._id || work.image} src={work.image} alt="" loading="lazy" />)}
                  </div>
                  <div className="stack stack--tight">
                    <h2><Link to={`/marketplace/designer/${person._id}`}>{person.name}</Link></h2>
                    <Stars value={person.rating} total={person.totalRatings} />
                    <p>{person.bio}</p>
                    <p className="muted small">{person.specializations.join(", ")}</p>
                  </div>
                  <dl className="facts">
                    <dt>Design fee</dt><dd className="num strong">{money(person.designFee)}</dd>
                    <dt>Takes about</dt><dd>{count(person.turnaroundDays, "day")}</dd>
                    <dt>Experience</dt><dd>{count(person.experience, "year")}</dd>
                    <dt>Orders</dt><dd>{person.completedOrders} finished</dd>
                    {!person.isAvailable && <><dt>Now</dt><dd><span className="status status--warn">Not taking orders</span></dd></>}
                  </dl>
                </li>
              ))}
            </ul>
            {pagination.totalPages > 1 && (
              <nav className="row row--between" aria-label="Pages" style={{ marginTop: 32 }}>
                <button type="button" className="btn btn--plain" disabled={pagination.currentPage <= 1} onClick={() => set("page", String(pagination.currentPage - 1))}>Previous</button>
                <span>Page {pagination.currentPage} of {pagination.totalPages}</span>
                <button type="button" className="btn btn--plain" disabled={pagination.currentPage >= pagination.totalPages} onClick={() => set("page", String(pagination.currentPage + 1))}>Next</button>
              </nav>
            )}
          </>
        )}
      </Result>
    </Page>
  );
};

export default Designers;
