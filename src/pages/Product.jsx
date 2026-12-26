import { useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Garment } from "../components/Garment";
import { Field, Icon, Options, Rate, Result, Stars, Stepper, Tabs, Thumb } from "../components/ui";
import { useAction, useForm, useGet, useUser } from "../hooks";
import { count, day } from "../lib/format";
import { money } from "../lib/format";
import { COLORS, garmentFor } from "../lib/garments";
import { required } from "../lib/rules";
import { http } from "../services/api";
import { addToCart } from "../store";

const hex = (name) => COLORS.find(([known]) => known === name)?.[1];
/** The shop's plain colour names as cloth. */
const CLOTH = { Black: hex("Ink"), White: hex("Chalk white"), Green: hex("Bottle green"), Olive: "#5c5a3a", Blue: hex("Sky"), "Light Blue": hex("Sky"), Indigo: hex("Indigo"), Red: hex("Madder red"), Yellow: hex("Ochre"), Lilac: "#b3a3cc", Teal: "#1f5a5c", Grey: "#8b8b88" };

const Details = ({ product, reload }) => {
  const user = useUser();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [run, busy] = useAction();
  const spec = garmentFor(product);
  const [view, setView] = useState("photo");
  const [size, setSize] = useState("");
  const [color, setColor] = useState(product.colors?.[0] || "");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const left = product.inStock ? product.stockQuantity || 0 : 0;
  const isShopper = !user || user.role === "customer";

  /** Guests log in first and then come back here. */
  const asCustomer = (work, done) => (user ? run(work, done) : navigate("/login", { state: { from: pathname } }));
  const buy = () => {
    if (product.sizes?.length && !size) {
      setError("Choose a size first");
      document.querySelector("[name=size]")?.focus();
      return;
    }
    asCustomer(async () => {
      await dispatch(addToCart({ productId: product._id, quantity, size, color })).unwrap().catch((message) => { reload(); throw new Error(message); });
    }, `${product.name} added to your cart`);
  };
  const wish = () => asCustomer(() => http.post("/customer/wishlist/add", { productId: product._id }), "Saved to your wishlist");

  return (
    <div className="goods">
      <div>
        {spec && <Tabs label="View" tabs={[["photo", "Photo"], ["3d", "Turn it in 3D"]]} value={view} onChange={setView} />}
        <div className={`goods__view ${view === "3d" ? "goods__view--3d" : ""}`}>
          {view === "3d"
            ? <Garment spec={spec} color={CLOTH[color] || hex("Oat")} fabric={product.fabrics?.[0]} label={product.name} />
            : product.images?.[0] ? <img src={product.images[0]} alt={product.name} /> : <Thumb />}
        </div>
        {view === "3d" && <p className="small muted" style={{ marginTop: 8 }}>A model of the cut and colour. The photo shows the piece itself.</p>}
      </div>

      <div className="goods__facts">
        <div className="stack stack--tight">
          <h1>{product.name}</h1>
          <p className="goods__price num">{money(product.price)}</p>
          <p className="small muted">Before tax and delivery, which you see in your cart.</p>
        </div>
        <p>{product.description}</p>
        <dl className="facts">
          <dt>Cloth</dt><dd>{product.fabrics?.join(", ") || "Not stated"}</dd>
          <dt>Cut for</dt><dd>{product.gender || "Everyone"}</dd>
          <dt>In stock</dt>
          <dd><span className={`status status--${left > 5 ? "ok" : left ? "warn" : "bad"}`}>{left > 5 ? "Yes, ready to send" : left ? `Only ${left} left` : "Sold out"}</span></dd>
        </dl>
        {left > 0 && isShopper && (
          <>
            {product.colors?.length > 1 && <Options legend="Colour" name="color" options={product.colors} value={color} onChange={setColor} />}
            {product.sizes?.length > 0 && (
              <div className="stack stack--tight">
                <Options legend="Size" name="size" options={product.sizes} value={size} onChange={(value) => { setSize(value); setError(""); }} />
                {error && <span className="field__error" role="alert">{error}</span>}
              </div>
            )}
            <div className="row">
              <Stepper label="Quantity" value={quantity} onChange={setQuantity} max={Math.min(left, 100)} />
              <button type="button" className="btn goods__buy" disabled={busy} onClick={buy}>{busy ? "Adding…" : "Add to cart"}</button>
            </div>
          </>
        )}
        {isShopper && <button type="button" className="link row" disabled={busy} onClick={wish}><Icon name="heart" /> Save to wishlist</button>}
        {product.customizable && spec && isShopper && (
          <p className="note">Want it in another colour, or with your own artwork? <Link to={`/customer/design-studio?category=${encodeURIComponent(product.category)}`}>Design your own {product.category.toLowerCase()}</Link>.</p>
        )}
      </div>
    </div>
  );
};

