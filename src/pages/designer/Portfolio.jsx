import { useState } from "react";
import { Confirm, Empty, Field, Modal, Page, Result } from "../../components/ui";
import { useAction, useForm, useGet, useToast } from "../../hooks";
import { SPECIALIZATIONS } from "../../lib/designers";
import { errorText, money, readFile } from "../../lib/format";
import { required } from "../../lib/rules";
import { http } from "../../services/api";

const within = (low, high, message) => (value) => (value !== "" && Number(value) >= low && Number(value) <= high ? "" : message);

const WorkForm = ({ item, busy, onSave, onClose }) => {
  const toast = useToast();
  const [graphic, setGraphic] = useState(item.graphic || "");
  const { errors, submit } = useForm({ name: required("a name"), basePrice: within(0, 100000, "Enter a price in rupees") }, ({ basePrice, tags, ...values }) => {
    if (!graphic) return toast("Add a picture of the piece first", "error");
    onSave({ ...values, graphic, basePrice: Number(basePrice), tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean) });
  });
  const pick = async ({ target }) => {
    try { if (target.files[0]) setGraphic(await readFile(target.files[0], { maxMB: 2 })); } catch (error) { toast(errorText(error), "error"); }
  };
  return (
    <Modal title={item._id ? "Edit this piece" : "Add a piece"} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="row" style={{ alignItems: "end" }}>
          {graphic && <img className="thumb" src={graphic} alt="" />}
          <label className="btn btn--plain btn--small upload">{graphic ? "Change picture" : "Choose a picture"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} /></label>
        </div>
        <Field label="Name" name="name" defaultValue={item.name} maxLength={80} error={errors.name} />
        <Field as="textarea" label="Description" name="description" defaultValue={item.description} maxLength={500} hint="Cloth, technique, what it was made for" />
        <div className="two">
          <Field label="Garment" name="category" defaultValue={item.category} options={["T-Shirt", "Hoodie", "Kurthi", "Dress", "Shirt", "Jeans", "Jacket"]} />
          <Field label="Style" name="style" defaultValue={item.style} options={["Casual", "Formal", "Ethnic", "Streetwear", "Party", "Sports"]} />
          <Field label="Price from, in rupees" name="basePrice" type="number" min="0" defaultValue={item.basePrice ?? 500} error={errors.basePrice} />
          <Field label="Tags" name="tags" defaultValue={item.tags?.join(", ")} hint="Separated by commas" />
        </div>
        <div className="modal__foot"><button type="button" className="btn btn--plain" onClick={onClose}>Go back</button><button className="btn" disabled={busy}>Save piece</button></div>
      </form>
    </Modal>
  );
};

const Work = () => {
  const request = useGet("/api/designer/portfolio");
  const [open, setOpen] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [run, busy] = useAction();
  const change = (work, done) => run(async () => { await work(); await request.reload(); setOpen(null); setRemoving(null); }, done);
  return (
    <section>
      <div className="section__head"><h2>Pieces</h2><button type="button" className="btn btn--plain btn--small" onClick={() => setOpen({})}>Add a piece</button></div>
      <Result request={request} what="Your pieces">
        {({ portfolio }) => (portfolio.length ? (
          <div className="rack">
            {portfolio.map((item) => (
              <article className="piece" key={item._id}>
                <div className="garment">{item.graphic && <img src={item.graphic} alt={item.name} loading="lazy" />}{!item.isActive && <span className="piece__tag">Hidden</span>}</div>
                <div className="piece__text"><h3>{item.name}</h3><span className="muted small">{item.style} {item.category?.toLowerCase()}, from {money(item.basePrice)}</span></div>
                <div className="row piece__actions">
                  <button type="button" className="link" onClick={() => setOpen(item)}>Edit</button>
                  <button type="button" className="link" disabled={busy} onClick={() => change(() => http.put(`/api/designer/portfolio/${item._id}`, { isActive: !item.isActive }), item.isActive ? "Hidden from customers" : "Shown to customers")}>{item.isActive ? "Hide" : "Show"}</button>
                  <button type="button" className="link link--bad" onClick={() => setRemoving(item)}>Delete</button>
                </div>
              </article>
            ))}
          </div>
        ) : <Empty title="No pieces yet">Customers choose a designer by their work. Add two or three pieces you are proud of.</Empty>)}
      </Result>
      {open && <WorkForm item={open} busy={busy} onClose={() => setOpen(null)} onSave={(values) => change(() => (open._id ? http.put(`/api/designer/portfolio/${open._id}`, values) : http.post("/designer/products", values)), "Piece saved")} />}
      {removing && <Confirm title={`Delete “${removing.name}”?`} action="Delete piece" danger busy={busy} onClose={() => setRemoving(null)} onConfirm={() => change(() => http.delete(`/api/designer/portfolio/${removing._id}`), "Piece deleted")}><p>It disappears from your public page. To keep it for later, hide it instead.</p></Confirm>}
    </section>
  );
};

