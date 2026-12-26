# DesignDen

A marketplace for custom clothing. A customer designs a garment in 3D, a designer refines it, the customer approves the drawing, the workroom makes one piece, and a courier hands it over against a code. There is also a shop with ready-made clothes.

Built by a student team; who did what is in [TEAM_CONTRIBUTIONS.md](TEAM_CONTRIBUTIONS.md). Payments are simulated and nothing is ever charged.

This is the reworked version of the team's [original DesignDen](https://github.com/kumarswamyg2005/Designden), where the full commit history is. The earlier version is live: [frontend on Vercel](https://design-den1.vercel.app), [backend on Render](https://backend-gw9o.onrender.com).

![Design studio](docs/screenshots/redesign/after/customer-studio-1440.jpg)

## Run it locally

You need Node.js 20.12 or newer, git, and Docker (or your own MongoDB 7 on port 27017).

```bash
git clone https://github.com/kumarswamyg2005/designden-atelier.git
cd designden-atelier
npm install

# Settings: copy the example and give it a session secret
cp .env.example .env
node -e "const fs=require('fs');fs.writeFileSync('.env',fs.readFileSync('.env','utf8').replace(/^SESSION_SECRET=.*/m,'SESSION_SECRET='+require('crypto').randomBytes(32).toString('hex')))"

docker compose up -d mongodb   # skip this if MongoDB already runs on this machine
npm run seed                   # local accounts, products and demo orders
npm run dev:all                # backend on 5174, frontend on 5173
```

Open http://localhost:5173.

`npm run seed` only works on a local database. It resets the accounts below and the demo orders `DD-DEMO-0001` to `0008`.

| Role | Email | Password |
|---|---|---|
| Customer | `customer@designden.com` | `Admin@123` |
| Designer | `designer@designden.com` | `Admin@123` |
| Manager | `manager@designden.com` | `Admin@123` |
| Courier | `delivery1@designden.com` | `Admin@123` |
| Admin | `admin@designden.com` | `Admin@123` |

No email is sent unless you set `EMAIL_USER` and `EMAIL_PASS`. With `LOG_DEV_CODES=true` (the default in `.env.example`), login codes are printed in the server console instead. Redis is optional: without it, nothing is cached.

## A custom order, step by step

1. **Customer:** design studio, cart, checkout. Choose a designer or let the manager do it.
2. **Manager:** assigns a designer if the customer did not.
3. **Designer:** accepts, draws, sends the files for approval.
4. **Customer:** approves, or asks for changes as often as needed.
5. **Designer:** passes the approved design to the manager.
6. **Manager:** approves it for cutting and starts production.
7. **Designer or manager:** adds finished stages and ends production.
8. **Manager:** assigns a courier.
9. **Courier:** picks up, sets off, and enters the 4-digit code that only the customer can see.

A shop order goes straight from the manager to a courier.

The server works out every price: garment, plus the designer's fee once per custom order, plus 18% tax and ₹100 delivery. Designers keep their whole fee and can withdraw it 7 days after delivery, from ₹500.

## Checks

| Command | What it does |
|---|---|
| `npm test` | Unit and API tests. Needs the local MongoDB; each run uses its own temporary databases. |
| `npm run test:e2e` | Browser tests: a whole custom order as four people, sign-up and approval, stock, payouts, login codes, and every screen at 375, 768 and 1440 px. Builds the app and runs it on port 5280 with its own database, `designden_e2e`. The first time, run `npx playwright install chromium`. |
| `npm run lint` | ESLint |
| `npm run build` | Production build in `dist/` |
| `node scripts/screenshots.cjs <folder>` | Pictures of every screen; needs the app running and seeded |

GitHub Actions runs the tests, lint, build and Docker build on each push to `main` and each pull request.

## Where things are

```
server.cjs          starts the backend: settings, database, port
server/app.cjs      puts the Express app together
server/routes/      addresses, who may call them, what they answer
server/services/    the rules: orders, checkout, prices, stock, payouts, codes
server/middleware/  sessions, CSRF, rate limits, CORS, security headers
server/models/      Mongoose models and indexes
src/pages/          one file per screen, in a folder per role
src/components/     shared parts, such as the stitched progress line and the 3D garment
src/lib/            garments, order stages, form rules, and the Three.js scene
src/styles/         atelier.css (the design system) and pages.css (page layouts)
public/models/web/  the 3D models the site loads: compressed copies of public/models/
tests/              unit, api and e2e
scripts/            local seed and screenshots
```

React 19, Redux Toolkit, React Router 7, Three.js and Vite in front; Express 4, Mongoose 8 and MongoDB behind, with optional Redis.

## Other documents

- [DESIGN.md](DESIGN.md): how the interface should look and speak, and why
- [docs/API_CHANGES.md](docs/API_CHANGES.md): what changed in the API in the 2026 revamp
- [docs/AUDIT.md](docs/AUDIT.md): the problems found before it
- http://localhost:5174/api-docs: the API in Swagger, while the server runs
- http://localhost:5174/api/health: server, database and Redis status

The older documents in this folder describe the project as it was before the revamp.

## Deploy

**Backend (Render).** Start command `node server.cjs`. Set:

| Variable | |
|---|---|
| `SESSION_SECRET` | Required. The server does not start without it. |
| `MONGODB_URI` | The database. Sessions are stored there too. |
| `EMAIL_USER`, `EMAIL_PASS` | Gmail address and app password for login codes. Without them, login codes cannot be turned on. |
| `CORS_ORIGINS` | Extra frontend addresses, separated by commas, such as a Vercel preview. |
| `REDIS_URL` | Optional cache. |

**Frontend (Vercel).** Set `VITE_API_URL` to the backend's address. The rest is in `vercel.json`.

**All in Docker.** Set `SESSION_SECRET` in `.env`, then `docker compose up --build` and open http://localhost:5174. This starts with an empty database: to fill it, run `npm run seed` on your machine while the containers run.

## Credits

3D models under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), compressed for the web: T-shirt by kylelhb, dress by Chloe-Li-3D, kurthi by toorkhan. Links are on the "Garments in 3D" page. The hoodie model came without licence details; find its source before using it commercially.

Fonts: Fraunces and Instrument Sans, both under the SIL Open Font License.
