# Kenya fee collection (school-owned channels)

Fluxlearn does **not** process or hold school fees. Each school connects its own
M-Pesa PayBill/Till and bank accounts, so the money lands directly in the
school's account and Fluxlearn stays out of the PSP / money-transmitter role.

## How a payment is matched

Every invoice gets a short `paymentRef` (10 chars from an unambiguous alphabet,
`<= 12` to fit Daraja's `BillRefNumber` / `AccountReference` limit), unique per
school. Parents pay via:

- **M-Pesa PayBill** — `PayBill` + school's PayBill number + `AccountReference`
  = `paymentRef` (or the student's admission number).
- **M-Pesa STK Push** (optional, needs the school's Daraja app) — sending an
  exact-amount prompt tied to a `MpesaCheckoutRequest`.
- **Bank transfer / deposit / cheque** — school's account details and the
  `paymentRef` printed on the invoice / SMS receipt.
- **Cash** — recorded by the bursar at the office.

Incoming transactions are matched by `paymentRef`, then by admission number.
Money that cannot be matched is **never rejected or dropped**: it lands in the
`UnmatchedPayment` exceptions queue for a bursar to allocate with an audit trail.

## Security model

- Channel credentials (Daraja consumer key/secret/passkey, bank API keys) are
  envelope-encrypted at rest (`encryptField`) and never returned by any API.
- Daraja C2B/STK callbacks and most bank IPNs carry no reliable signature, so
  each channel has a random secret token embedded in its callback URL, stored
  encrypted plus as a SHA-256 hash and checked with `timingSafeEqual`. Rotate
  it with `POST /api/v1/fee-payment-channels/:id/rotate-callback-token`.
- Webhook routes are mounted outside `requireAuth` / CSRF; they return an
  immediate acknowledgement and are idempotent on `(schoolId, source,
externalReference)` (M-Pesa `TransID` / `MpesaReceiptNumber`).
- Payer phone numbers and callback tokens are encrypted at rest.
- Every payment, match, unmatched allocation, cheque clearing/bounce and channel
  change is written to the append-only audit log.

## Cheques and clearing

A cheque is recorded with `status: "pending_clearing"` and does **not** credit
the invoice. `POST /api/v1/fee-payments/:id/clear` credits it atomically;
`POST /api/v1/fee-payments/:id/bounce` marks it `reversed` without crediting.

## API surface

| Method     | Path                                                     | Purpose                               |
| ---------- | -------------------------------------------------------- | ------------------------------------- |
| `GET/POST` | `/api/v1/fee-payment-channels`                           | List / configure school channels      |
| `PATCH`    | `/api/v1/fee-payment-channels/:id`                       | Update public details or credentials  |
| `POST`     | `/api/v1/fee-payment-channels/:id/rotate-callback-token` | Rotate webhook secret                 |
| `POST`     | `/api/v1/fee-payment-channels/:id/register-c2b-urls`     | Register Daraja C2B URLs              |
| `POST`     | `/api/v1/fee-payment-channels/:id/stk-push`              | Send STK Push prompt                  |
| `GET`      | `/api/v1/fee-invoices/:id/payment-instructions`          | Parent-facing channels + `paymentRef` |
| `GET/POST` | `/api/v1/fee-payments`                                   | List / manually record payments       |
| `POST`     | `/api/v1/fee-payments/statement-import`                  | Import parsed CSV statement rows      |
| `GET`      | `/api/v1/fee-payments/unmatched`                         | Review exceptions queue               |
| `POST`     | `/api/v1/fee-payments/unmatched/:id/allocate`            | Allocate an unmatched payment         |
| `POST`     | `/api/v1/fee-payments/unmatched/:id/ignore`              | Dismiss with reason                   |
| `POST`     | `/api/v1/fee-payments/:id/clear`, `/:id/bounce`          | Cheque clearing lifecycle             |
| `POST`     | `/api/v1/payment-webhooks/mpesa/:channelId/:token`       | Daraja C2B / STK callback             |
| `POST`     | `/api/v1/payment-webhooks/bank/:channelId/:token`        | Normalised bank IPN                   |

Set `PAYMENT_WEBHOOK_BASE_URL` to the public HTTPS API origin used when
registering callback URLs with Safaricom / banks (defaults to `APP_URL`).

## Onboarding a school

1. School opens its own PayBill/Till (or bank account) and Daraja app.
2. Bursar adds the channel in Fluxlearn; the one-time callback URL + token is
   shown only on creation/rotation.
3. For automatic M-Pesa matching, register C2B confirmation URLs once per
   shortcode/environment (`register-c2b-urls`).
4. Banks without an IPN API use periodic CSV statement imports; ~1–3% of
   PayBill payments with mistyped/blank references are resolved in the
   unmatched queue.
5. Send receipts by SMS (e.g. Africa's Talking) — email alone is unreliable in
   Kenya.
