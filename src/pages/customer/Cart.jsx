import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { Bones, Empty, Page, Problem, Result, Stepper, Thumb } from "../../components/ui";
import { useAction, useGet } from "../../hooks";
import { count, money } from "../../lib/format";
import { colorName, fabricPrice } from "../../lib/garments";
import { itemImage, itemName } from "../../lib/orders";
import { loadCart, removeItem, selectCartCount, setQuantity } from "../../store";

/** The server's sum for the cart, line by line. */
export const Quote = ({ quote }) => (
  <dl className="sum">
    <div><dt>Garments</dt><dd className="num">{money(quote.subtotal)}</dd></div>
    {quote.isCustom && <div><dt>Designer’s fee</dt><dd className="num">{money(quote.designerFee)}</dd></div>}
    <div><dt>Tax, 18%</dt><dd className="num">{money(quote.tax)}</dd></div>
    <div><dt>Delivery</dt><dd className="num">{money(quote.shipping)}</dd></div>
    <div className="sum__total"><dt>Total</dt><dd className="num">{money(quote.total)}</dd></div>
  </dl>
);

const Cart = () => {
  const dispatch = useDispatch();
  const { items, error } = useSelector((state) => state.cart);
  const pieces = useSelector(selectCartCount);
  const [run, busy] = useAction();
  const quote = useGet(items?.length ? "/customer/api/quote" : null);
  const { reload } = quote;
  useEffect(() => { if (items?.length) reload(); }, [items, reload]);
  const change = (action, done) => run(async () => { await dispatch(action).unwrap().catch((message) => { throw new Error(message); }); }, done);

  if (!items) return <Page title="Cart">{error ? <Problem error={new Error(error)} retry={() => dispatch(loadCart())} what="Your cart" /> : <Bones />}</Page>;
  if (!items.length) {
    return (
      <Page title="Cart">
        <Empty title="Your cart is empty" action={["/customer/design-studio", "Open the design studio"]}>Design a garment, or pick a ready-made piece in <Link to="/shop">the shop</Link>.</Empty>
      </Page>
    );
  }
  return (
    <Page title="Cart" lead={count(pieces, "piece")}>
      <div className="split">
        <h2 className="unseen">Your pieces</h2>
        <ul>
          {items.map((item) => {
            const { productId: product, designId: design } = item;
            const gone = !product && !design;
            const each = product ? product.price : fabricPrice(design?.fabric);
            const left = !product ? 100 : product.inStock ? product.stockQuantity || 0 : 0;
            return (
              <li className="line" key={item._id}>
                <Thumb src={itemImage(item)} color={design?.color} />
                <div className="stack stack--tight">
                  <h3>{product ? <Link to={`/shop/product/${product._id}`}>{product.name}</Link> : itemName(item)}</h3>
                  <p className="muted small">{[design && `Made to order: ${design.fabric.toLowerCase()} ${design.category?.toLowerCase()}`, item.size && `Size ${item.size}`, colorName(item.color)].filter(Boolean).join(", ")}</p>
                  {!gone && item.quantity > left && <p className="field__error">{left ? `Only ${left} left. Lower the quantity to order.` : "Sold out since you added it. Remove it to order the rest."}</p>}
                  <div className="row">
                    {!gone && <Stepper label={`Quantity of ${itemName(item)}`} value={item.quantity} max={Math.max(left, 1)} busy={busy} onChange={(quantity) => change(setQuantity({ id: item._id, quantity }))} />}
                    <button type="button" className="link link--bad" disabled={busy} onClick={() => change(removeItem(item._id), `${itemName(item)} removed`)}>Remove</button>
                    {design && <Link to={`/customer/design-studio?designId=${design._id}`}>Use as a new design</Link>}
                  </div>
                </div>
                <div className="num strong">{!gone && money(each * item.quantity)}</div>
              </li>
            );
          })}
        </ul>
        <aside className="split__side sheet stack">
          <h2>What it comes to</h2>
          <Result request={quote} what="The total" rows={4}>{({ quote: sums }) => <Quote quote={sums} />}</Result>
          {quote.data?.quote.isCustom && <p className="small muted">The fee is charged once per order and depends on the designer you choose next.</p>}
          <Link className="btn btn--wide" to="/customer/checkout">Go to checkout</Link>
        </aside>
      </div>
    </Page>
  );
};

export default Cart;
