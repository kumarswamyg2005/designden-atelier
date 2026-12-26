import { useState } from "react";
import { Link } from "react-router-dom";
import fitting from "../assets/images/atelier-fitting.jpeg";
import { Garment } from "../components/Garment";
import { ProductCard } from "../components/ProductCard";
import { Options, PatternPiece, Result, Stars } from "../components/ui";
import { useGet, useUser } from "../hooks";
import { count, money } from "../lib/format";
import { CATEGORIES, COLORS, DESIGN_BASE, GARMENTS, colorName } from "../lib/garments";

const SHOWN = ["Ochre", "Rust", "Madder red", "Bottle green", "Indigo", "Ink"].map((name) => COLORS.find(([known]) => known === name));

const STEPS = [
  ["You draw it up", "Choose the garment, cloth, colour and artwork on a 3D model, and turn it round until it is right."],
  ["A designer refines it", "Pick a designer yourself or let our manager match you. You can message them while they work."],
  ["You approve the drawing", "Ask for as many changes as you need. Nothing is cut until you say yes."],
  ["The workroom makes it", "Cutting, stitching and finishing appear on your order as they happen."],
  ["It comes to your door", "The courier hands it over only against the code on your order page."],
];

/** The same sum as server/services/pricing.cjs, for a cotton garment and a ₹500 design fee. */
const FEE = 500;
const TAX = (DESIGN_BASE + FEE) * 0.18;

const Hero = () => {
  const [category, setCategory] = useState("Hoodie");
  const [color, setColor] = useState(COLORS.find(([name]) => name === "Indigo")[1]);
  return (
    <section className="hero">
      <div className="hero__words">
        <h1><span className="nowrap">Drawn by you,</span> <span className="nowrap">cut once</span></h1>
        <p className="hero__lead">Design a garment in 3D and have a designer refine it. You approve the drawing, then our workroom makes a single piece: yours.</p>
        <div className="row">
          <Link className="btn" to={`/customer/design-studio?category=${category}&color=${encodeURIComponent(color)}`}>Design this {category.toLowerCase()}</Link>
          <Link className="btn btn--plain" to="/shop">Shop ready-made</Link>
        </div>
      </div>
      <div className="hero__stand">
        <PatternPiece className="hero__pattern" />
        <Garment spec={GARMENTS[category]} color={color} label={`${colorName(color)} ${category.toLowerCase()}`} controls={false} still />
      </div>
      <div className="hero__try">
        <Options legend="Garment" name="garment" options={CATEGORIES} value={category} onChange={setCategory} />
        <fieldset className="stack stack--tight">
          <legend className="legend">Cloth: <span className="muted">{colorName(color)}</span></legend>
          <div className="swatches">
            {SHOWN.map(([name, value]) => (
              <label className="swatch" key={name} style={{ "--cloth": value }}>
                <input type="radio" name="cloth" value={value} checked={color === value} onChange={() => setColor(value)} aria-label={name} /><i className="cloth-Cotton" />
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
};

const Home = () => {
  const user = useUser();
  const featured = useGet("/api/shop/featured");
  const designers = useGet("/api/designers?sortBy=rating");
  return (
    <div className="wrap">
      <title>DesignDen: clothes made to your design</title>
      <Hero />

      <section className="section how">
        <img src={fitting} alt="A tailor pins a jacket on a customer in a small workshop" width="1024" height="662" loading="lazy" />
        <div className="stack stack--loose">
          <h2>How a made-to-order piece comes together</h2>
          <ol className="how__steps">
            {STEPS.map(([title, text]) => <li key={title}><h3>{title}</h3><p className="muted">{text}</p></li>)}
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="section__head"><h2>Ready to wear</h2><Link to="/shop">See everything in the shop</Link></div>
        <Result request={featured} what="The shop" rows={3}>
          {({ products }) => <div className="rack rack--four">{products.slice(0, 4).map((product) => <ProductCard key={product._id} product={product} />)}</div>}
        </Result>
      </section>

      <section className="section split">
        <div>
          <div className="section__head"><h2>Who will work on it</h2>{user?.role !== "designer" && <Link to="/marketplace">Meet all the designers</Link>}</div>
          <Result request={designers} what="The designers" rows={4}>
            {({ designers: list }) => (
              <ul className="people">
                {list.slice(0, 4).map((person) => (
                  <li key={person._id}>
                    <div>
                      <h3><Link to={`/marketplace/designer/${person._id}`}>{person.name}</Link></h3>
                      <p className="muted">{person.specializations.slice(0, 3).join(", ")}</p>
                    </div>
                    <div className="people__facts"><Stars value={person.rating} total={person.totalRatings} /><span className="muted small">about {count(person.turnaroundDays, "day")}</span></div>
                  </li>
                ))}
              </ul>
            )}
          </Result>
        </div>
        <aside className="sheet">
          <h3>What one cotton T-shirt costs</h3>
          <dl className="sum">
            <div><dt>Cloth and making</dt><dd className="num">{money(DESIGN_BASE)}</dd></div>
            <div><dt>Designer’s fee, once per order</dt><dd className="num">{money(FEE)}</dd></div>
            <div><dt>Tax, 18%</dt><dd className="num">{money(TAX)}</dd></div>
            <div><dt>Delivery</dt><dd className="num">{money(100)}</dd></div>
            <div className="sum__total"><dt>Total</dt><dd className="num">{money(DESIGN_BASE + FEE + TAX + 100)}</dd></div>
          </dl>
          <p className="small muted" style={{ marginTop: 16 }}>Each designer sets their own fee, and other cloths cost from {money(DESIGN_BASE * 0.8)} (polyester) to {money(DESIGN_BASE * 2)} (silk). You see the full sum before you order.</p>
        </aside>
      </section>
    </div>
  );
};

export default Home;
