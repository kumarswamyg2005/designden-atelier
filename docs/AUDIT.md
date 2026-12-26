# DesignDen audit

Audited on 26 December 2026 at commit `0a049ee`, by reading all of `server.cjs`, probing a local server, and
opening every main screen as each of the five roles. Line numbers refer to that commit.

Severity: **critical** = exploitable by anyone or loses money, **high** = breaks a role, an order or a security
control, **medium** = wrong behaviour with a workaround, **low** = tidiness.

"Confirmed" says how: *run* = reproduced on a local server, *code* = read in the source.

## Security

| # | Problem | Where | Severity | Confirmed |
|---|---------|-------|----------|-----------|
| S1 | Gmail address and app password hardcoded as fallbacks, and used to contact Gmail at startup | `server.cjs:132` | critical | code |
| S2 | Atlas database credentials committed in three files | `seed-atlas.cjs`, `seed-designers.cjs`, `src/components/playground-1.mongodb.js` | critical | code |
| S3 | Session secret has a hardcoded fallback | `server.cjs:1379` | critical | code |
| S4 | Anyone can sign up with `role: "admin"` and is approved automatically | `/api/auth/signup`, `/api/signup` | critical | run |
| S5 | `/api/order/:id/track` needs no login and returns address, phone, emails and the delivery OTP | `server.cjs:11403` | critical | run |
| S6 | Custom design prices come from the browser (`basePrice`, `estimatedPrice`) and are charged at checkout | `/customer/save-design`, checkout | critical | run |
| S7 | Checkout takes `paymentStatus` from the browser and defaults to `completed` | `server.cjs:8862` | critical | code |
| S8 | Login and 2FA responses return the code (`devCode`) in six places | auth routes | critical | code |
| S9 | A designer or manager awaiting approval gets a working session at signup | `/api/auth/signup` | critical | code |
| S10 | Couriers can read the delivery OTP from four endpoints and the server log | `/delivery/*` | high | code |
| S11 | Couriers can mark an order delivered with no OTP | `/delivery/order/:id/update-status` | high | code |
| S12 | Any designer or courier can read any order's tracking | `/customer/api/order/:id/tracking` | high | code |
| S13 | Any customer or designer can post into any order's chat | `POST /api/order/:id/messages` | high | code |
| S14 | CSRF middleware defined, never applied; the token is never sent | `server.cjs:1153` | high | code |
| S15 | General rate limiter defined, never applied | `server.cjs:1181` | high | code |
| S16 | Unauthenticated writes to every designer profile | `/api/designers/init-profiles`, `/update-portfolios` | high | code |
| S17 | `/api/session-debug` returns the session id; `/api/redis-debug` exposes config | end of file | high | code |
| S18 | Accounts with known passwords are created at every startup, production included | `ensureDeliveryUser`, `initializeSampleDesigners` | high | run |
| S19 | Login accepts objects as `email` (query injection); session id is not renewed at login | auth routes | high | code |
| S20 | Feedback on another customer's order writes "verified" reviews | `/feedback/submit` | high | code |
| S21 | A designer can view an order that has no designer yet | `/designer/order/:id` | medium | code |
| S22 | Any manager can act on another manager's order | `/manager/*` | medium | code |
| S23 | Admin designer update accepts any field | `PUT /api/admin/designers/:id` | medium | code |
| S24 | Codes and OTPs use `Math.random()` | auth, delivery | medium | code |
| S25 | Search text is used as a regular expression | shop, marketplace, designers | medium | code |
| S26 | Personal data and codes are written to the log on ordinary requests | many handlers | medium | run |

## Orders, stock and money

