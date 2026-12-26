import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Garment } from "../../components/Garment";
import { Field, Options, Problem } from "../../components/ui";
import { useAction, useGet, useToast, useUser } from "../../hooks";
import { errorText, money, readFile } from "../../lib/format";
import { CATEGORIES, COLORS, FABRICS, GARMENTS, PLACEMENTS, PRINTS, SIZES, colorName, fabricPrice, inkOn } from "../../lib/garments";
import { http } from "../../services/api";
import { addToCart } from "../../store";

const DRAFT = "designden_draft";
const BLANK = { category: "T-Shirt", gender: "Unisex", fabric: "Cotton", color: "#314B6B", pattern: "Solid", graphic: "None", placement: "Front", customImage: "", customText: "", size: "", name: "" };

const readDraft = () => {
  try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; }
};
const keepDraft = (design) => {
  // An uploaded picture can be larger than the browser allows; then only the picture is left out
  for (const draft of [design, { ...design, customImage: "" }]) {
    try { sessionStorage.setItem(DRAFT, JSON.stringify(draft)); return; } catch { /* try without the picture */ }
  }
};

/** Start from ?designId=, from ?category= and ?color=, from the unfinished draft, or from blank. */
const Studio = () => {
  const [params, setParams] = useSearchParams();
  // The asked-for garment and colour are only a start. Left in the address, they would undo later choices
  // after a refresh or on the way back from logging in.
  useEffect(() => {
    if (!params.has("category") && !params.has("color")) return;
    setParams((now) => { now.delete("category"); now.delete("color"); return now; }, { replace: true });
  }, [params, setParams]);
  const saved = params.get("designId");
  const request = useGet(saved ? `/customer/designs/${saved}` : null);
  if (saved && request.error) return <div className="page wrap"><Problem error={request.error} retry={request.reload} what="Your saved design" /></div>;
  if (saved && !request.data) return <div className="page wrap" data-loading>Opening your design…</div>;
  const from = saved ? request.data.design : readDraft();
  const asked = { category: params.get("category"), color: /^#[\da-f]{6}$/i.test(params.get("color")) && params.get("color") };
  const start = Object.fromEntries(Object.keys(BLANK).map((key) => [key, asked[key] || from?.[key] || BLANK[key]]));
  // Older designs may use garments, fabrics or prints that are no longer offered
  if (!GARMENTS[start.category]) start.category = BLANK.category;
  if (!FABRICS[start.fabric]) start.fabric = BLANK.fabric;
  if (!PRINTS.includes(start.pattern)) start.pattern = BLANK.pattern;
  if (!PLACEMENTS[start.placement]) start.placement = BLANK.placement;
  return <Table key={saved || "new"} start={start} designerId={params.get("designerId") || request.data?.design.designerId} />;
};

/** The cutting table: the garment on one side, the choices on the other. */
const Table = ({ start, designerId }) => {
  const [design, setDesign] = useState(start);
  const [errors, setErrors] = useState({});
  const [run, busy] = useAction();
  const toast = useToast();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const user = useUser();
  const garment = useRef(null);
  const panel = useRef(null);
  const graphics = useGet("/api/graphics/all");
  const designer = useGet(designerId ? `/api/designers/${designerId}` : null);

  const set = (change) => {
    setDesign((current) => ({ ...current, ...change }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change))));
  };
  useEffect(() => keepDraft(design), [design]);

  const upload = async (event) => {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    try {
      set({ customImage: await readFile(file), graphic: "None" });
    } catch (error) {
      toast(errorText(error), "error");
    }
  };

  const save = async () => {
    if (!user) {
      navigate("/login", { state: { from: pathname + search } });
      throw new Error("Log in first. Your design is kept here.");
    }
    const problems = {
      ...(!design.size && { size: "Choose a size" }),
      ...(design.name.trim().length < 3 && { name: "Give it a name of at least 3 letters" }),
    };
    setErrors(problems);
    if (Object.keys(problems).length) {
      panel.current.querySelector(problems.size ? "[name=size]" : "[name=name]").focus();
      throw new Error("Almost there: some choices are missing.");
    }
    const { design: made } = await http.post("/customer/save-design", {
      ...design, name: design.name.trim(), designerId,
      sustainabilityScore: FABRICS[design.fabric].green, previewImage: garment.current?.capture(),
    });
    return made;
  };
  const done = () => { try { sessionStorage.removeItem(DRAFT); } catch { /* nothing was kept */ } };

  const buy = () => run(async () => {
    const made = await save();
    await dispatch(addToCart({ designId: made._id, quantity: 1, size: design.size, color: design.color })).unwrap().catch((message) => { throw new Error(message); });
    done();
    navigate("/customer/cart");
  }, "Added to your cart");
  const keep = () => run(async () => {
    const made = await save();
    await http.post("/customer/wishlist/add", { designId: made._id });
    done();
    navigate("/customer/wishlist");
  }, "Saved to your wishlist");

  const { category, fabric, color, pattern, graphic, placement, customImage, customText } = design;
  const picture = customImage || (graphic !== "None" ? `/images/graphics/${graphic}` : "");
  const ink = inkOn(color);

  return (
    <div className="studio">
      <title>Design studio | DesignDen</title>
      <div className="studio__stand">
        <Garment ref={garment} spec={GARMENTS[category]} color={color} fabric={fabric} print={pattern} graphic={picture} placement={placement} text={customText.trim()} label={`${colorName(color)} ${fabric.toLowerCase()} ${category.toLowerCase()}`} />
      </div>

      <div className="studio__choices" ref={panel}>
        <header className="stack stack--tight">
          <h1>Design studio</h1>
          {designer.data
            ? <p>For <Link to={`/marketplace/designer/${designer.data.designer._id}`}>{designer.data.designer.name}</Link>, who will refine this design and send it to you to approve.</p>
            : <p className="muted">Choose the cloth and mark it up. A designer refines it, and you approve it before we cut.</p>}
        </header>

        <Options legend="Garment" name="category" options={CATEGORIES} value={category} onChange={(value) => set({ category: value })} />

        <fieldset className="stack stack--tight">
          <legend className="legend">Cloth</legend>
          <div className="swatches">
            {Object.keys(FABRICS).map((name) => (
              <label className="swatch swatch--cloth" key={name} style={{ "--cloth": color }}>
                <input type="radio" name="fabric" value={name} checked={fabric === name} onChange={() => set({ fabric: name })} />
                <i className={`cloth-${name}`} /><b>{name}</b>
              </label>
            ))}
          </div>
          <p className="small muted">{FABRICS[fabric].feel}. Sustainability {FABRICS[fabric].green} out of 100.</p>
        </fieldset>

        <fieldset className="stack stack--tight">
          <legend className="legend">Colour: <span className="muted">{colorName(color)}</span></legend>
          <div className="swatches">
            {COLORS.map(([name, value]) => (
              <label className="swatch" key={value} style={{ "--cloth": value }}>
                <input type="radio" name="color" value={value} checked={color === value} onChange={() => set({ color: value })} aria-label={name} />
                <i />
              </label>
            ))}
          </div>
          <label className="row small"><input type="color" value={color.toLowerCase()} onChange={(event) => set({ color: event.target.value })} /> Any other colour</label>
        </fieldset>

        <fieldset className="stack stack--tight">
          <legend className="legend">Print</legend>
          <div className="swatches">
            {PRINTS.map((name) => (
              <label className="swatch swatch--cloth" key={name} style={{ "--cloth": color, "--print": ink }}>
                <input type="radio" name="pattern" value={name} checked={pattern === name} onChange={() => set({ pattern: name })} />
                <i className={`print-${name}`} /><b>{name}</b>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="stack stack--tight">
          <legend className="legend">Artwork</legend>
          {graphics.error && <Problem error={graphics.error} retry={graphics.reload} what="The artwork library" />}
          <div className="art">
            <label className="art__none"><input type="radio" name="graphic" checked={!picture} onChange={() => set({ graphic: "None", customImage: "" })} /><span>None</span></label>
            {customImage && <label><input type="radio" name="graphic" checked onChange={() => {}} aria-label="Your own picture" /><img src={customImage} alt="" /></label>}
            {graphics.data?.graphics.filter((item) => item.inStock || item.filename === graphic).map((item) => (
              <label key={item._id}>
                <input type="radio" name="graphic" checked={!customImage && graphic === item.filename} onChange={() => set({ graphic: item.filename, customImage: "" })} aria-label={item.name} />
                <img src={`/images/graphics/small/${item.filename.replace(/\.\w+$/, ".webp")}`} alt="" loading="lazy" />
              </label>
            ))}
          </div>
          <label className="btn btn--plain btn--small upload">Use your own picture<input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} /></label>
          <span className="field__hint">PNG, JPG or WebP, up to 3 MB.</span>
        </fieldset>

        {picture && (
          <div className="stack stack--tight">
            <Options legend="Where the artwork goes" name="placement" options={Object.keys(PLACEMENTS)} value={placement} onChange={(value) => { set({ placement: value }); garment.current?.turn(value === "Back" ? "back" : "front"); }} />
            <p className="small muted" aria-live="polite">{PLACEMENTS[placement]}</p>
          </div>
        )}

        <Field label="Lettering" name="customText" value={customText} maxLength={24} placeholder="A name, a date, a few words" hint={`${24 - customText.length} characters left`} onChange={(event) => set({ customText: event.target.value })} />

        <div className="stack stack--tight">
          <Options legend="Size" name="size" options={SIZES} value={design.size} onChange={(value) => set({ size: value })} />
          {errors.size && <span className="field__error" role="alert">{errors.size}</span>}
        </div>
        <Options legend="Cut" name="gender" options={["Men", "Women", "Unisex"]} value={design.gender} onChange={(value) => set({ gender: value })} />
        <Field label="Name of this design" name="name" value={design.name} maxLength={60} error={errors.name} placeholder="For example: Dragon tee for Arjun" onChange={(event) => set({ name: event.target.value })} />

        <div className="studio__total">
          <div>
            <div className="studio__price num">{money(fabricPrice(fabric))}</div>
            <div className="small muted">Before the designer’s fee, tax and delivery</div>
          </div>
          <div className="row">
            <button type="button" className="btn btn--plain" disabled={busy} onClick={keep}>Save for later</button>
            <button type="button" className="btn" disabled={busy} onClick={buy}>{busy ? "Saving…" : "Add to cart"}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Studio;
