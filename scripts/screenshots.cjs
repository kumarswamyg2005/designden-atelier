/**
 * Screenshots every main screen as each role and reports console errors,
 * failed requests and horizontal overflow. Needs the app running and seeded.
 *
 *   node scripts/screenshots.cjs docs/screenshots/redesign/after [name-filter]
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("@playwright/test");

const [out = "docs/screenshots/redesign/after", filter = ""] = process.argv.slice(2);
const BASE = process.env.BASE_URL || "http://localhost:5173";
const SIZES = (process.env.SIZES || "375,768,1440").split(",").map(Number);
const PASSWORD = "Admin@123";
const order = (n) => String(200 + n).padStart(24, "0");

const SCREENS = {
  guest: { home: "/", shop: "/shop", product: "/shop/product/$PRODUCT", showcase: "/shop/3d-showcase", marketplace: "/marketplace", login: "/login", signup: "/signup", notfound: "/nope" },
  customer: {
    dashboard: "/customer/dashboard", studio: "/customer/design-studio", cart: "/customer/cart", checkout: "/customer/checkout",
    order: `/customer/order/${order(2)}`, tracking: `/customer/tracking/${order(4)}`, wishlist: "/customer/wishlist", security: "/security", help: "/help",
  },
  designer: { dashboard: "/designer/dashboard", order: `/designer/order/${order(1)}`, products: "/designer/products", earnings: "/designer/earnings" },
  manager: { dashboard: "/manager/dashboard", order: `/manager/order/${order(7)}`, pending: "/manager/pending", stock: "/manager/stock", designers: "/manager/designers" },
  delivery: { dashboard: "/delivery/dashboard", order: `/delivery/order/${order(4)}` },
  admin: {
    dashboard: "/admin/dashboard", orders: "/admin/orders", order: `/admin/order/${order(5)}`, products: "/admin/products",
    analytics: "/admin/analytics", designers: "/admin/designers", feedbacks: "/admin/feedbacks", managers: "/admin/pending-managers",
  },
};
const EMAIL = { customer: "customer", designer: "designer", manager: "manager", delivery: "delivery1", admin: "admin" };

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--enable-gpu"] });
  const problems = [];

  const jobs = Object.entries(SCREENS).flatMap(([role, screens]) => SIZES.map((width) => [role, screens, width]));
  const run = async ([role, screens, width]) => {
      const context = await browser.newContext({ reducedMotion: "reduce" });
      const page = await context.newPage();
      let where = role;
      const log = (kind, text) => problems.push(`${where}: ${kind} ${text}`);
      page.on("console", (m) => m.type() === "error" && log("console", m.text().slice(0, 200)));
      page.on("pageerror", (e) => log("pageerror", e.message.slice(0, 200)));
      page.on("response", (r) => r.status() >= 400 && log(r.status(), r.url()));

      await page.goto(BASE);
      if (role !== "guest") {
        const status = await page.evaluate(async ([email, password]) => {
          const { csrfToken } = await (await fetch("/api/csrf-token", { credentials: "include" })).json();
          const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrfToken };
          const login = await fetch("/api/auth/login", { method: "POST", credentials: "include", headers, body: JSON.stringify({ email, password }) });
          return login.status;
        }, [`${EMAIL[role]}@designden.com`, PASSWORD]);
        if (status !== 200) return log("login", status);
      }
      const product = await page.evaluate(async () => (await (await fetch("/api/shop/products")).json()).products.find((p) => p.name === "Heavyweight Hoodie")._id);
      if (role === "customer") {
        await page.evaluate(async (productId) => {
          const { csrfToken } = await (await fetch("/api/csrf-token", { credentials: "include" })).json();
          const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrfToken };
          const cart = await (await fetch("/api/customer/cart")).json();
          if (!cart.cart.items.length) await fetch("/api/customer/cart", { method: "POST", headers, body: JSON.stringify({ productId, quantity: 1, size: "M", color: "Black" }) });
        }, product);
      }

      for (const [name, url] of Object.entries(screens)) {
        if (filter && !new RegExp(filter).test(`${role}-${name}`)) continue;
        {
          where = `${role}-${name}@${width}`;
          await page.setViewportSize({ width, height: width < 500 ? 812 : 900 });
          await page.goto(BASE + url.replace("$PRODUCT", product), { waitUntil: "load" });
          await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
          // Wait for loading states to clear, then scroll once so reveal-on-scroll content is visible.
          await page.waitForFunction(() => !document.querySelector("[data-loading]"), null, { timeout: 15000 }).catch(() => log("still loading", ""));
          await page.evaluate(async () => {
            for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
            window.scrollTo(0, 0);
          });
          await page.waitForTimeout(700);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (overflow > 1) log("overflow", `${overflow}px`);
          await page.screenshot({ path: path.join(out, `${role}-${name}-${width}.jpg`), fullPage: name !== "studio", type: "jpeg", quality: 70 });
        }
      }
      await context.close();
  };
  await Promise.all(Array.from({ length: 3 }, async () => { while (jobs.length) await run(jobs.shift()); }));
  await browser.close();
  const unique = [...new Set(problems)];
  console.log(unique.length ? unique.join("\n") : "No console errors, failed requests or overflow.");
  process.exitCode = unique.length ? 1 : 0;
})();
