const crypto = require("crypto");
const { expect, test: base } = require("@playwright/test");

// Always this local database: the test server erases it at the start
const DATABASE = "mongodb://127.0.0.1:27017/designden_e2e";
const PASSWORD = "Admin@123";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const picture = (name) => ({ name, mimeType: "image/png", buffer: PNG });

const open = [];
/** Closes every visitor's browser after each test. Left open, their pages keep polling and slow down the rest. */
const test = base.extend({
  tidy: [async ({}, use) => { // eslint-disable-line no-empty-pattern -- Playwright reads the fixture names from here
    await use();
    await Promise.all(open.splice(0).map((context) => context.close()));
  }, { auto: true }],
});

/** A new visitor in a browser of their own. Console errors and failed requests are added to `problems`. */
const visit = async (browser, name, problems, options = {}) => {
  // An address each, so that one visitor's rate limits never affect another's
  const address = `10.${[...crypto.randomBytes(3)].join(".")}`;
  const context = await browser.newContext({ reducedMotion: "reduce", extraHTTPHeaders: { "X-Forwarded-For": address }, ...options });
  open.push(context);
  const page = await context.newPage();
  page.on("console", (message) => message.type() === "error" && problems.push(`${name} at ${page.url()}: ${message.text()}`));
  page.on("pageerror", (error) => problems.push(`${name} at ${page.url()}: ${error.message}`));
  return page;
};

/** Fill in the login form. Give a seeded account's name, or a whole email address. */
const fillLogin = async (page, account, password = PASSWORD) => {
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(account.includes("@") ? account : `${account}@designden.com`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
};

const logIn = async (browser, account, problems, options) => {
  const page = await visit(browser, account, problems, options);
  await fillLogin(page, account);
  await expect(page).not.toHaveURL(/login/);
  return page;
};

/** The words are on the page where a person can see them. */
const said = (page, text) => expect(page.getByText(text, { exact: true }).filter({ visible: true }).first()).toBeVisible();

module.exports = { expect, test, DATABASE, PASSWORD, picture, visit, fillLogin, logIn, said };
