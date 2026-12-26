import { logIn, expect, visit, test } from "./helpers.cjs";

const order = (n) => String(200 + n).padStart(24, "0"); // the seeded demo orders
const SCREENS = {
  guest: ["/", "/shop", "/shop/3d-showcase", "/marketplace", "/login", "/signup", "/help", "/customer/design-studio", "/no-such-page"],
  customer: ["/customer/dashboard", "/customer/design-studio", "/customer/cart", `/customer/order/${order(2)}`, `/customer/track/${order(4)}`, "/customer/wishlist", "/security"],
  designer: ["/designer/dashboard", `/designer/order/${order(1)}`, "/designer/products", "/designer/earnings", "/security"],
  manager: ["/manager/dashboard", `/manager/order/${order(7)}`, "/manager/pending", "/manager/stock", "/manager/designers"],
  delivery1: ["/delivery/dashboard", `/delivery/order/${order(4)}`],
  admin: ["/admin/dashboard", "/admin/orders", `/admin/order/${order(5)}`, "/admin/products", "/admin/designers", "/admin/pending-managers", "/admin/feedbacks", "/admin/analytics"],
};

for (const [account, paths] of Object.entries(SCREENS)) {
  test(`every ${account} screen loads without errors and fits 375, 768 and 1440 px`, async ({ browser }) => {
    const problems = [];
    const page = await (account === "guest" ? visit(browser, account, problems) : logIn(browser, account, problems));
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("[data-loading]")).toHaveCount(0, { timeout: 30000 });
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page).toHaveURL((url) => url.pathname === path); // not sent elsewhere
      for (const width of [375, 768, 1440]) {
        await page.setViewportSize({ width, height: 850 });
        // Polled, because the layout takes a moment to follow a resize
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: `${path} overflows at ${width}px`, timeout: 3000 }).toBeLessThanOrEqual(0);
      }
      // Everything a person can operate has a name for a screen reader
      const unnamed = await page.evaluate(() => [...document.querySelectorAll("input:not([type=hidden]), select, textarea, button, a[href]")]
        .filter((element) => !(element.labels?.length || element.getAttribute("aria-label") || element.textContent.trim() || element.querySelector("img[alt]:not([alt=''])")))
        .map((element) => element.outerHTML.slice(0, 120)));
      problems.push(...unnamed.map((html) => `${path} has a control without a name: ${html}`));
    }
    expect(problems).toEqual([]);
  });
}

test("people cannot open the pages of another role", async ({ browser }) => {
  const problems = [];
  const guest = await visit(browser, "guest", problems);
  await guest.goto("/admin/dashboard");
  await expect(guest).toHaveURL(/\/login$/);
  const customer = await logIn(browser, "customer", problems);
  for (const path of ["/admin/dashboard", "/manager/stock", "/designer/earnings", "/delivery/dashboard"]) {
    await customer.goto(path);
    await expect(customer).toHaveURL(/\/customer\/dashboard$/);
  }
});
