const rupees = (digits) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = rupees(0);
const exact = rupees(2);

/** Whole rupees without decimals, anything else with both: ₹899, ₹2,530.80. */
export const money = (amount) => (Number.isInteger(amount || 0) ? whole : exact).format(amount || 0);
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const format = (options) => (value) => {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? date.toLocaleString("en-IN", options) : "";
};
export const day = format({ day: "numeric", month: "short", year: "numeric" });
export const shortDay = format({ day: "numeric", month: "short" });
export const time = format({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export const personName = (person) => person?.name || person?.username || "";

/** What went wrong, in words fit for the screen. */
export const errorText = (error) => error?.response?.data?.message || error?.message || "Something went wrong. Please try again.";

/** Read a chosen file as a data URL, or explain why it cannot be used. */
export const readFile = (file, { types = /^image\/(png|jpe?g|webp|gif)$/, maxMB = 3 } = {}) =>
  new Promise((resolve, reject) => {
    if (!types.test(file.type)) return reject(new Error(`${file.name} is not a supported file type.`));
    if (file.size > maxMB * 1024 * 1024) return reject(new Error(`${file.name} is larger than ${maxMB} MB.`));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`${file.name} could not be read.`));
    reader.readAsDataURL(file);
  });
