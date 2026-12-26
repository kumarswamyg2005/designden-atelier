# API behaviour changes in the revamp

Everything not listed here behaves as before.

## Accounts and sessions
- `SESSION_SECRET` is required. The server exits without it.
- Two-factor codes are never in a response (`devCode` is gone). `LOG_DEV_CODES=true` prints them to the server console, except in production.
- If a code cannot be delivered (no email account set up), the answer is 503 instead of a false "sent".
- An account gets five codes and five wrong attempts per hour, then 429.
- `POST /api/auth/2fa/send-login-code` only resends to a browser that already gave the right password, and answers everyone else the same way.
- A name or username cannot contain `@`. Signing up without a username gives a neutral one such as `user_1f2e3d4c5b6a7988`.
- Older accounts named after their email address still log in, but public pages, reviews, chat and the designer's view of an order leave that name out.
- Signup refuses `role: "admin"` and invalid emails, usernames or passwords under 6 characters (400).
- New designers, managers and couriers get no session until an admin approves them. Couriers were approved automatically before.
- Logging in issues a new session id. `X-Auth-Token` is only sent on the deployed site, where Safari needs it, and logging out now ends that session too.
- Removed: `GET /api/session-debug`, `GET /api/redis-debug` (leaked configuration) and `POST /api/auth/2fa/backup-codes` (its codes were never saved, so they never worked).
- The server no longer creates designer and courier accounts with known passwords at startup. Use `npm run seed` locally.

## Every request
- Writes (POST, PUT, PATCH, DELETE) in a logged-in session need an `X-CSRF-Token` header from `GET /api/csrf-token`. Without it: 403 with `code: "CSRF"`. The token now stays the same for the whole session.
- 1000 requests per address per 15 minutes (`RATE_LIMIT_MAX`), then 429.
- A write without a body is accepted where nothing is required. Approving a design that way used to give 500.
- An id that cannot exist gives 404 instead of 500. Requests from other origins get 403 instead of 500. Errors are always JSON.
- `X-Forwarded-For` is trusted only on Render or with `TRUST_PROXY=1`.

## Orders

- Every order route checks role and ownership. A customer gets 404 for someone else's order. Staff get 403 for an order that is not theirs. Guests get 401 (some routes used to answer 403).
- A manager sees orders assigned to them and orders nobody has taken. The first manager to act on an open order becomes its manager.
- `GET /api/order/:id/track` needs a login. It used to be public and included the full address.
- Steps can only happen in order; anything else is refused with 400. Production starts only after a manager approves the design, whoever starts it.
- The delivery code is created when the order goes out for delivery, is shown only to the customer, and stops working after five wrong tries. After that the manager can confirm the delivery with `POST /manager/order/:id/deliver`. `POST /delivery/order/:id/update-status` also needs the code (`otp`) to mark an order delivered.
- A customer can cancel until the designer accepts the order. Cancelling returns the stock, and a paid order becomes `refunded` (simulated).
- Designers no longer receive the customer's email, phone, street or payment details. Couriers no longer receive payment details or chat messages. IP address and browser are never returned.
- A single order (`GET /{role}/order/:id`) includes the design's own pictures for every role on it. Lists leave them out.
- Design files must be embedded PNG, JPEG, WebP, GIF or PDF data, or a file under `/images/` or `/uploads/`. Links to other sites are refused, and the file type is read from the data.
- `/manager/order/:id/ship` and `/manager/order/:id/assign-delivery` are gone; both always failed. Use `/manager/api/order/:id/assign-delivery`.
- Only the customer and the designer can write in an order's chat (managers can read it). Messages are cut at 2,000 characters.
- An admin who sets an order to `returned` returns the stock and refunds the simulated payment, as for `cancelled`. Setting `out_for_delivery` creates the delivery code.
- `POST /feedback/submit` with an order needs the customer's own delivered order, once.

## Prices, cart and checkout

- The server works out every price. `estimatedPrice`, `basePrice`, `price`, `totalAmount` and `paymentStatus` sent by the browser are ignored.
- `POST /customer/save-design` needs a name and one of the listed fabrics. Pictures follow the rule for design files (no PDF), and a colour must look like `#2F5D8C`. Portfolio pictures follow it too.
- New: a design's `placement` says where its artwork goes: `Front` (the default), `Back`, `All over`, `Fade` or `Repeat`. Anything else is refused with 400.
- The chosen designer's fee is now part of the total for a custom order, once per order. The interface always showed it, but it was never charged.
- New: `GET /customer/api/quote?designerId=` returns the exact price of the cart.
- Cash on delivery stays `pending` until delivery. Other methods are recorded as paid with a transaction id that starts with `SIMULATED-`. No real payment exists.
- Stock is taken in one atomic step. If something sold out meanwhile, checkout answers 409, takes nothing and keeps the cart.
- `selectedDesignerId` (checkout) and `designerId` (quote): leave it out to use the designer named on the design, or send an empty value to let a manager choose. A designer who is not taking orders is refused with 409.
- Lowering a cart quantity always works, even when stock has fallen further.
- Cart quantities must be whole numbers from 1 to 100. A design can only be added by its owner.

## Designers and payouts

- A designer earns 100% of their design fee. The server used to record 50% of the whole order, while the interface and sign-up page promised 100% of the fee. `GET /api/platform/commission-info` now says the same.
- Payout requests reserve the exact amount, and a finished payout cannot be processed again.
- Public designer lists and profiles no longer include email addresses. A designer without ratings has rating 0 (one list used to invent 4.0). Designers waiting for approval or on hold are not listed.
- `PUT /api/admin/designers/:id` changes only the named fields. It used to replace the whole profile, and could change any field of the account.
- Design fees must be between ₹100 and ₹10,000.
- Removed: `/api/designers/init-profiles` and `/api/designers/update-portfolios` (open to anyone, and they overwrote profiles) and `/api/graphics/available` (listed every customer's designs).

## Products and reviews

- Product and designer changes appear at once; the cached lists are cleared.
- Search text is matched as plain text.
- Setting a stock count no longer puts a product back on sale after someone took it off. Send `inStock` to decide it yourself. A product that had run out is sold again when its count goes up.
- Stock must be a whole number, 0 or more. `PUT /api/admin/products/:id/stock` switches sale on or off and leaves the count alone. It used to set the count to 100 or 0.
- Only a customer who received the product can review it. The title is optional.

## New routes

- `GET /admin/pending-managers`, `POST /admin/approve-manager/:id`, `POST /admin/reject-manager/:id` for managers and couriers waiting for approval. The page existed, the routes did not.
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, `DELETE /api/notifications/:id`.

## Deployment

- Allowed origins are `https://design-den1.vercel.app`, the server's own address, and those in `CORS_ORIGINS` (comma-separated). Other Vercel addresses are refused.
- Responses carry a content security policy: scripts only from this server, pictures also from other https addresses.
- Files under `/assets/` may be cached for a year; their names change with their content.
- Redis over `rediss://` now checks the server's certificate.
- An account that is deleted or put on hold is logged out at its next request.
- In a production build, opening or refreshing a page such as `/customer/dashboard` shows the page. It used to show JSON.
