# KovaQuote

A simple estimate-and-invoice app for solo and small service businesses, including cleaners, landscapers, handymen, painters, photographers, tutors, and repair shops. Each business sets its own name, payment instructions, saved prices, and line-item units.

## What it does
- Write an estimate on a phone, with saved prices, autosave, tax, and line items.
- Send by text or share link. Texting opens the owner's own texting app. KovaQuote does not send texts or emails.
- The customer approves or requests changes with no account.
- One tap turns an approved estimate into an invoice.
- The invoice shows the business's own payment instructions. Default: check, cash, or bank transfer.
- Your customer pays you directly. You mark the invoice paid. KovaQuote does not process customer payments.
- One list shows draft, sent, changes requested, accepted, unpaid, and paid.

## Plans
- Free for 5 estimates a month. Unlimited: $19/month or $149/year.

Paid plans are subscriptions for using KovaQuote. They are separate from customer invoice payments. Checkout stays off until Stripe keys are set.

## Run locally
```bash
npm install
npm run dev
```
Open `http://127.0.0.1:3000`.

Optional environment variables:
- `PORT` (default `3000`)
- `HOST` (default `127.0.0.1`)
- `PUBLIC_BASE_URL` (when set, used for share links, Stripe return URLs, sitemap, and metadata; when unset, canonical tags and the sitemap use `https://kovaquote.com`, and customer share links use the live browser address; never taken from the request Host header)
- `DATABASE_URL` (Postgres when published)
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (paid checkout; prices are looked up or created by lookup key)
- `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY` (optional overrides; amounts must stay $19/month and $149/year)
- `KOVAQUOTE_ADMIN_EXPORT_TOKEN` (optional bearer token for `/api/admin/signup-sources.csv`)

## Tests
```bash
npm test
```

## Design drafts
Browse `/designs` for versions 1 through 10. The live site stays on the default design until one is picked.
