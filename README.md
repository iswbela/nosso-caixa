# Nosso Caixa

Shared finances for couples, families and groups (shared houses, a beach house…).
Each person has their own login and belongs to one or more **groups**; household bills are
split among the members and the app works out who pays back how much to whom.

## About the name

*Nosso Caixa* is Portuguese for "our cash box" (roughly *NOH-soo KAI-shah*). In Brazil, *o caixa* is
the money kept in one place to pay for things — a shop's till, or the household kitty a family or a
couple chips in to. *Nosso* ("our") is the point of the app: the money for the house belongs to
everyone in the group, and everyone can see where it goes. The same word shows up in *fluxo de
caixa*, "cash flow", one of the app's screens.

The app's interface is in Brazilian Portuguese, so the screen and button names below are given in
Portuguese, with a translation where it helps.

## Features

- **Overview** (*Visão geral*): the month's projected balance, bills to pay by due date, the household
  split with settlement via Pix, cards with current invoice / available limit / upcoming invoices,
  housing cost, and highlights for estimated amounts.
- **Customizable cards**: the "Household split" and "Housing" slots can be swapped, per person, for
  Spending by category, Next months (projected surplus), Subscriptions and installments, or Reserve — or
  hidden. Useful for people who live alone or have no household expenses.
- **Login** with email and password (bcrypt) and a JWT session in an `httpOnly` cookie.
- **Groups and invites**: single-use invite links (valid for 7 days), owners and members, quick switching
  between groups.
- **Splitting**: proportional to income, equal shares, or set percentages.
- **Bills**: recurring, one-off, or for N months; household (split) or personal; marked as paid per month.
- **Cards**: one-time purchases, installments (up to 24x) and subscriptions; each purchase goes on a card
  and can be shared with the group. The invoice can be filtered by text and by person ("Só Maria", only
  Maria), which shows how much she owes and what your share of those purchases is. When exporting a
  person's PDF you can enter how much they have already paid: it shows in green and is deducted from
  what they owe.
- **Categories**: card purchases fall into broad categories on their own (Pharmacy, Games, Clothes, Pets,
  Car and fuel, Subscriptions, Bills, Emergency…) by keyword ("Araujo" is Pharmacy, "PayPal" and "IOF" are
  Games, "Enjoei" is Clothes). When you change a purchase's category, you can bring similar ones along by
  creating a group keyword. The screen shows your share or the whole invoice by category, and the history
  of recent months.
- **Subcategories**: each group breaks categories down its own way (e.g. Car and fuel › Mall parking).
  The subcategory is picked in the purchase's category sheet, where it can also be created, and it applies
  to similar purchases along with the keyword. The Categories screen and the dashboard card show how much
  went to each one.
- **Add from the chat**: a floating button on every screen. Free-form sentences, in any order (in
  Portuguese): `mcdonalds 47 hoje` (today), `ontem uber 23,90` (yesterday), `tênis 600 em 3x terça`
  (sneakers, 3 installments, Tuesday). Mentioning a saved person splits the expense with them:
  `mcdonalds 47 hj maria clara` (use `100%` or `metade`, half, to change the split). Splitting tags a
  purchase, it doesn't add it again: if the purchase is already on the invoice (same amount, nearby date),
  the chat only marks the split on it and the invoice total doesn't change.
- **People** (*Pessoas*): people who split expenses with you without being in the group, with a default
  split (half or 100%) and how much each one owes in the month, with a text filter over the expenses.
- **Off-invoice** (*Não somar na fatura*): an expense split with someone can be tracking-only, for when the
  amount is already inside another purchase (e.g. an imported invoice). It counts toward what the person
  owes, but not toward the invoice total or the card limit.
- **Future expense alerts**: reminders with a message, amount and optional due date that show up under the
  notification bell until marked as resolved. They don't count toward any bill or the balance; past the due
  date, the alert stays under the bell as overdue.
- **Invoice import** (CSV or OFX, Nubank format): preview with renaming, per-expense split and duplicate
  warnings. Each import goes onto one card and stays in the history, where it can be undone and redone
  without deleting anything.
