import mongoose from "mongoose";
import { DATABASE, expect, fillLogin, logIn, picture, said, visit, test } from "./helpers.cjs";

let db;
test.beforeAll(async () => { db = (await mongoose.createConnection(DATABASE).asPromise()).db; });

const problems = [];
test.beforeEach(() => { problems.length = 0; });
test.afterEach(() => { expect(problems).toEqual([]); });

const signUp = async (page, who, role) => {
  await page.goto("/signup");
  if (role) await page.getByRole("radio", { name: role }).check();
  await page.getByLabel("Full name").fill(who);
  await page.getByLabel("Username").fill(who.toLowerCase().replace(/ /g, "."));
  await page.getByLabel("Email").fill(`${who.toLowerCase().replace(/ /g, ".")}@test.local`);
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("Password", { exact: true }).fill("Admin@123");
  await page.getByLabel("Password again").fill("Admin@123");
};

test("a guest signs up on the way to buying, and cancelling puts the piece back in stock", async ({ browser }) => {
  const page = await visit(browser, "shopper", problems);
  const stock = async () => (await db.collection("products").findOne({ name: "Olive Work Shirt" })).stockQuantity;
  const before = await stock();
  await page.goto("/shop");
  await page.getByRole("link", { name: "Olive Work Shirt" }).first().click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await said(page, "Choose a size first");
  await page.getByRole("radio", { name: "M", exact: true }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page).toHaveURL(/login/);
  const product = await db.collection("products").findOne({ name: "Olive Work Shirt" });

  await page.getByRole("main").getByRole("link", { name: "Create an account" }).click();
  await signUp(page, "Meera Shopper");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/customer\/dashboard|\/shop\/product\//);

  await page.goto(`/shop/product/${product._id}`);
  await page.getByRole("radio", { name: "M", exact: true }).check();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await said(page, "Olive Work Shirt added to your cart");
  await page.getByRole("link", { name: "Cart, 1 item" }).click();
  await page.getByRole("button", { name: /more/i }).click();
  await expect(page.getByRole("link", { name: "Cart, 2 items" })).toBeVisible();
  await page.getByRole("link", { name: "Go to checkout" }).click();
  await page.getByRole("button", { name: "Place order" }).click();
  await said(page, "Enter the street and house number");
  await page.getByLabel("Street and house number").fill("1 Test Road");
  await page.getByLabel("Pincode").fill("560001");
  await page.getByLabel("City").fill("Bengaluru");
  await page.getByLabel("State").fill("Karnataka");
  await page.getByRole("button", { name: "Place order" }).click();
  await said(page, "We have your order");
  expect(await stock()).toBe(before - 2);

  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel order" }).click();
  await said(page, "This order was cancelled");
  expect(await stock()).toBe(before);

  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
});

test("a new designer and a new courier can log in only once an admin approves them", async ({ browser }) => {
  const designer = await visit(browser, "new designer", problems);
  await signUp(designer, "Nila Designer", /designer/i);
  await designer.getByLabel("About you").fill("I draw bold prints for hoodies and T-shirts, and I answer every message within a day.");
  await designer.getByRole("checkbox").first().check();
  await designer.getByLabel("Years of experience").fill("4");
  await designer.getByLabel("Add pictures").setInputFiles(picture("river-print.png"));
  await expect(designer.getByLabel("Title of picture 1")).toHaveValue("river print");
  await designer.getByRole("button", { name: "Create account" }).click();
  await expect(designer.getByRole("heading", { name: "Your account is waiting for approval" })).toBeVisible();

  const courier = await visit(browser, "new courier", problems);
  await signUp(courier, "Ravi Courier", /courier|deliver/i);
  await courier.getByRole("button", { name: "Create account" }).click();
  await expect(courier.getByRole("heading", { name: "Your account is waiting for approval" })).toBeVisible();

  const refused = [];
  const early = await visit(browser, "early", refused); // the refusal itself is a 403 in the console
  await fillLogin(early, "ravi.courier@test.local");
  await expect(early.getByRole("alert")).toContainText(/approv/i);

  const admin = await logIn(browser, "admin", problems);
  await admin.goto("/admin/pending-managers");
  await admin.getByRole("row", { name: /Ravi Courier/ }).getByRole("button", { name: "Approve" }).click();
  await said(admin, "Ravi Courier can now log in");
  await admin.goto("/admin/designers");
  await admin.getByRole("row", { name: /Nila Designer/ }).getByRole("button", { name: "Approve" }).click();
  await said(admin, "Nila Designer can now take orders");
  await admin.getByRole("button", { name: "Nila Designer" }).click();
  await expect(admin.getByRole("dialog").getByText("I draw bold prints").first()).toBeVisible();

  await fillLogin(courier, "ravi.courier@test.local");
  await expect(courier).toHaveURL(/\/delivery\/dashboard/);
  await fillLogin(designer, "nila.designer@test.local");
  await expect(designer).toHaveURL(/\/designer\/dashboard/);
  await designer.goto("/marketplace");
  const guest = await visit(browser, "guest", problems);
  await guest.goto("/marketplace");
  await expect(guest.getByText("Nila Designer")).toBeVisible();
});

