"use strict";
// Optional Redis cache. Without REDIS_URL or REDIS_HOST every call is a no-op and the app reads from MongoDB.
const Redis = require("ioredis");

let client = null;
let available = false;

async function connectRedis() {
  const { REDIS_URL, REDIS_HOST, REDIS_PORT, REDIS_PASSWORD } = process.env;
  if (!REDIS_URL && !REDIS_HOST) {
    console.log("Redis not configured, caching is off");
    return;
  }
  client = REDIS_URL
    ? new Redis(REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 8000 }) // rediss:// turns TLS on
    : new Redis({
        host: REDIS_HOST,
        port: parseInt(REDIS_PORT, 10) || 6379,
        password: REDIS_PASSWORD || undefined,
        maxRetriesPerRequest: 1,
        connectTimeout: 5000,
      });
  client.on("ready", () => { available = true; }); // also after a reconnect
  client.on("error", (error) => {
    if (available) console.warn("Redis unavailable:", error.message);
    available = false;
  });
  try {
    await client.ping();
    available = true;
    console.log("Redis connected");
  } catch (error) {
    console.warn("Redis unavailable, continuing without it:", error.message);
  }
}

const disconnectRedis = () => client?.disconnect();
const cacheAvailable = () => available;

async function cacheGet(key) {
  if (!available) return null;
  try {
    return JSON.parse(await client.get(key));
  } catch {
    return null;
  }
}

async function cacheSet(key, value, ttlSeconds) {
  if (!available) return;
  try {
    await client.setex(key, ttlSeconds, JSON.stringify(value));
  } catch { /* a missed cache write costs one database read */ }
}

async function cacheDel(pattern) {
  if (!available) return;
  try {
    const keys = await client.keys(pattern);
    if (keys.length) await client.del(...keys);
  } catch (error) {
    console.warn("Cache not cleared:", pattern, error.message);
  }
}

/** Call after any change to a product or its stock. */
const clearProducts = () => cacheDel("products:*");
/** Call after any change to a designer's profile, availability or approval. */
const clearDesigners = () => cacheDel("marketplace:designers:*");

/** Answer from the cache, or run `load` and remember its result. */
async function cached(res, key, ttlSeconds, load) {
  res.set("X-Cache-Key", encodeURIComponent(key));
  const hit = await cacheGet(key);
  if (hit) return res.set("X-Cache", "HIT").json(hit);
  const result = await load();
  await cacheSet(key, result, ttlSeconds);
  res.set({ "X-Cache": "MISS", "X-Cache-TTL": String(ttlSeconds) }).json(result);
}

module.exports = { connectRedis, disconnectRedis, cacheAvailable, cacheGet, cacheSet, cached, clearProducts, clearDesigners };
