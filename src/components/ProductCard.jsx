import { Link } from "react-router-dom";
import { money } from "../lib/format";
import { Thumb } from "./ui";

/** A garment on the rack: photo, name, price. */
export const ProductCard = ({ product, children }) => {
  const soldOut = !product.inStock || !(product.stockQuantity > 0);
  return (
    <article className="piece">
      <div className="garment">
        {product.images?.[0] ? <img src={product.images[0]} alt={product.name} loading="lazy" /> : <Thumb />}
        {soldOut ? <span className="piece__tag">Sold out</span> : product.stockQuantity <= 5 && <span className="piece__tag">Only {product.stockQuantity} left</span>}
      </div>
      <div className="piece__text">
        <h3><Link to={`/shop/product/${product._id}`}>{product.name}</Link></h3>
        <span className="num">{money(product.price)}</span>
        <span className="muted small">{[product.fabrics?.[0], product.gender].filter(Boolean).join(", ")}</span>
      </div>
      {children}
    </article>
  );
};