test("a manager adds, restocks and deletes a product", async ({ browser }) => {
  const manager = await logIn(browser, "manager", problems);
  await manager.goto("/manager/stock");
  await manager.getByRole("button", { name: "Add a product" }).click();
  await manager.getByLabel("Choose a photo").setInputFiles(picture("vest.png"));
  await manager.getByLabel("Name").fill("Test Vest");
  await manager.getByLabel("Price, in rupees").fill("799");
  await manager.getByLabel("Pieces in stock").fill("3");
  await manager.getByLabel("Colours").fill("Black, White");
  await manager.getByRole("dialog").getByRole("button", { name: "Add product" }).click();
  await said(manager, "Test Vest is in the shop");
  const row = manager.getByRole("row", { name: /Test Vest/ });
  await expect(row).toContainText("Running low");
  await row.getByLabel("Test Vest in stock").fill("40");
  await row.getByRole("button", { name: "Save" }).click();
  await said(manager, "Test Vest: 40 in stock");
  await expect(row).toContainText("In stock");
  const guest = await visit(browser, "guest", problems);
  await guest.goto("/shop");
  await expect(guest.getByRole("link", { name: "Test Vest" }).first()).toBeVisible();
  await row.getByRole("button", { name: "Delete" }).click();
  await manager.getByRole("button", { name: "Delete product" }).click();
  await said(manager, "Product deleted");
  await expect(row).toHaveCount(0);
});

test("a designer edits their portfolio and profile, and is paid out", async ({ browser }) => {
  const designer = await logIn(browser, "designer", problems);
  await designer.goto("/designer/products");
  await designer.getByRole("button", { name: "Add a piece" }).click();
  await designer.getByLabel("Choose a picture").setInputFiles(picture("kite.png"));
  await designer.getByRole("dialog").getByLabel("Name").fill("Kite tee");
  await designer.getByRole("button", { name: "Save piece" }).click();
  await said(designer, "Piece saved");
  const piece = designer.getByRole("article").filter({ hasText: "Kite tee" });
  await piece.getByRole("button", { name: "Hide" }).click();
  await said(designer, "Hidden from customers");
  await piece.getByRole("button", { name: "Delete" }).click();
  await designer.getByRole("button", { name: "Delete piece" }).click();
  await said(designer, "Piece deleted");
  await designer.getByLabel("Days you usually need").fill("9");
  await designer.getByRole("button", { name: "Save profile" }).click();
  await said(designer, "Profile saved");

  // A fee that has passed its holding time
  const { _id: designerId } = await db.collection("users").findOne({ email: "designer@designden.com" });
  await db.collection("designerearnings").insertOne({ designerId, orderId: new mongoose.Types.ObjectId(), orderAmount: 2000, designerEarning: 2000, platformCommission: 0, status: "available", availableDate: new Date(), createdAt: new Date() });
  await designer.goto("/designer/earnings");
  await designer.getByRole("button", { name: "Request a payout" }).click();
  const form = designer.getByRole("dialog");
  await form.getByLabel("Pay me by").selectOption("upi");
  await form.getByLabel(/UPI/).last().fill("nila@upi");
  await form.getByRole("button", { name: "Request payout" }).click();
  await said(designer, "Payout requested");

  const admin = await logIn(browser, "admin", problems);
  await admin.goto("/admin/designers");
  const row = admin.getByRole("row", { name: /nila@upi/ });
  await row.getByRole("button", { name: "Approve" }).click();
  await said(admin, "Payout approved");
  await row.getByRole("button", { name: "Mark as paid" }).click();
  await said(admin, "Marked as paid");
  await designer.reload();
  await expect(designer.locator(".figures")).toContainText("Paid so far₹2,000");
});

test("a customer keeps addresses, a wishlist, and turns login codes on", async ({ browser }) => {
  const page = await visit(browser, "account", problems);
  await signUp(page, "Asha Account");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/customer\/dashboard/);
  await page.goto("/shop");
  await page.getByRole("main").getByRole("article").first().getByRole("link").first().click();
  await page.getByRole("button", { name: "Save to wishlist" }).click();
  await said(page, "Saved to your wishlist");
  await page.goto("/customer/wishlist");
  await page.getByRole("button", { name: "Remove" }).click();
  await said(page, "Nothing saved yet");

  await page.goto("/security");
  await page.getByRole("button", { name: "Add an address" }).click();
  await page.getByLabel("Street and house number").fill("9 Lake View");
  await page.getByLabel("City").fill("Mysuru");
  await page.getByLabel("State").fill("Karnataka");
  await page.getByLabel("Pincode").fill("57000");
  await page.getByRole("button", { name: "Save address" }).click();
  await said(page, "Enter a 6-digit pincode");
  await page.getByLabel("Pincode").fill("570001");
  await page.getByRole("button", { name: "Save address" }).click();
  await said(page, "Address saved");
  await page.getByRole("button", { name: "Edit" }).click();
  await page.keyboard.press("Escape"); // the dialog closes by keyboard
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete address" }).click();
  await said(page, "Address deleted");

  const email = "asha.account@test.local";
  const code = async () => (await db.collection("otpcodes").findOne({ email })).code;
  await page.getByRole("button", { name: "Turn login codes on" }).click();
  await expect(page.getByLabel(/^Code sent to/)).toBeVisible();
  await page.getByLabel(/^Code sent to/).fill(await code());
  await page.getByRole("button", { name: "Turn login codes on" }).click();
  await said(page, "Login codes are on");

  const again = await visit(browser, "second login", problems);
  await fillLogin(again, email);
  await expect(again.getByLabel("Code from the email")).toBeVisible();
  await again.getByLabel("Code from the email").fill(await code());
  await again.getByRole("button", { name: "Log in" }).click();
  await expect(again).toHaveURL(/customer\/dashboard/);
  await again.goto("/security");
  await again.getByLabel("Your password").fill("Admin@123");
  await again.getByRole("button", { name: "Turn login codes off" }).click();
  await said(again, "Login codes are off");
});

