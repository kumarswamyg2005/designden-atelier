import { useState } from "react";
import { Link } from "react-router-dom";
import { Garment } from "../components/Garment";
import { Options, Page } from "../components/ui";
import { CATEGORIES, COLORS, GARMENTS, colorName } from "../lib/garments";

// Creative Commons Attribution models: the licence asks for this credit
const CREDITS = [
  ["T-Shirt", "Oversized t-shirt", "kylelhb", "https://sketchfab.com/3d-models/oversized-t-shirt-3b6e78d6a1a74370a6e5af6f312d38f7"],
  ["Dress", "Bow knot dress", "Chloe-Li-3D", "https://sketchfab.com/3d-models/free-model-bow-knot-dress-433a681e7c2940309ca743c663037e44"],
  ["Kurthi", "Shalwar Kameez", "toorkhan", "https://sketchfab.com/3d-models/shalwar-kameez-pakistani-dress-kurta-qamees-baec698ca4b948f190db432f4d521073"],
];

const Showcase = () => {
  const [category, setCategory] = useState("Dress");
  const [color, setColor] = useState(COLORS[4][1]);
  return (
    <Page title="Garments in 3D" lead="The four shapes you can design on. Drag to turn, scroll to look closer.">
      <div className="split">
        <div className="show__stand"><Garment spec={GARMENTS[category]} color={color} label={`${colorName(color)} ${category.toLowerCase()}`} /></div>
        <aside className="split__side stack stack--loose">
          <Options legend="Garment" name="garment" options={CATEGORIES} value={category} onChange={setCategory} />
          <fieldset className="stack stack--tight">
            <legend className="legend">Colour: <span className="muted">{colorName(color)}</span></legend>
            <div className="swatches">
              {COLORS.map(([name, value]) => (
                <label className="swatch" key={name} style={{ "--cloth": value }}><input type="radio" name="cloth" checked={color === value} onChange={() => setColor(value)} aria-label={name} /><i /></label>
              ))}
            </div>
          </fieldset>
          <Link className="btn" to={`/customer/design-studio?category=${category}&color=${encodeURIComponent(color)}`}>Design on this {category.toLowerCase()}</Link>
          <div className="small muted">
            <p>3D models, simplified for the web, under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>:</p>
            <ul>{CREDITS.map(([kind, title, author, url]) => <li key={kind}>{kind}: <a href={url}>{title}</a> by {author}</li>)}</ul>
          </div>
        </aside>
      </div>
    </Page>
  );
};

export default Showcase;