const reviewer = ({ userId }) => userId?.username || "A customer";

const ReviewForm = ({ onSubmit, busy, review }) => {
  const [rating, setRating] = useState(review?.rating || 0);
  const { errors, submit } = useForm({ rating: () => (rating ? "" : "Choose from 1 to 5 stars"), comment: required("a few words about the piece") }, ({ title, comment }) => onSubmit({ rating, title, comment }));
  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="stack stack--tight"><Rate value={rating} onChange={setRating} />{errors.rating && <span className="field__error" role="alert">{errors.rating}</span>}</div>
      <Field label="Title" name="title" maxLength={100} defaultValue={review?.title} hint="Optional" />
      <Field as="textarea" label="Your review" name="comment" maxLength={1000} error={errors.comment} defaultValue={review?.comment} placeholder="How does it fit? How is the cloth?" />
      <div><button className="btn" disabled={busy}>{busy ? "Saving…" : review ? "Save changes" : "Publish review"}</button></div>
    </form>
  );
};

const Reviews = ({ productId }) => {
  const user = useUser();
  const reviews = useGet(`/api/products/${productId}/reviews`);
  const right = useGet(`/api/products/${productId}/can-review`);
  const [editing, setEditing] = useState(null);
  const [run, busy] = useAction();
  const change = (work, done) => run(async () => { await work(); setEditing(null); await Promise.all([reviews.reload(), right.reload()]); }, done);

  return (
    <section className="section">
      <Result request={reviews} what="Reviews">
        {({ reviews: list, stats }) => (
          <>
            <div className="section__head"><h2>{stats.totalReviews ? count(stats.totalReviews, "review") : "Reviews"}</h2>{stats.totalReviews > 0 && <Stars value={stats.averageRating} />}</div>
            {right.data?.canReview && <div className="sheet" style={{ marginBottom: 32, maxWidth: 680 }}><h3>How is it wearing?</h3><ReviewForm busy={busy} onSubmit={(body) => change(() => http.post(`/api/products/${productId}/reviews`, body), "Review published")} /></div>}
            {!list.length && <p className="muted">No reviews yet. Customers can write one once their order has been delivered.</p>}
            <ul className="reviews">
              {list.map((review) => (
                <li key={review._id}>
                  {editing === review._id ? <ReviewForm review={review} busy={busy} onSubmit={(body) => change(() => http.put(`/api/reviews/${review._id}`, body), "Review saved")} /> : (
                    <>
                      <div className="row"><Stars value={review.rating} />{review.title && <h3>{review.title}</h3>}</div>
                      <p>{review.comment}</p>
                      <p className="row small muted">
                        <span>{reviewer(review)}, {day(review.createdAt)}</span>
                        {user && review.userId?._id !== user.id && (
                          <button type="button" className="link" disabled={busy} aria-pressed={review.helpful?.includes(user.id)} onClick={() => change(() => http.post(`/api/reviews/${review._id}/helpful`))}>Helpful{review.helpful?.length > 0 && ` (${review.helpful.length})`}</button>
                        )}
                        {user && review.userId?._id === user.id && <button type="button" className="link" onClick={() => setEditing(review._id)}>Edit</button>}
                        {user && (review.userId?._id === user.id || user.role === "admin") && <button type="button" className="link link--bad" disabled={busy} onClick={() => change(() => http.delete(`/api/reviews/${review._id}`), "Review deleted")}>Delete</button>}
                      </p>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Result>
    </section>
  );
};

const Product = () => {
  const { id } = useParams();
  const request = useGet(`/api/shop/products/${id}`);
  return (
    <div className="page wrap">
      <title>{`${request.data?.product.name || "Shop"} | DesignDen`}</title>
      <Link className="back" to="/shop">Back to the shop</Link>
      <Result request={request} what="This piece" rows={6}>
        {({ product }) => <><Details key={product._id} product={product} reload={request.reload} /><Reviews productId={product._id} /></>}
      </Result>
    </div>
  );
};

export default Product;