- **Open Finance (Pluggy)**: cards linked to the bank receive new purchases on their own, once a day, as
  **provisional**. When the invoice is imported, each provisional purchase is matched with the real line
  (no duplicates, and the chosen split is kept). See [Open Finance](#open-finance-pluggy).
- **Income** (*renda*), **day-to-day** (*dia a dia*) budget, **reserve** (*reserva*, with a goal) and a
  12-month **cash flow** (*fluxo de caixa*).
- **Planning** (*Planejamento*): a wizard asks for the goal, the expected monthly spending and any extra
  money that may come in, and projects how much there will be in the target month using the real invoices,
  salaries and bills. The plan only stores the answers, so it follows every imported invoice. It can be
  linked to a reserve **savings box** (*caixinha*). The projection continues past the target month (up to
  3 years) and shows **from when the plan fits**, how much more to save each month for it to fit sooner,
  and the months with the most left over; the target can be moved with a tap.
- **Exchange programs and trips**: an exchange-program plan stores several options (destination, agency,
  weeks and price in the quoted currency) plus the other costs (flights, visa, weekly living costs); the plan
  compares them all and says in which month each one fits. For a trip, the budget can be built item by item
  (hotel, food, transport, tours), per day, per week or as a one-off.
- **Daily exchange rate**: euro, pound and dollars (US, CA, AU) converted to reais at the day's rate, with
  an optional margin for IOF (Brazil's tax on foreign transactions) and spread. The rate comes from public
  APIs (AwesomeAPI, with Frankfurter as a fallback), is cached for an hour and, if the lookup fails, the last
  cached one is used. There's a converter on the planning screen.
- Light/dark theme and responsive layout.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Prisma 6 · PostgreSQL · Zod · jose · bcryptjs.

Money is stored in **cents (integers)** and months as the index `year * 12 + (month - 1)`. The business
rules live in [src/lib/finance.ts](src/lib/finance.ts), with no database dependency, and are tested in
[src/lib/finance.test.ts](src/lib/finance.test.ts).

## Running locally

Requirements: Node 20+ and Docker.

```bash
cp .env.example .env          # set AUTH_SECRET
docker compose up -d db       # starts only PostgreSQL
npm install
npm run db:deploy             # applies the migrations
npm run db:seed               # (optional) demo data
npm run db:seed:homolog       # (optional) staging user with every screen filled in
npm run dev
```

Open http://localhost:3000. With the seed, sign in with `demo@nossocaixa.app` / `demo12345`
(or `esposa@nossocaixa.app`, same password) and go to **Dezembro 2026** (December 2026).

The staging seed creates `homolog@nossocaixa.app` / `homolog123` (partner: `homolog2@nossocaixa.app`)
with income, bills, cards, people, imports, reserve, savings boxes, plans and alerts — shared and
individual expenses, in months relative to the current month. `npm run db:seed:homolog -- --reset`
recreates it.

Everything in containers (database + app, with the demo seed):

```bash
docker compose up --build
```

Tests and type checking:

```bash
npm test
npm run typecheck
```

## Deployment (Vercel + Neon)

Site: **https://nosso-caixa-phi.vercel.app**

The official site runs on **Vercel**, with a **Neon** database (serverless PostgreSQL). Neither one
"sleeps" like Render's free tier: functions start in milliseconds and Neon wakes up in under a second.

Every push to `main` triggers a new deployment automatically. On the Hobby plan, Vercel blocks commits
whose author email isn't linked to the GitHub account; that's why this repository uses a local
`user.email` (`git config user.email`) matching the account's. The Vercel build runs the `vercel-build`
script, which applies the migrations (`prisma migrate deploy`) before `next build`. Only the production
deployment migrates: branch previews share the production database, so they skip this step.

Setup (one time only):

1. On Vercel, **Add New → Project** and import the `nosso-caixa` repository from GitHub.
2. In the project, **Storage → Create Database → Neon** and connect it to the project. This creates
   `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) in all three environments.
3. In **Settings → Environment Variables**, create `AUTH_SECRET` with a random value of at least
   32 characters (`openssl rand -base64 48`). `APP_URL` is optional: without it, invite links use the
   site's own domain.
4. **Deployments → Redeploy**. The first deployment creates the tables.

To create the demo users in the Vercel database, run locally against Neon:
`DATABASE_URL="<neon url>" npm run db:seed`.

## Open Finance (Pluggy)

Optional. It uses **Meu Pluggy**, free for personal use (up to 5 connections, no commercial use). Access
is read-only, you sign in on the bank's own site, and the app stores only the Pluggy item id.

1. Create an account at **dashboard.pluggy.ai** and connect your banks at **meu.pluggy.ai**.
2. In the dashboard, enable the **MeuPluggy** connector (Customization → Connectors) and create the item
   under Applications → Demo → Connect Account → MeuPluggy. Copy the **item id**, the **Client ID** and the
   **Client Secret**.
3. Set them on the server (Vercel → Environment Variables, or a local `.env`):

| Variable | Description |
| --- | --- |
| `PLUGGY_CLIENT_ID` / `PLUGGY_CLIENT_SECRET` | Pluggy credentials. Server only, never in the browser |
| `CRON_SECRET` | Secret for the daily job (`vercel.json` schedules `GET /api/cron/bank-sync` at 8 a.m. Brasília time; Vercel sends `Authorization: Bearer $CRON_SECRET`) |
| `PLUGGY_WEBHOOK_SECRET` | Optional. To receive Pluggy notifications at `POST /api/webhooks/pluggy`: register the webhook with the `X-Webhook-Secret` header |

4. In the app, under **Importar** (Import), paste the item id, link each card in the app to the bank's card
   and choose from which day to bring in purchases (earlier ones come in through the imported invoice).

Limits: Pluggy updates the bank data once a day (it isn't real time), and the Meu Pluggy authorization
lasts 1 year. After that you need to sign in again at meu.pluggy.ai (the app warns you).

## Deploying to another cloud (Docker)

The app is **stateless** (JWT session, nothing on disk), so it scales horizontally behind a load balancer.
The Docker image uses Next.js's `standalone` build and applies the migrations on startup
(`prisma migrate deploy`, which takes a database lock and is safe with several replicas).

1. Create a managed PostgreSQL (Azure Database for PostgreSQL, AWS RDS, Google Cloud SQL, Neon,
   Supabase…), with **UTF-8** encoding.
2. Build the image: `docker build -t nosso-caixa .` and push it to the provider's registry.
3. Run the container (Azure Container Apps, AWS ECS/App Runner, Cloud Run, Fly.io, Render…) exposing port
   **3000** with these variables:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string (use `?sslmode=require` on managed databases) |
| `AUTH_SECRET` | yes | Session secret, at least 32 characters (`openssl rand -base64 48`). Keep it in the provider's secret store |
| `APP_URL` | yes | Public URL (e.g. `https://nossocaixa.yourdomain.com`), used in invite links |
| `SEED_DEMO` | no | `true` creates the demo users on startup. Leave it off in production |
| `SKIP_MIGRATIONS` | no | `true` to skip migrating on startup (if you migrate in a pipeline) |

4. Health check: `GET /api/health` (returns 503 if the database is down).
5. Serve over HTTPS. The session cookie is `Secure` in production.

### Scaling further

- Use a connection pool (PgBouncer, or `connection_limit` in `DATABASE_URL`) when there are many replicas.
- The login/sign-up rate limit ([src/lib/rate-limit.ts](src/lib/rate-limit.ts)) is in memory, per
  instance. With several replicas, replace it with Redis/Upstash or the gateway/WAF rate limit.
- Every query is filtered by `groupId`, with indexes on the tables.

## Versions

The version lives in `package.json` and shows in the menu footer. Format `1.MINOR.PATCH`, and
**every commit bumps the version**:

- new feature: bump the middle number and reset the last one (`1.4.0` -> `1.5.0`);
- bug fix: bump the last one (`1.4.0` -> `1.4.1`).

Update `package.json` and the two `version` fields at the top of `package-lock.json` in the same commit.

## Structure

```
prisma/              schema, migrations and demo seed
src/app/(app)/       authenticated pages (overview, cash flow, cards, planning, house, reserve, income, bills)
src/app/api/         REST API (auth, groups, invites, bills, cards, purchases, payments…)
src/app/login|cadastro|convite/   public screens (login, sign-up, invite)
src/components/      UI (dashboard, forms, sidebar, illustrations)
src/lib/             business rules, authentication, validation, database access
```
