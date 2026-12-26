"use strict";
// Pictures, files and colours sent by one person are opened by another, so only our own files and embedded
// pictures are taken: never a link to another site, a script, or CSS.
const { setup, as, makeOrder } = require("./helpers.cjs");

setup();

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const BAD = [
  "https://example.com/a.png", "//example.com/a.png", "javascript:alert(1)", "/images/../customer/dashboard", "/images/%2e%2e/customer/dashboard", "/images/.%2E/x", "/admin/dashboard",
  "data:image/svg+xml;base64,PHN2Zz4=", "data:text/html;base64,PGI+", 'data:image/png;base64,AA" onerror="x',
];

test("a design takes embedded pictures and plain colours only", async () => {
  const customer = await as("customer");
  const save = (extra) => customer.post("/customer/save-design", { name: "d", category: "T-Shirt", fabric: "Cotton", ...extra });
  expect((await save({ color: "#2f5D8c", customImage: PNG, previewImage: "data:image/jpeg;base64,AAAA" })).status).toBe(200);
  expect((await save({ customImage: "", previewImage: null })).status).toBe(200);
  for (const url of BAD) {
    expect([url, (await save({ customImage: url })).status]).toEqual([url, 400]);
    expect([url, (await save({ previewImage: url })).status]).toEqual([url, 400]);
  }
  for (const color of ["url(https://example.com/a.png)", "red;background:url(//x)", "#12"]) {
    expect([color, (await save({ color })).status]).toEqual([color, 400]);
  }
});

test("design files are embedded pictures or PDFs, or files on this server", async () => {
  const [customer, designer] = [await as("customer"), await as("designer")];
  const { _id: id } = await makeOrder(customer.id, { designerId: designer.id, status: "design_in_progress", designProgress: 100 });
  const send = (url) => designer.post(`/designer/api/order/${id}/submit-design`, { designFiles: [{ url, name: "a", type: "image/png" }] });
  for (const url of BAD) expect([url, (await send(url)).status]).toEqual([url, 400]);
  expect((await send("data:application/pdf;base64,JVBERi0=")).status).toBe(200);
  // The type comes from the file itself, not from what the browser claims
  expect((await customer.get(`/customer/order/${id}`)).body.order.designFiles[0].type).toBe("application/pdf");
});

test("portfolio pictures follow the same rule", async () => {
  const designer = await as("designer");
  const add = (graphic) => designer.post("/designer/products", { name: "Tee", category: "T-Shirt", basePrice: 100, graphic });
  for (const url of BAD) expect([url, (await add(url)).status]).toEqual([url, 400]);
  const { body } = await add("/images/graphics/dragon_7.jpg");
  expect(body.success).toBe(true);
  expect((await designer.put(`/api/designer/portfolio/${body.portfolio._id}`, { graphic: BAD[0] })).status).toBe(400);
});
