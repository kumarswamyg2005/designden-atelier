import { logIn, expect, picture, said, test } from "./helpers.cjs";

const NAME = "Browser test tee";

test("a custom order goes from the 3D studio to the customer's door", async ({ browser }) => {
  test.setTimeout(240000); // four people and some forty page loads
  const problems = [];
  const [customer, designer, manager, courier] = await Promise.all(["customer", "designer", "manager", "delivery1"].map((account) => logIn(browser, account, problems)));

  const onHold = async () => {
    await designer.goto("/designer/earnings");
    const value = designer.locator(".figures div", { hasText: "On hold" }).locator("dd");
    return Number((await value.innerText()).replace(/\D/g, ""));
  };
  const before = await onHold();

  await test.step("the customer designs a T-shirt in 3D and adds it to the cart", async () => {
    await customer.goto("/customer/design-studio");
    await expect(customer.getByRole("group", { name: "Turn the garment" })).toBeVisible({ timeout: 30000 });
    await customer.getByRole("radio", { name: "Silk" }).check();
    await customer.getByRole("radio", { name: "Bottle green" }).check();
    await customer.getByRole("radio", { name: "Dragon Graphic 2" }).check();
    await customer.getByLabel("Lettering").fill("Asha 26");
    await customer.getByRole("button", { name: "Side" }).click();
    await customer.getByRole("button", { name: "Add to cart" }).click();
    await said(customer, "Choose a size"); // refused until a size is chosen
    await customer.getByRole("radio", { name: "M", exact: true }).check();
    await customer.getByLabel("Name of this design").fill(NAME);
    await customer.getByRole("button", { name: "Add to cart" }).click();
    await expect(customer).toHaveURL(/\/customer\/cart/);
    await expect(customer.getByText(NAME)).toBeVisible();
    await expect(customer.locator(".line img")).toHaveAttribute("src", /^data:image\/jpeg/);
  });

  let orderUrl;
  await test.step("the customer checks out at the server's price", async () => {
    await customer.getByRole("link", { name: "Go to checkout" }).click();
    await customer.getByRole("radio", { name: /Match me with someone/ }).check();
    await customer.getByLabel("Street and house number").fill("7 Test Lane");
    await customer.getByLabel("Pincode").fill("560001");
    await customer.getByLabel("City").fill("Bengaluru");
    await customer.getByLabel("State").fill("Karnataka");
    await expect(customer.getByText("Payment is simulated.")).toBeVisible();
    await expect(customer.locator(".sum__total")).toContainText("₹3,522"); // (2400 silk + 500 fee) × 1.18 + 100
    await customer.getByRole("button", { name: "Place order" }).click();
    await expect(customer).toHaveURL(/\/customer\/order\/[a-f\d]{24}$/);
    await expect(customer.getByText("Thank you, your order is in.")).toBeVisible();
    orderUrl = new URL(customer.url()).pathname.replace("/customer", "");
  });

  await test.step("the manager gives it to a designer, who accepts", async () => {
    await manager.goto("/manager/pending");
    await manager.getByRole("link", { name: NAME }).click();
    const option = manager.getByRole("option", { name: /Lead Designer/ });
    await manager.getByLabel("Designer").selectOption(await option.getAttribute("value"));
    await manager.getByRole("button", { name: "Assign designer" }).click();
    await said(manager, "Designer assigned");

    await designer.goto("/designer/dashboard");
    await designer.getByRole("link", { name: NAME }).click();
    await expect(designer.getByText("“Asha 26”")).toBeVisible();
    await designer.getByRole("button", { name: "Accept order" }).click();
    await expect(designer.getByRole("heading", { name: "Work on the design" })).toBeVisible();
  });

  await test.step("they talk, and the designer sends a first version", async () => {
    await customer.reload();
    await customer.getByLabel("Your message").fill("Please keep the lettering small.");
    await customer.getByRole("button", { name: "Send", exact: true }).click();
    await said(customer, "Please keep the lettering small.");
    await designer.reload();
    await expect(designer.getByText("Please keep the lettering small.")).toBeVisible();
    // Saving progress must keep the files and the note already on the page
    await designer.getByLabel("Design files").setInputFiles(picture("first.png"));
    await expect(designer.getByRole("link", { name: "first.png" })).toBeVisible();
    await designer.getByLabel("Note to the customer").fill("Small letters, as you asked.");
    await designer.getByLabel("How far along is the design?").fill("40");
    await designer.getByRole("button", { name: "Save progress" }).click();
    await said(designer, "Progress saved");
    await expect(designer.getByRole("button", { name: "Save progress" })).toBeDisabled();
    await expect(designer.getByRole("link", { name: "first.png" })).toBeVisible();
    await expect(designer.getByLabel("Note to the customer")).toHaveValue("Small letters, as you asked.");
    await designer.getByRole("button", { name: "Send for approval" }).click();
    await expect(designer.getByRole("heading", { name: "With the customer" })).toBeVisible();
  });

  await test.step("the customer asks for a change, then approves the second version", async () => {
    await customer.reload();
    await customer.getByRole("button", { name: "Ask for changes" }).click();
    await customer.getByLabel("What should change?").fill("Move the dragon up a little.");
    await customer.getByRole("button", { name: "Ask for changes" }).click();
    await said(customer, "Your notes are with the designer");

    await designer.reload();
    await expect(designer.locator(".note").getByText("Move the dragon up a little.")).toBeVisible();
    await designer.getByLabel("Design files").setInputFiles(picture("second.png"));
    await designer.getByRole("button", { name: "Send for approval" }).click();
    await expect(designer.getByRole("heading", { name: "With the customer" })).toBeVisible();

    await customer.reload();
    await expect(customer.getByRole("link", { name: "second.png" })).toBeVisible();
    await customer.getByRole("button", { name: "Approve the design" }).click();
    await said(customer, "Design approved");
  });

  await test.step("the manager approves it and the designer makes it", async () => {
    await designer.reload();
    await designer.getByRole("button", { name: "Send to the manager" }).click();
    await said(designer, "Sent to the manager");
    await manager.reload();
    await manager.getByRole("button", { name: "Approve the design" }).click();
    await manager.getByRole("button", { name: "Start production" }).click();
    await said(manager, "Production started");

    await designer.reload();
    await designer.getByLabel("Stage").selectOption("stitching");
    await designer.getByRole("button", { name: "Add stage" }).click();
    await said(designer, "Stitched: added to the order");
    await customer.reload();
    await expect(customer.getByRole("heading", { name: "In the workroom" })).toBeVisible();
    await designer.getByRole("button", { name: "Finish production" }).click();
    await said(designer, "Production finished");
  });

  await test.step("a courier delivers it against the customer's code", async () => {
    await manager.reload();
    const option = manager.getByRole("option", { name: "Delivery Partner 1" });
    await manager.getByLabel("Courier").selectOption(await option.getAttribute("value"));
    await manager.getByRole("button", { name: "Assign courier" }).click();
    await said(manager, "Courier assigned");

    await courier.goto("/delivery/dashboard");
    await courier.getByRole("link", { name: NAME }).click();
    await courier.getByRole("button", { name: "I have picked it up" }).click();
    await courier.getByRole("button", { name: "Start the delivery" }).click();
    await expect(courier.getByRole("heading", { name: "Hand it over" })).toBeVisible();

    await customer.reload();
    const code = await customer.locator(".code").innerText();
    expect(code).toMatch(/^\d{4}$/);
    // The courier never receives the code, only the customer does
    expect(await courier.evaluate((path) => fetch(`/delivery${path}`).then((response) => response.text()), orderUrl)).not.toContain(`"${code}"`);
    await courier.getByLabel("Code from the customer").fill(code);
    await courier.getByRole("button", { name: "Confirm delivery" }).click();
    await expect(courier.getByRole("heading", { name: "Delivered" })).toBeVisible();
  });

  await test.step("everyone sees it delivered, and the designer has earned the fee", async () => {
    await customer.reload();
    await expect(customer.locator(".stitch li").last()).toHaveAttribute("data-state", "done");
    await customer.getByRole("radio", { name: "5 out of 5" }).check();
    await customer.getByLabel("Your comment").fill("Fits perfectly.");
    await customer.getByRole("button", { name: "Send feedback" }).click();
    await expect(customer.getByText("Thank you for telling us how it went.")).toBeVisible();
    expect(await onHold()).toBe(before + 500);
    const admin = await logIn(browser, "admin", problems);
    await admin.goto("/admin/feedbacks");
    await expect(admin.getByText("Fits perfectly.").first()).toBeVisible();
  });

  expect(problems).toEqual([]);
});
