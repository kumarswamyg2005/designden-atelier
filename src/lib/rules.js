// Form rules: each returns a message when the value is wrong, and nothing when it is fine.
export const required = (what) => (value) => (value.trim() ? "" : `Enter ${what}`);
export const email = (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? "" : "Enter an email address, like name@example.com");
export const phone = (value) => (/^[6-9]\d{9}$/.test(value.replace(/[\s-]/g, "").replace(/^(\+91|0)/, "")) ? "" : "Enter a 10-digit mobile number");
export const pincode = (value) => (/^[1-9]\d{5}$/.test(value.trim()) ? "" : "Enter a 6-digit pincode");
export const password = (value) =>
  value.length < 8 ? "Use at least 8 characters"
  : !/[a-z]/.test(value) || !/[A-Z]/.test(value) ? "Use both small and capital letters"
  : !/\d/.test(value) ? "Add a number"
  : !/[^A-Za-z0-9]/.test(value) ? "Add a symbol, such as ! or #"
  : "";