const ProfileForm = ({ profile, onSaved }) => {
  const [run, busy] = useAction();
  const toast = useToast();
  const { errors, submit } = useForm({
    bio: (value) => (value.trim().length >= 50 ? "" : "Write at least 50 characters"),
    experience: within(0, 60, "Enter years as a number"), designFee: within(100, 10000, "Enter a fee from ₹100 to ₹10,000"), turnaroundDays: within(1, 60, "Enter from 1 to 60 days"),
  }, (values, form) => {
    const specializations = new FormData(form).getAll("specializations");
    if (!specializations.length) return toast("Tick at least one thing you work on", "error");
    run(async () => {
      await http.put("/api/designer/profile", { bio: values.bio.trim(), specializations, experience: Number(values.experience), designFee: Number(values.designFee), turnaroundDays: Number(values.turnaroundDays) });
      await onSaved();
    }, "Profile saved");
  });
  // Keep anything chosen earlier that is not on today's list
  const kinds = [...new Set([...SPECIALIZATIONS, ...(profile.specializations || [])])];
  return (
    <form className="form sheet" onSubmit={submit} noValidate>
      <Field as="textarea" label="About you" name="bio" defaultValue={profile.bio} maxLength={600} error={errors.bio} />
      <fieldset className="stack stack--tight"><legend className="legend">I work on</legend><div className="options">{kinds.map((name) => <label className="option" key={name}><input type="checkbox" name="specializations" value={name} defaultChecked={profile.specializations?.includes(name)} /><span>{name}</span></label>)}</div></fieldset>
      <div className="three">
        <Field label="Years of experience" name="experience" type="number" min="0" defaultValue={profile.experience} error={errors.experience} />
        <Field label="Fee per order, in rupees" name="designFee" type="number" min="100" max="10000" defaultValue={profile.designFee} error={errors.designFee} />
        <Field label="Days you usually need" name="turnaroundDays" type="number" min="1" max="60" defaultValue={profile.turnaroundDays} error={errors.turnaroundDays} />
      </div>
      <div><button className="btn" disabled={busy}>Save profile</button></div>
    </form>
  );
};

const Artwork = () => {
  const request = useGet("/api/designer/products");
  const [run, busy] = useAction();
  const flip = (item) => run(async () => { await http.put(`/api/designer/products/${item._id}/stock`, { inStock: !item.inStock }); await request.reload(); }, `${item.name} ${item.inStock ? "taken out of" : "put back in"} the studio`);
  return (
    <section className="section">
      <h2>Artwork in the studio</h2>
      <p className="muted" style={{ margin: "8px 0 24px" }}>Customers can put these on a garment. Untick one to take it out of the studio.</p>
      <Result request={request} what="The artwork">
        {({ products }) => <div className="artwork">{products.map((item) => <label key={item._id}><img src={`/images/graphics/small/${item.filename.replace(/\.\w+$/, ".webp")}`} alt="" loading="lazy" /><span className="check"><input type="checkbox" checked={item.inStock} disabled={busy} onChange={() => flip(item)} />{item.name}</span></label>)}</div>}
      </Result>
    </section>
  );
};

const Portfolio = () => {
  const profile = useGet("/api/designer/profile");
  return (
    <Page title="Portfolio" lead="What customers see when they choose a designer.">
      <Work />
      <section className="section"><h2 style={{ marginBottom: 24 }}>Profile</h2><Result request={profile} what="Your profile">{({ designer }) => <ProfileForm profile={designer.designerProfile || {}} onSaved={profile.reload} />}</Result></section>
      <Artwork />
    </Page>
  );
};

export default Portfolio;
