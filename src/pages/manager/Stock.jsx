import { useState } from "react";
import { StockTable } from "../../components/StockTable";
import { Confirm, Field, Modal, Page, Result } from "../../components/ui";
import { useAction, useForm, useGet, useToast } from "../../hooks";
import { errorText, readFile } from "../../lib/format";
import { FABRICS, SIZES } from "../../lib/garments";
import { required } from "../../lib/rules";
import { http } from "../../services/api";

const list = (text) => text.split(",").map((part) => part.trim()).filter(Boolean);

const NewProduct = ({ busy, onSave, onClose }) => {
  const toast = useToast();
  const [image, setImage] = useState("");
  const { errors, submit } = useForm(
    { name: required("a name"), price: (value) => (Number(value) > 0 ? "" : "Enter a price over 0"), stockQuantity: (value) => (/^\d+$/.test(value) ? "" : "Enter a whole number") },
    (values, form) => {
      if (!image) return toast("Add a photo first", "error");
      onSave({ name: values.name.trim(), description: values.description.trim(), category: values.category, gender: values.gender, price: Number(values.price), stockQuantity: Number(values.stockQuantity), sizes: new FormData(form).getAll("sizes"), colors: list(values.colors), fabrics: [values.fabric], images: [image] });
    },
  );
  const pick = async ({ target }) => {
    try { if (target.files[0]) setImage(await readFile(target.files[0], { maxMB: 2 })); } catch (error) { toast(errorText(error), "error"); }
  };
  return (
    <Modal title="Add a product" onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="row" style={{ alignItems: "end" }}>{image && <img className="thumb" src={image} alt="" />}<label className="btn btn--plain btn--small upload">{image ? "Change photo" : "Choose a photo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} /></label></div>
        <Field label="Name" name="name" maxLength={80} error={errors.name} />
        <Field as="textarea" label="Description" name="description" maxLength={500} />
        <div className="two">
          <Field label="Garment" name="category" options={["T-Shirt", "Shirt", "Hoodie", "Jeans", "Kurthi", "Dress"]} />
          <Field label="Cut for" name="gender" options={["Men", "Women", "Unisex"]} />
          <Field label="Price, in rupees" name="price" type="number" min="1" error={errors.price} />
          <Field label="Pieces in stock" name="stockQuantity" type="number" min="0" defaultValue="0" error={errors.stockQuantity} />
          <Field label="Cloth" name="fabric" options={[...Object.keys(FABRICS), "Fleece", "Jersey"]} />
          <Field label="Colours" name="colors" hint="Separated by commas" />
        </div>
        <fieldset className="stack stack--tight"><legend className="legend">Sizes</legend><div className="options">{SIZES.map((size) => <label className="option" key={size}><input type="checkbox" name="sizes" value={size} defaultChecked={["S", "M", "L", "XL"].includes(size)} /><span>{size}</span></label>)}</div></fieldset>
        <div className="modal__foot"><button type="button" className="btn btn--plain" onClick={onClose}>Go back</button><button className="btn" disabled={busy}>Add product</button></div>
      </form>
    </Modal>
  );
};

const Stock = () => {
  const request = useGet("/manager/api/products");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [run, busy] = useAction();
  const change = (work, done) => run(async () => { await work(); await request.reload(); setAdding(false); setRemoving(null); }, done);
  return (
    <Page title="Stock" lead="Counts change by themselves when a piece is sold or an order is cancelled." actions={<button type="button" className="btn" onClick={() => setAdding(true)}>Add a product</button>}>
      <Result request={request} what="The stock" rows={7}>
        {({ products }) => (
          <StockTable
            products={products} busy={busy} onSave={(product, stockQuantity) => change(() => http.put(`/manager/api/product/${product._id}/stock`, { stockQuantity }), `${product.name}: ${stockQuantity} in stock`)}
            columns={[["", (product) => <button type="button" className="link link--bad" onClick={() => setRemoving(product)}>Delete</button>, "r"]]}
          />
        )}
      </Result>
      {adding && <NewProduct busy={busy} onClose={() => setAdding(false)} onSave={(product) => change(() => http.post("/manager/api/product", product), `${product.name} is in the shop`)} />}
      {removing && <Confirm title={`Delete “${removing.name}”?`} action="Delete product" danger busy={busy} onClose={() => setRemoving(null)} onConfirm={() => change(() => http.delete(`/manager/api/product/${removing._id}`), "Product deleted")}><p>It leaves the shop for good. To stop selling it for a while, set its stock to 0 instead.</p></Confirm>}
    </Page>
  );
};

export default Stock;
