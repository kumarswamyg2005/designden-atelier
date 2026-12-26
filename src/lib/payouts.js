export const PAY_BY = { bank_transfer: "Bank transfer", upi: "UPI", paypal: "PayPal" };
/** What must be known to pay someone each way: field, label, check. */
export const PAY_FIELDS = {
  bank_transfer: [
    ["accountHolderName", "Name on the account", (value) => (value.trim() ? "" : "Enter the name on the account")],
    ["accountNumber", "Account number", (value) => (/^\d{9,18}$/.test(value.trim()) ? "" : "Enter 9 to 18 digits")],
    ["ifscCode", "IFSC code", (value) => (/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(value.trim()) ? "" : "Enter 11 characters, like HDFC0001234")],
    ["bankName", "Bank", (value) => (value.trim() ? "" : "Enter the bank’s name")],
  ],
  upi: [["upiId", "UPI ID", (value) => (/^[\w.-]+@[\w.-]+$/.test(value.trim()) ? "" : "Enter a UPI ID, like name@bank")]],
  paypal: [["paypalEmail", "PayPal email", (value) => (/^\S+@\S+\.\S+$/.test(value.trim()) ? "" : "Enter an email address")]],
};
export const PAYOUT = { pending: ["Waiting for approval", "warn"], approved: ["Approved", "now"], processing: ["Being paid", "now"], completed: ["Paid", "ok"], rejected: ["Turned down", "bad"] };
export const EARNING = { pending: ["On hold", "idle"], available: ["Available", "ok"], processing: ["In a payout", "now"], paid: ["Paid", "ok"] };