| # | Problem | Where | Severity | Confirmed |
|---|---------|-------|----------|-----------|
| O1 | Stock is read, then saved, so two buyers can oversell; a later failure loses the stock | checkout | critical | code |
| O2 | Cart accepts negative, fractional and text quantities | cart routes | high | code |
| O3 | Checkout shows fabric price plus designer fee; the server charges neither | `Checkout.jsx`, checkout | high | code |
| O4 | Delivering twice pays the designer twice | `createDesignerEarning` | high | code |
| O5 | A payout smaller than one earning reserves nothing, so it can be requested again and again | payout routes | high | code |
| O6 | Status can be set to anything; approval and production steps can be skipped | status and production routes | high | code |
| O7 | Manager "ship", "assign delivery" and "deliver", and admin "delivered", always fail: they save values the schema rejects (`shipped`, `paid`) | legacy routes | high | code |
| O8 | Custom orders without a chosen designer are stored as `shop`, so chat is off | checkout | medium | code |
| O9 | Cancelling an order does not return stock, and is only allowed in a status orders leave immediately | cancel route | medium | code |
| O10 | Order numbers come from a count, so simultaneous orders collide | order schema | medium | code |
| O11 | `designFiles` is declared so that Mongoose reads it as a list of strings; about 20 handlers bypass Mongoose to cope | order schema | medium | code |
| O12 | Dashboard counts use statuses that do not exist (`completed`, `in-production`) | dashboards | medium | run |
| O13 | Cache is never cleared after a write | `cacheDel` | medium | code |

## Screens

| # | Problem | Where | Severity | Confirmed |
|---|---------|-------|----------|-----------|
| U1 | Live tracking always says "Order Not Found": wrong route parameter and wrong response shape | `customer/OrderTracking.jsx` | high | run |
| U2 | Opening or refreshing checkout sends you to the cart with "Your cart is empty" | `customer/Checkout.jsx` | high | run |
| U3 | Pending managers page calls endpoints that do not exist, so managers can never be approved | `admin/PendingManagers.jsx` | high | run |
| U4 | Jeans in the 3D studio fail: `jeans.glb` does not exist | `ModelViewer.jsx` | high | code |
| U5 | Each colour change downloads and parses the model again (up to 35 MB) and drops the artwork | `ModelViewer.jsx` | high | code |
| U6 | The 3D render loop never stops after leaving the page | `ModelViewer.jsx` | medium | code |
| U7 | Artwork replaces the whole garment texture instead of sitting on the chest; pattern does nothing | `ModelViewer.jsx` | medium | code |
| U8 | Studio scrolls sideways at every width (11 px) | studio | medium | run |
| U14 | Manager dashboard is 234 px wider than a phone screen | `manager/Dashboard.jsx` | medium | run |
| U9 | Manager order page requests `/images/graphics/None` | `manager/OrderDetails.jsx` | low | run |
| U10 | A new clone has no products and no product seed | repo | high | run |
| U11 | About 20 API helpers call routes that do not exist (notifications, admin product editing, `/shop/fabrics`) | `api.js`, slices | medium | code |
| U12 | Tracking and dashboards rely on icon fonts that are never loaded (`bi-*`) | tracking | low | run |
| U13 | Bootstrap, icon and web fonts load from three CDNs, so the app needs the internet to look right | `index.html` | medium | code |

## Duplicates and unused code

| # | Finding | Decision |
|---|---------|----------|
| D1 | `/api/login`, `/api/signup`, `/api/logout`, `/api/check-session` duplicate `/api/auth/*`; no mounted screen dispatches them | Same handler behind both paths |
| D2 | `/customer/api/cart*` duplicates `/api/customer/cart*`; only an unmounted slice uses it | Same handler behind both paths |
| D3 | `/api/products*` duplicates `/api/shop/products*`; `/admin/feedbacks` and `/manager/api/designers` are registered twice | Same handler; second registration removed |
| D4 | Nine backup files: `*.backup`, `*.old`, `*.old.jsx` | Read, then removed; history keeps them |
| D5 | Unused: `CustomCursor`, `DashboardRedux`, `logger`, `globals.css`, `index.css`, `App.css` | Removed with the redesign |
| D6 | Unused packages: `@react-three/drei`, `@react-three/fiber`, `bcrypt`, `body-parser` (built into Express), `concurrently`, `csrf-csrf`, `hpp`, `qrcode`, `speakeasy`, `react-bootstrap` | Removed |
| D7 | 134 MB in `src/assets` repeats `public/` | Unreferenced copies reported, not deleted without asking |
