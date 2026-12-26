import { useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import { ProductCard } from "../../components/ProductCard";
import { Empty, Page, Result, Thumb } from "../../components/ui";
import { useAction, useGet } from "../../hooks";
import { money } from "../../lib/format";
import { fabricPrice } from "../../lib/garments";
import { http } from "../../services/api";
import { addToCart } from "../../store";

const Wishlist = () => {
  const request = useGet("/customer/wishlist/list");
  const dispatch = useDispatch();
  const [run, busy] = useAction();
  const remove = (item) => run(async () => { await http.delete(`/customer/wishlist/remove/${item._id}`); await request.reload(); }, "Removed from your wishlist");
  const buy = ({ designId: design }) => run(() => dispatch(addToCart({ designId: design._id, quantity: 1, size: design.size, color: design.color })).unwrap().catch((message) => { throw new Error(message); }), "Added to your cart");

  return (
    <Page title="Wishlist" lead="Pieces and designs you saved for later.">
      <Result request={request} what="Your wishlist">
        {({ wishlist }) => {
          // A product can leave the shop while it is on someone's list
          const kept = wishlist.filter((item) => item.productId || item.designId);
          if (!kept.length) return <Empty title="Nothing saved yet" action={["/shop", "Go to the shop"]}>Use “Save to wishlist” on a piece in the shop, or “Save for later” in the design studio.</Empty>;
          return (
            <div className="rack">
              {kept.map((item) => {
                const actions = <div className="row piece__actions">{item.designId && <button type="button" className="link" disabled={busy} onClick={() => buy(item)}>Add to cart</button>}<button type="button" className="link link--bad" disabled={busy} onClick={() => remove(item)}>Remove</button></div>;
                if (item.productId) return <ProductCard key={item._id} product={item.productId}>{actions}</ProductCard>;
                const design = item.designId;
                return (
                  <article className="piece" key={item._id}>
                    <div className="garment">{design.previewImage ? <img src={design.previewImage} alt={design.name} /> : <Thumb color={design.color} />}<span className="piece__tag">Your design</span></div>
                    <div className="piece__text"><h3><Link to={`/customer/design-studio?designId=${design._id}`}>{design.name}</Link></h3><span className="num">{money(fabricPrice(design.fabric))}</span><span className="muted small">{design.fabric} {design.category?.toLowerCase()}, size {design.size}</span></div>
                    {actions}
                  </article>
                );
              })}
            </div>
          );
        }}
      </Result>
    </Page>
  );
};

export default Wishlist;
