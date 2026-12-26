import { StockTable } from "../../components/StockTable";
import { Page, Result } from "../../components/ui";
import { useAction, useGet } from "../../hooks";
import { http } from "../../services/api";

const Products = () => {
  const request = useGet("/admin/api/products");
  const [run, busy] = useAction();
  const change = (work, done) => run(async () => { await work(); await request.reload(); }, done);
  return (
    <Page title="Products" lead="Managers add and delete products. You can correct a count or take a piece off sale.">
      <Result request={request} what="The products" rows={7}>
        {({ products }) => (
          <StockTable
            products={products} busy={busy} onSave={(product, stock) => change(() => http.patch(`/admin/api/products/${product._id}/stock`, { stock }), `${product.name}: ${stock} in stock`)}
            columns={[["", (product) => product.stockQuantity > 0 && <button type="button" className="link" disabled={busy} onClick={() => change(() => http.put(`/api/admin/products/${product._id}/stock`, { inStock: !product.inStock }), `${product.name} is ${product.inStock ? "off" : "on"} sale`)}>{product.inStock ? "Take off sale" : "Put on sale"}</button>, "r"]]}
          />
        )}
      </Result>
    </Page>
  );
};

export default Products;
