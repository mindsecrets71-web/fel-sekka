This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Creating delivery orders

The order form uses `GET /api/governorates`, `GET /areas?governorate=<name>`, and the authenticated `POST /api/orders` endpoint. New orders require an active customer profile with a valid Egyptian mobile number and the `received` row in `OrderStatus`; make sure the Prisma seed data has been applied.

The order model stores pickup and drop-off address snapshots. After updating the schema, synchronize the database and regenerate Prisma Client:

```bash
npx prisma db push
npx prisma generate
npm run db:seed
```

The current seed activates Suez only and maintains its area reference prices in `Area.areaReferencePriceEgp`. New order prices use the higher reference price of the selected pickup and drop-off areas; an order cannot be created if either price is missing. Area coordinates remain `NULL` until verified coordinates are supplied. Existing governorates and areas are deactivated, not deleted.

## Open courier orders

The dispatch migration adds the assignment history and PostgreSQL partial unique index that prevents a courier from having multiple active orders. Deploy the migration and regenerate Prisma Client after reviewing the target database:

```bash
npx prisma migrate deploy
npx prisma generate
```

Check for duplicate active assignments before deploying; resolve any rows returned before applying the index. New orders remain in `waiting_assignment` until an available courier accepts one from `/courier`. The dashboard polls open orders every 10 seconds; no Cron configuration is used.

The delivery-report migration adds immutable courier report records and delivery/dispute timestamps. Deploy pending migrations with `npx prisma migrate deploy`, then run `npx prisma generate`.

For a test database, run `npm run db:seed:courier`, sign in at `/courier/login` as `courier1`, set the courier to available, and create a test order. Accept it from the dashboard and report either delivery outcome. Confirm the `DeliveryReport`, updated order status, `DeliveryAssignment.releasedAt`, and corresponding `OrderEvent`.

## Admin authentication

The `/admin` pages and admin APIs require an active `Admin` row with the `admin` role. Sign in at `/admin/login` with the admin email and password; passwords are stored as bcrypt hashes. Customer Google sign-in at `/login` is unchanged. To create the initial credentials-based admin, set `INITIAL_ADMIN_EMAIL` (defaults to `admin@fel-sekka.local`) and `INITIAL_ADMIN_PASSWORD` in `.env`, then run:

```bash
npm run admin:seed
```

The seed command creates the account only if it does not already exist. Existing Google-authenticated admins can still be bootstrapped by setting `INITIAL_ADMIN_EMAIL` to their Google account email and running:

```bash
npm run admin:bootstrap
```

## Area coordinate review and road-distance checks

The `/admin/areas` page and its APIs require an active admin account.

Coordinates must be entered with a source, are saved as `UNDER_REVIEW`, and require an explicit approval action. Editing an approved location returns it to review. The workflow never assigns coordinates automatically.

Road-distance testing uses an OSRM-compatible driving route endpoint. Configure `ROUTING_API_BASE_URL` and, if required by the service, `ROUTING_API_KEY` in `.env`. The key stays server-side. The admin distance check only runs for two approved Suez areas and returns distance; it does not calculate or store a trip fare.

The integration test requires two approved area IDs and a configured route service:

```bash
$env:ROUTING_TEST_ORIGIN_AREA_ID="..."
$env:ROUTING_TEST_DESTINATION_AREA_ID="..."
npm run test:routing
```

Without those settings, only the response-parser tests run and the live distance test is skipped.

## Area fare administration

The `/admin/fares` page stores one canonical record per unordered pair of active Suez areas. An admin can set or edit an explicit price, or cancel the current price; revisions remain in the audit history. Pending customer proposals can be approved or rejected by an active admin. No pairs or prices are seeded. These pair fares remain separate from area reference prices and do not determine new order prices.

New customer orders use active Suez area IDs, never browser-supplied names or prices. GPS coordinates may accompany a selected area; GPS without an area is rejected. The server reads both area reference prices, uses the higher amount, stores it as an order snapshot, and refuses creation when either price is unavailable. Added order fields are nullable so legacy orders and their address snapshots remain intact.

The admin order list polls for new orders and retains unprocessed `received` orders when the dashboard is closed. It displays customer contact details only to active admins. Google Maps location links are derived from saved GPS coordinates; a route link is shown only when both pickup and drop-off coordinates exist.

Active admins can permanently delete an order from `/admin/orders`. Deletion is irreversible and relies on the schema's cascade relations to remove its status history, rating, and order notification records.

## Admin dashboard and customer feedback

The protected `/admin` dashboard links to order management, fare management, coordinate review, area administration (`/admin/areas/manage`), and customer feedback (`/admin/feedback`). Area records are deactivated rather than physically deleted so historical orders and fare revisions remain intact. Adding or renaming an area does not create or change trip fares.

Customers can submit complaints and suggestions at `/feedback`. The server associates each message with the signed-in customer; only active admins can read messages or save an administrative reply. The order and feedback APIs enforce these permissions server-side.

The order-flow integration test is opt-in and refuses to run unless `DATABASE_URL` and `TEST_DATABASE_URL` point to the same disposable database with `test` in its name, a loopback app URL is supplied, and a `TEST-` order plus test-session cookies are configured. Never point it at production.

The schema follows this project's `prisma db push` workflow. Review the additive order-area and fare-snapshot fields and back up the target database before synchronizing it.

Administrative replies to customer ratings add nullable fields to `Rating`. Review the schema and back up the target database before synchronizing with `npx prisma db push`, then regenerate Prisma Client with `npx prisma generate`. These commands are not run as part of implementation or tests.

## Customer notifications and location permissions

The customer settings page separates the customer's opt-in preference from the browser's current permission. Location permission is requested only after an explicit click, and coordinates are not stored by the settings page. The create-order GPS buttons remain one-shot requests for pickup or drop-off independently; choosing a manual area remains available.

Web Push requires HTTPS (localhost is supported for local development) and VAPID configuration. Generate a key pair for the deployment, keep the private key server-side, and set:

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` — public key used by the browser to subscribe.
- `VAPID_PRIVATE_KEY` — private key; never expose or commit it.
- `VAPID_SUBJECT` — an operator contact such as a `mailto:` URI.
- `WEB_PUSH_ENABLED=false` by default. Set it to `true` only in an isolated non-production environment to verify a real push. Keep production `false` until that test succeeds, then opt in deliberately.

Push subscriptions and per-order/status delivery records are stored against the authenticated customer. Notification events are created only when an order is actually created or its status is actually changed; polling and page reloads do not send them. The service worker uses a stable notification tag to replace duplicates.

The notification and consent schema changes are additive. Review the schema and back up the target database before synchronizing it with `npx prisma db push`; this command has not been run as part of implementation or tests. If the notification tables are missing, order creation and status updates still commit, but the response reports that the push notification could not be prepared. Do not enable the browser prompt until the schema is synchronized, VAPID values are configured, and a test push has been verified in a non-production environment.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
