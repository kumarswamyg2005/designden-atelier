import { expect, said, visit, logIn, test } from "./helpers.cjs";

const problems = [];
test.beforeEach(() => { problems.length = 0; });
test.afterEach(() => { expect(problems).toEqual([]); });

const signUp = async (page, who) => {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(who);
  await page.getByLabel("Username").fill(who.toLowerCase().replace(/ /g, "."));
  await page.getByLabel("Email").fill(`${who.toLowerCase().replace(/ /g, ".")}@test.local`);
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("Password", { exact: true }).fill("Admin@123");
  await page.getByLabel("Password again").fill("Admin@123");
  await page.getByRole("button", { name: "Create account" }).click();
};

/** The note is on the screen, whole, and does not hide what it talks about. */
const pointsAt = async (page, title, target) => {
  const note = page.getByRole("dialog", { name: title });
  await expect(note).toBeVisible();
  const { width, height } = page.viewportSize();
  await expect(async () => {
    const [n, t] = [await note.boundingBox(), await page.locator(target).first().boundingBox()];
    expect([n.x >= 0, n.y >= 0, n.x + n.width <= width, n.y + n.height <= height]).toEqual([true, true, true, true]);
    const [middleX, middleY] = [t.x + t.width / 2, t.y + Math.min(t.height, 120) / 2];
    expect(middleY > 0 && middleY < height).toBe(true);
    expect(middleX > n.x && middleX < n.x + n.width && middleY > n.y && middleY < n.y + n.height).toBe(false);
  }).toPass({ timeout: 5000 });
  return note;
};

for (const [name, viewport, reducedMotion] of [["a laptop", { width: 1440, height: 900 }, "no-preference"], ["a tablet", { width: 768, height: 1024 }, "reduce"], ["a phone", { width: 375, height: 740 }, "no-preference"]]) {
  test(`a new customer is shown round on ${name}, once`, async ({ browser }) => {
    const page = await visit(browser, "new customer", problems, { viewport, reducedMotion });
    await signUp(page, `Tara ${name.split(" ")[1]}`);
    await page.getByRole("dialog", { name: "Your first fitting" }).getByRole("button", { name: "Start the fitting" }).click();
    await expect(page).toHaveURL(/design-studio/);
    const next = page.getByRole("button", { name: "Next" });

    await pointsAt(page, "This is your garment", ".studio__stand");
    await next.click();
    const colour = await pointsAt(page, "Pick a colour", "fieldset:has([name=color])");
    await page.locator("[name=color]").nth(2).click();
    await expect(colour).toContainText("The cloth changes as you choose.");
    await next.click();
    await pointsAt(page, "Add your own words", ".field:has([name=customText])");
    await page.getByLabel("Lettering").fill("Tara");
    await next.click();
    await pointsAt(page, "The price, and what comes next", ".studio__total");
    await next.click();
    await expect(page).toHaveURL(/marketplace/);
    await pointsAt(page, "A designer refines it", ".makers > li");
    await page.getByRole("button", { name: "Back" }).click();
    await pointsAt(page, "The price, and what comes next", ".studio__total");
    await expect(page.getByLabel("Lettering")).toHaveValue("Tara"); // the design is kept
    await next.click();
    await pointsAt(page, "A designer refines it", ".makers > li");
    await next.click();
    await page.getByRole("dialog", { name: "After you order" }).getByRole("button", { name: "Go to my design" }).click();
    await expect(page).toHaveURL(/design-studio/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

    await page.goto("/customer/dashboard");
    await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test("the tutorial can be left at any point and taken again", async ({ browser }) => {
  const page = await visit(browser, "new customer", problems);
  await signUp(page, "Uma Leaves");
  await page.getByRole("button", { name: "Not now" }).click();
  await said(page, "The tutorial is in your account menu whenever you want it.");
  await page.reload();
  await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const again = async (open) => {
    await open();
    await page.getByRole("button", { name: "Start the fitting" }).click();
    await expect(page.getByRole("dialog", { name: "This is your garment" })).toBeVisible();
  };
  await again(async () => {
    await page.goto("/help");
    await page.getByRole("button", { name: "Tutorial" }).click();
  });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await again(async () => {
    await page.goto("/customer/dashboard");
    await page.getByRole("button", { name: "Show me how it works" }).click();
  });
  await page.keyboard.press("Escape");
  await again(async () => {
    await page.goto("/shop"); // from any page
    await page.getByRole("button", { name: "Your account" }).click();
    await page.getByRole("button", { name: "Tutorial" }).click();
  });
  await page.getByRole("link", { name: "Shop", exact: true }).first().click(); // walking off ends it too
  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a customer who was cut off carries on from the same stop", async ({ browser }) => {
  const page = await visit(browser, "new customer", problems);
  await signUp(page, "Veda Returns");
  await page.getByRole("button", { name: "Start the fitting" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("dialog", { name: "Pick a colour" })).toBeVisible();
  await page.reload(); // on the page itself it goes straight on
  await expect(page.getByRole("dialog", { name: "Pick a colour" })).toBeVisible();

  const later = await page.context().newPage(); // the browser was closed and opened again
  await page.close();
  await later.goto("/customer/dashboard");
  await expect(later.getByRole("dialog")).toContainText("Welcome back, Veda");
  await expect(later.getByRole("dialog")).toContainText("Pick a colour");
  await later.getByRole("button", { name: "Carry on" }).click();
  await expect(later.getByRole("dialog", { name: "Pick a colour" })).toBeVisible();
  await later.getByRole("button", { name: "Close the tutorial" }).click();
  await later.goto("/customer/dashboard");
  await expect(later.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  await expect(later.getByRole("dialog")).toHaveCount(0); // closed on purpose, so it stays closed
});

test("nobody else is offered the tour", async ({ browser }) => {
  const customer = await logIn(browser, "customer", problems);
  await expect(customer.getByRole("heading", { level: 1 })).toContainText("Hello");
  await expect(customer.getByRole("dialog")).toHaveCount(0);
  const manager = await logIn(browser, "manager", problems);
  await manager.goto("/help");
  await expect(manager.getByRole("heading", { name: "Help" })).toBeVisible();
  await expect(manager.getByRole("button", { name: "Tutorial" })).toHaveCount(0);
});
