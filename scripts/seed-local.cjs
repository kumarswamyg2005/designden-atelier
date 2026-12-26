/**
 * Seeds a LOCAL database with one account per role, sample designers, a
 * product catalogue and demo orders at each stage. Safe to run again: it updates what it created before and
 * leaves everything else alone. Refuses to run against a remote host.
 *
 *   npm run seed
 */
const path = require("path");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

try {
  process.loadEnvFile(path.join(__dirname, "../.env"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const uri = process.env.MONGODB_URI || "mongodb://localhost:27017/designden";
const LOCAL = /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;

// Local demo password, documented in the README. Never used outside a local database.
const PASSWORD = "Admin@123";

const profile = (bio, specializations, experience, stats, priceRange, turnaroundDays, portfolio) => ({
  bio,
  specializations,
  experience,
  ...stats,
  isAvailable: true,
  availabilityStatus: "available",
  priceRange,
  turnaroundDays,
  designFee: 500,
  badges: [],
  portfolio: portfolio.map(([title, image]) => ({ title, image: `/images/${image}` })),
});

const users = [
  { email: "admin@designden.com", username: "admin", name: "System Admin", role: "admin" },
  { email: "manager@designden.com", username: "manager", name: "Production Manager", role: "manager" },
  { email: "customer@designden.com", username: "customer", name: "Regular Customer", role: "customer", contactNumber: "9876500001" },
  { email: "delivery1@designden.com", username: "delivery1", name: "Delivery Partner 1", role: "delivery", contactNumber: "9876500002" },
  {
    email: "designer@designden.com", username: "designer", name: "Lead Designer", role: "designer",
    designerProfile: profile(
      "Pattern cutter turned designer. Modern ethnic wear and fusion pieces in natural fabrics.",
      ["Ethnic Wear", "Fusion", "Casual"], 4,
      { rating: 4.6, totalRatings: 48, completedOrders: 112 }, { min: 500, max: 2000 }, 10,
      [["Kurthi in lilac cotton", "kurthi.jpeg"], ["Olive work shirt", "formal-shirt.jpg"]],
    ),
  },
  {
    email: "priya.designer@example.com", username: "priya_designer", name: "Priya Sharma", role: "designer",
    designerProfile: profile(
      "Eight years in ethnic wear and bridal. Traditional handwork on contemporary cuts.",
      ["Ethnic Wear", "Fusion", "Party Wear", "Bridal"], 8,
      { rating: 4.8, totalRatings: 156, completedOrders: 234 }, { min: 1500, max: 5000 }, 5,
      [["Embellished evening dress", "Designer dress.jpg"], ["Hand embroidery", "Custom Embroidery.jpg"]],
    ),
  },
  {
    email: "rahul.designer@example.com", username: "rahul_designer", name: "Rahul Verma", role: "designer",
    designerProfile: profile(
      "Streetwear, T-shirts and hoodies with bold graphics and relaxed fits.",
      ["T-Shirts", "Casual Wear", "Streetwear", "Hoodies"], 5,
      { rating: 4.5, totalRatings: 89, completedOrders: 145 }, { min: 800, max: 2500 }, 3,
      [["Heavyweight hoodie", "winter-hoodie.webp"], ["Printed tee", "women-tshirt.jpeg"]],
    ),
  },
  {
    email: "anita.designer@example.com", username: "anita_designer", name: "Anita Patel", role: "designer",
    designerProfile: profile(
      "Tailoring and formal wear. Known for precise fitting and clean finishing.",
      ["Formal Wear", "Business Attire", "Suits", "Dresses"], 12,
      { rating: 4.9, totalRatings: 203, completedOrders: 312 }, { min: 2000, max: 8000 }, 7,
      [["Fitted shirt", "formal-shirt.jpg"], ["Tipped polo", "tipped-polo.jpg"]],
    ),
  },
];

const S = ["S", "M", "L", "XL"];
const product = (name, category, gender, price, stockQuantity, image, description, extra = {}) => ({
  name, category, gender, price, stockQuantity, inStock: stockQuantity > 0,
  images: [`/images/${image}`], description, sizes: S, colors: ["Black"], patterns: ["Solid"],
  fabrics: ["Cotton"], featured: false, customizable: false, modelPath: "", ...extra,
});

const products = [
  product("Zip-neck Polo", "T-Shirt", "Men", 899, 42, "casual-tshirt.jpeg", "Black cotton pique polo with a short zip placket and a trim fit.", { featured: true, customizable: true, modelPath: "/models/tshirt_men.glb" }),
  product("Tipped Collar Polo", "T-Shirt", "Men", 999, 30, "tipped-polo.jpg", "Black polo with a white tipped collar and cuffs."),
  product("Striped Resort Polo", "T-Shirt", "Men", 1099, 24, "polo-shirt.webp", "Yellow and white striped polo in soft jersey.", { colors: ["Yellow"], patterns: ["Striped"], fabrics: ["Jersey"], featured: true }),
  product("Olive Work Shirt", "Shirt", "Men", 1499, 18, "formal-shirt.jpg", "Long-sleeved cotton twill shirt in deep olive.", { colors: ["Olive"], featured: true }),
  product("College Hoodie", "Hoodie", "Men", 1899, 26, "classic-hoodie.jpeg", "Bottle green fleece hoodie with a printed chest.", { colors: ["Green"], fabrics: ["Fleece"], customizable: true, modelPath: "/models/hoodie_men.glb" }),
  product("Heavyweight Hoodie", "Hoodie", "Men", 2199, 15, "winter-hoodie.webp", "Black brushed fleece hoodie with a double-layer hood.", { fabrics: ["Fleece"], featured: true, customizable: true, modelPath: "/models/hoodie_men.glb" }),
  product("Straight Indigo Jeans", "Jeans", "Men", 2299, 33, "denim-jeans.webp", "Mid-rise straight jeans in rinsed indigo denim.", { colors: ["Indigo"], fabrics: ["Denim"] }),
  product("Sky Hoodie", "Hoodie", "Women", 1799, 21, "women-hoodie.webp", "Pale blue hoodie with a relaxed shoulder.", { colors: ["Blue"], fabrics: ["Fleece"], featured: true, customizable: true, modelPath: "/models/hoodie_women.glb" }),
  product("Wide-leg Jeans", "Jeans", "Women", 2199, 19, "women-jeans.jpeg", "High-rise wide-leg jeans in light-wash denim.", { colors: ["Light Blue"], fabrics: ["Denim"] }),
  product("Portrait Tee", "T-Shirt", "Women", 799, 4, "women-tshirt.jpeg", "White cotton T-shirt with an illustrated front print.", { colors: ["White"], customizable: true, modelPath: "/models/tshirt_women.glb" }),
  product("Lilac Kurthi", "Kurthi", "Women", 1699, 12, "kurthi.jpeg", "Lilac cotton kurthi with matching trousers.", { colors: ["Lilac"], featured: true }),
  product("Beaded Evening Dress", "Dress", "Women", 4499, 0, "Designer dress.jpg", "Teal floor-length dress with a beaded bodice.", { colors: ["Teal"], fabrics: ["Silk"] }),
];

// One order per stage, so every dashboard has something to show. Fixed ids keep reseeding idempotent.
const oid = (n) => new mongoose.Types.ObjectId(String(n).padStart(24, "0"));
const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const STAGES = [
  "pending", "assigned_to_designer", "designer_accepted", "design_in_progress",
  "design_pending_customer_approval", "design_approved_by_customer", "design_ready",
  "design_approved", "in_production", "production_completed", "ready_for_pickup",
  "picked_up", "in_transit", "out_for_delivery", "delivered",
];
const designs = [
  { _id: oid(101), name: "Indigo studio tee", category: "T-Shirt", fabric: "Linen", color: "#314B6B", size: "M", graphic: "dragon_7.jpg", placement: "All over", customText: "" },
  { _id: oid(102), name: "Rust weekend hoodie", category: "Hoodie", fabric: "Cotton", color: "#A0553C", size: "L", graphic: "None", customText: "Est. 2026" },
];
const FABRIC_PRICE = { Linen: 1560, Cotton: 1200 };

async function seedOrders(connection) {
  const ids = Object.fromEntries(
    (await connection.collection("users").find({ email: { $in: users.map((u) => u.email) } }).toArray())
      .map((u) => [u.username, u._id]),
  );
  const tee = await connection.collection("products").findOne({ name: "Zip-neck Polo" });
  const shirt = await connection.collection("products").findOne({ name: "Olive Work Shirt" });

  const order = (n, status, design, extra = {}) => {
    const item = design
      ? { designId: design._id, productId: null, quantity: 1, size: design.size, color: design.color, price: FABRIC_PRICE[design.fabric] }
      : { productId: (n % 2 ? tee : shirt)._id, designId: null, quantity: 1, size: "M", color: "Black", price: (n % 2 ? tee : shirt).price };
    const designerFee = design ? 500 : 0;
    const subtotal = item.price + designerFee;
    const done = STAGES.slice(0, Math.max(STAGES.indexOf(status), 0) + 1).filter(
      (stage) => design || !/design|production/.test(stage),
    );
    return {
      _id: oid(200 + n), orderNumber: `DD-DEMO-${String(n).padStart(4, "0")}`, userId: ids.customer, items: [item],
      totalAmount: Math.round((subtotal * 1.18 + 100) * 100) / 100, designerFee, orderType: design ? "custom" : "shop", chatEnabled: Boolean(design),
      status, paymentMethod: "card", paymentStatus: "completed", managerId: ids.manager,
      ...(design && { designerId: ids.designer }),
      shippingAddress: { name: "Regular Customer", phone: "9876500001", street: "12 Residency Road", city: "Bengaluru", state: "Karnataka", zipCode: "560001", country: "India" },
      timeline: done.map((stage, i) => ({ status: stage, note: stage.replace(/_/g, " "), at: daysAgo(done.length - i) })),
      designProgress: 0, progressPercentage: 0, createdAt: daysAgo(done.length), updatedAt: new Date(), ...extra,
    };
  };
  const file = [{ url: "/images/graphics/dragon_7.jpg", name: "front-artwork.jpg", type: "image/jpeg", uploadedAt: daysAgo(1) }];
  const delivery = { deliveryPersonId: ids.delivery1, deliveryAssignedAt: daysAgo(1) };
  const orders = [
    order(1, "assigned_to_designer", designs[0]),
    order(2, "design_pending_customer_approval", designs[0], { designProgress: 100, designFiles: file }),
    order(3, "in_production", designs[1], { designProgress: 100, progressPercentage: 50, designFiles: file }),
    order(4, "out_for_delivery", designs[1], { designProgress: 100, progressPercentage: 100, designFiles: file, ...delivery, deliveryOTP: { code: "4821", generatedAt: daysAgo(0), verified: false } }),
    order(5, "delivered", null, { ...delivery, deliveredAt: daysAgo(0) }),
    order(6, "assigned_to_manager", null),
    order(7, "design_ready", designs[1], { designProgress: 100, designFiles: file, designApproval: { status: "pending", revisionCount: 0 } }),
    order(8, "ready_for_pickup", null, delivery),
  ];
  const replace = (name, docs) =>
    connection.collection(name).bulkWrite(
      docs.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })),
    );
  await replace("designs", designs.map((d) => ({ ...d, userId: ids.customer, designerId: ids.designer, gender: "Men", pattern: "Solid", basePrice: 1200, estimatedPrice: FABRIC_PRICE[d.fabric], sustainabilityScore: 75, inStock: true, createdAt: daysAgo(12) })));
  await replace("orders", orders);
}

async function seed(connection) {
  const password = await bcrypt.hash(PASSWORD, 10);
  const now = new Date();
  const upsert = (name, key, docs, defaults) =>
    connection.collection(name).bulkWrite(
      docs.map((doc) => ({
        updateOne: { filter: { [key]: doc[key] }, update: { $set: doc, $setOnInsert: defaults }, upsert: true },
      })),
    );

  await upsert(
    "users",
    "email",
    users.map((user) => ({ ...user, password, approved: true, twoFactorEnabled: false })),
    { addresses: [], createdAt: now },
  );
  await upsert("products", "name", products, { createdAt: now });
  await seedOrders(connection);
}

module.exports = { seed, users, products, PASSWORD };

if (require.main === module) {
  if (!LOCAL.test(uri)) {
    console.error("Refusing to seed: MONGODB_URI is not a local database.");
    process.exit(1);
  }
  mongoose
    .connect(uri)
    .then(() => seed(mongoose.connection))
    .then(() => {
      console.log(`Seeded ${users.length} users and ${products.length} products. Local password: ${PASSWORD}`);
      return mongoose.disconnect();
    })
    .catch((error) => {
      console.error("Seeding failed:", error.message);
      process.exit(1);
    });
}
