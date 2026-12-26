// What the studio offers. Prices shown here mirror server/services/pricing.cjs; the server's figure is the one charged.

/** Garments with a 3D model. `chest` is where artwork sits (share of the height), `art` its width (share of the garment's width), `turn` faces a model to the front. */
export const GARMENTS = {
  "T-Shirt": { model: "tshirt", chest: 0.64, art: 0.3 },
  Hoodie: { model: "hoodie", chest: 0.5, art: 0.27, turn: -0.3 },
  Dress: { model: "dress", chest: 0.74, art: 0.24 },
  Kurthi: { model: "kurthi", chest: 0.7, art: 0.18 },
};
export const CATEGORIES = Object.keys(GARMENTS);

/** The web-sized model for a product's modelPath, such as /models/hoodie_men.glb. */
export const garmentFor = ({ modelPath = "", category }) => {
  if (GARMENTS[category]) return GARMENTS[category];
  if (/hoodie/.test(modelPath)) return GARMENTS.Hoodie;
  if (/shirt/.test(modelPath)) return GARMENTS["T-Shirt"];
  return null;
};

export const DESIGN_BASE = 1200;
/** Each fabric: price multiplier, how it feels, how sustainable it is out of 100. */
export const FABRICS = {
  Cotton: { times: 1, feel: "Soft and breathable, for every day", green: 75 },
  Linen: { times: 1.3, feel: "Cool and crisp, creases easily", green: 85 },
  Silk: { times: 2, feel: "Light, smooth, with a sheen", green: 65 },
  Polyester: { times: 0.8, feel: "Hard-wearing, dries fast", green: 40 },
  Wool: { times: 1.5, feel: "Warm, with body", green: 70 },
  Denim: { times: 1.2, feel: "Sturdy twill, softens with wear", green: 60 },
};
export const fabricPrice = (fabric) => DESIGN_BASE * (FABRICS[fabric]?.times ?? 1);

export const COLORS = [
  ["Chalk white", "#F2EFE8"], ["Oat", "#D9CDB4"], ["Ochre", "#C48F2F"], ["Rust", "#A0553C"], ["Madder red", "#8F2F33"], ["Rose", "#C98C92"],
  ["Sage", "#8C9A7B"], ["Bottle green", "#264A3B"], ["Sky", "#9DB6CB"], ["Indigo", "#314B6B"], ["Aubergine", "#4B2E46"], ["Ink", "#24252A"],
];
export const colorName = (hex) => COLORS.find(([, value]) => value.toLowerCase() === String(hex).toLowerCase())?.[0] || hex || "";
export const PRINTS = ["Solid", "Striped", "Checked", "Dotted"];
/** Where artwork goes, and how that looks. The server accepts these names only. */
export const PLACEMENTS = {
  Front: "A print on the chest.",
  Back: "A print across the shoulders.",
  "All over": "The picture covers the whole garment, front, back and sleeves.",
  Fade: "The picture goes all the way round and melts into the cloth towards the hem.",
  Repeat: "A small picture repeated all over, like a printed cloth.",
};
export const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
/** Ink for prints and lettering that stays readable on this cloth. */
export const inkOn = (hex = "#ffffff") => {
  const [r, g, b] = channels(hex);
  const light = 0.299 * r + 0.587 * g + 0.114 * b > 140;
  const mix = (c) => Math.round(light ? c * 0.32 : c + (255 - c) * 0.78);
  return `rgb(${mix(r)} ${mix(g)} ${mix(b)})`;
};