test("the studio offers another try when a 3D model does not load", async ({ browser }) => {
  const seen = []; // the failed download is reported in the console
  const page = await visit(browser, "studio", seen);
  await page.route("**/models/**", (route) => route.abort());
  await page.goto("/customer/design-studio");
  const again = page.getByRole("button", { name: /try again/i });
  await expect(again).toBeVisible();
  await page.unroute("**/models/**");
  await again.click();
  await expect(page.getByRole("group", { name: "Turn the garment" })).toBeVisible({ timeout: 30000 });
});

test("a guest's changes in the studio survive a refresh and logging in", async ({ browser }) => {
  const page = await visit(browser, "studio guest", problems);
  await page.goto("/customer/design-studio?category=Hoodie&color=%23314B6B");
  await expect(page.getByRole("radio", { name: "Hoodie" })).toBeChecked();
  await page.getByRole("radio", { name: "Dress" }).check();
  await page.getByRole("radio", { name: "Madder red" }).check();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Dress" })).toBeChecked();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page).toHaveURL(/login/);
  await page.getByLabel("Email or username").fill("customer");
  await page.getByLabel("Password").fill("Admin@123");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/design-studio/);
  await expect(page.getByRole("radio", { name: "Dress" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Madder red" })).toBeChecked();
});

test("nothing typed is lost when a file picker is closed or a refresh fails", async ({ browser }) => {
  const manager = await logIn(browser, "manager", problems);
  await manager.goto("/manager/stock");
  await manager.getByRole("button", { name: "Add a product" }).click();
  await manager.getByRole("dialog").getByLabel("Name").fill("Half-typed coat");
  await manager.getByLabel("Choose a photo").dispatchEvent("cancel"); // what a closed file picker sends
  await expect(manager.getByRole("dialog").getByLabel("Name")).toHaveValue("Half-typed coat");

  const seen = []; // the failed refresh is reported in the console
  const customer = await visit(browser, "customer", seen);
  await customer.clock.install();
  await fillLogin(customer, "customer");
  await expect(customer).toHaveURL(/dashboard/);
  await customer.goto(`/customer/order/${"201".padStart(24, "0")}`);
  await customer.getByLabel("Your message").fill("Could the sleeves be shorter?");
  let failed = 0;
  await customer.route("**/customer/order/**", (route) => { failed += 1; return route.abort(); });
  await customer.clock.runFor(35000);
  await expect.poll(() => failed).toBeGreaterThan(0);
  await expect(customer.getByLabel("Your message")).toHaveValue("Could the sleeves be shorter?");
});

test("artwork can go on the back or round the whole garment, and stays that way", async ({ browser }) => {
  const page = await logIn(browser, "customer", problems);
  await page.goto("/customer/design-studio?category=T-Shirt&color=%23F2EFE8");
  await expect(page.locator(".stand[data-phase=ready]")).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("group", { name: "Where the artwork goes" })).toHaveCount(0); // nothing to place yet
  const turnedTo = (name) => expect(page.locator(".stand__views").getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("radio", { name: "Dragon Graphic 2" }).check();
  const place = page.getByRole("group", { name: "Where the artwork goes" });
  await place.getByRole("radio", { name: "Back" }).check();
  await turnedTo("Back"); // the garment turns, so that the choice can be seen
  await place.getByRole("radio", { name: "All over" }).check();
  await turnedTo("Front");
  await page.reload();
  await expect(place.getByRole("radio", { name: "All over" })).toBeChecked();
  await page.getByRole("radio", { name: "M", exact: true }).check();
  await page.getByLabel("Name of this design").fill("Dragon all round");
  await page.getByRole("button", { name: "Save for later" }).click();
  await expect(page).toHaveURL(/wishlist/);
  const { placement, previewImage } = await db.collection("designs").findOne({ name: "Dragon all round" });
  expect(placement).toBe("All over");
  expect(previewImage).toMatch(/^data:image\/jpeg/);
});
