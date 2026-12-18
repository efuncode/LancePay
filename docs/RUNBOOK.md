# Operations Runbook

Step-by-step guides for the recurring money-path incidents. Each entry lists
the signals to check, the real routes/jobs involved, verification steps, and
rollback guidance. Log fields referenced are emitted by `lib/logger.ts`
(structured Pino JSON — filter on the `msg`/context strings shown).

Related docs: [DEVOPS.md](./DEVOPS.md) · [WEBHOOKS_INBOUND.md](./WEBHOOKS_INBOUND.md) ·
[THREAT_MODEL.md](./THREAT_MODEL.md)

---

## 1. Funding wallet low balance

The platform funding wallet (`STELLAR_FUNDING_WALLET_SECRET`, public key
derived at runtime) pays account-creation reserves and trustline setup for
user wallets. `lib/stellar-funding.ts` checks its native XLM balance after
every funding attempt and returns a `lowBalance` flag when it drops below
`lowBalanceThresholdXlm` (default **100 XLM**, see
`FUNDING_CONFIG_DEFAULTS` in that file).

### Symptoms

- Logs: `Funding wallet balance check failed` (check itself errored) or
  funding responses carrying `lowBalance: true`.
- User-facing: wallet provisioning fails with reserve/trustline errors;
  `stellar/trustlines/usdc/bootstrap` starts returning Horizon submission
  failures.

### Triage

1. Check the funding wallet's on-chain balance on Stellar Expert (public
   key is derivable from `STELLAR_FUNDING_WALLET_SECRET` via
   `getFundingKeypair()` in `lib/stellar-funding.ts`).
2. Review recent `lib/stellar-funding.ts` logs for `lowBalance` results and
   any `Funding wallet balance check failed` warnings (Horizon/RPC issue vs
   genuinely low funds).
3. Check for a burst of new signups — each new wallet costs ~0.5–1 XLM in
   reserves plus trustline setup.

### Remediation

1. Send XLM to the funding wallet address from a treasury/ops wallet.
2. Verify: re-run a funding path (or wait for the next signup) and confirm
   `lowBalance` clears; balance should sit comfortably above the threshold.
3. If the wallet is *compromised* rather than empty, rotate
   `STELLAR_FUNDING_WALLET_SECRET` (see §4) and move remaining funds.

### Rollback

None needed for a top-up. If the threshold itself was lowered to mask a
shortfall, restore `lowBalanceThresholdXlm` to `100.0` — do not leave alerts
silenced.

---

## 2. Withdrawal stuck in `pending`

A withdrawal moves through `WithdrawalTransaction.status`:
`pending → interactive → submitted → completed | failed`. The offramp webhook
(`POST /api/webhooks/offramp`, signed with `OFFRAMP_WEBHOOK_SECRET` /
`X-YC-Signature`) is what advances it; terminal states are guarded so late or
duplicate webhooks are ignored.

The linked `Transaction` row is created at initiation; the
`WithdrawalLedgerAudit` entries in `lib/withdrawal-ledger.ts` show whether
the ledger reservation succeeded.

### Symptoms

- `WithdrawalTransaction` rows sitting in `pending`/`interactive`/`submitted`
  longer than the provider's SLA.
- User reports "withdrawal initiated" but no bank credit.
- Logs: `Withdrawal ... is already in terminal state` (webhook arrived but
  was ignored) or offramp webhook 401s (`Invalid signature`).

### Triage

1. Find the row: `SELECT * FROM "WithdrawalTransaction" WHERE status IN
   ('pending','interactive','submitted') ORDER BY "createdAt" DESC`.
2. Check `stellarTxId` — it is the anchor transaction id the offramp webhook
   matches on. If null, the off-ramp was never initiated.
3. Check `error` column and `WithdrawalLedgerAudit` for the reservation
   outcome; check `Transaction.status` for the user-facing record.
4. Check offramp provider dashboard/logs for the `stellarTxId`.

### Remediation

- **Webhook never arrived / failed:** see §3 — replay or re-drive the
  provider notification; the webhook is idempotent (terminal-state guard).
- **Provider-side failure:** the webhook maps `failed`/`reversed` and the
  code alerts admins by email on failure. Confirm the failure email fired;
  funds handling on reversal is a **known gap** — there is no automated
  refund path today; treat as a manual finance escalation.
- **Stuck `pending` with no provider record:** the Stellar debit already
  happened before offramp initiation. Do **not** re-submit the withdrawal;
  escalate to finance — this needs a manual reversal or provider support
  ticket with `stellarTxId` + `txHash`.

### Verification

- After remediation, `WithdrawalTransaction.status` reaches `completed` or
  `failed`, `completedAt` is set, and the admin failure email (if any) was
  sent.

### Rollback

Webhook replays are safe (terminal guard). Never hand-edit
`WithdrawalTransaction.status` to `completed` without provider confirmation
— the ledger and bank transfer depend on it.

---

## 3. Webhook delivery failures

Outbound user webhooks are queued as `WebhookDelivery` rows and retried by
`GET /api/cron/process-webhook-retries` (Vercel cron, `CRON_SECRET` bearer).
Retries use exponential backoff (`computeNextRetryDelayMs` in
`lib/webhook-delivery.ts`), are claimed with a conditional update (safe under
overlap), dead-letter after `maxAttempts`, and auto-disable the endpoint after
a consecutive-failure threshold (user is emailed via
`sendWebhookDisabledEmail`).

Admin surfaces:

- `GET /api/webhook-deliveries/stats` — delivery health overview
- `GET /api/webhook-deliveries/dead-letter` — exhausted deliveries
- `POST /api/webhook-deliveries/[id]/replay` — manual replay of one delivery
- `app/api/webhook-simulator/trigger` — fire a test event at an endpoint

### Symptoms

- `WebhookDelivery.status = 'failed'` growing; `nextRetryAt` in the past but
  `attemptCount` climbing.
- User reports missing events; endpoint disabled email sent.

### Triage

1. `GET /api/webhook-deliveries/stats` (admin) for the failure rate.
2. Inspect dead-letter rows: `lastStatusCode`, `lastError`, `attemptCount`.
3. Check the cron is running: Vercel → Cron Jobs → `process-webhook-retries`
   last-run status; a 401 means `CRON_SECRET` mismatch.
4. `lastStatusCode` 4xx → endpoint bug (fix code, then replay); 5xx/timeout →
   endpoint infra; signature failures → secret rotation (§4).

### Remediation

1. Fix the endpoint, then replay via `POST /api/webhook-deliveries/[id]/replay`
   or let the cron pick it up after clearing `nextRetryAt`.
2. If the endpoint secret rotated, update the user's webhook signing secret
   (`PATCH /api/user-webhooks/[id]/rotate-signing-secret`) and replay dead letters.
3. If the endpoint is permanently gone, let it dead-letter/disable rather
   than replaying forever.

### Verification

- Replayed delivery reaches `status = 'delivered'` (or the endpoint returns
  2xx); `attemptCount`/`lastStatusCode` reflect the success.

### Rollback

Replays are at-least-once: receivers must dedupe on event id. Do not bulk
replay old dead letters into an endpoint that has since changed semantics.

---

## 4. Key & secret rotation

### API keys (user-facing)

`POST /api/api-keys/[id]/rotate` mints a new key and schedules the old one
deactivated after a **24h grace period** (`deactivatesAt`). The raw key is
returned exactly once.

1. User (or admin on their behalf) calls rotate; save the `rawKey` immediately.
2. User updates integrations; old key keeps working until `deactivatesAt`.
3. Verify: old key starts returning 401 after the grace period; `api-keys/stale`
   reflects `lastUsedAt`.

**Emergency revoke** (no grace): `DELETE /api/api-keys/[id]` sets `isActive=false`
immediately — use when a key is known-leaked.

### Platform secrets (env vars)

Rotation is a Vercel env change + redeploy; there is no zero-downtime dual-key
support for most secrets, so sequence carefully:

| Secret | Used by | Rotation notes |
| ------ | ------- | -------------- |
| `STELLAR_FUNDING_WALLET_SECRET` | `lib/stellar-funding.ts` account funding | Fund the NEW wallet first; old wallet can be retired after. Deprecated alias `STELLAR_FUNDING_SECRET` still accepted — remove it to avoid ambiguity warnings. |
| `WITHDRAWAL_DELEGATE_SECRET_KEY` | `lib/stellar.ts` `debitDelegatedUSDC` | Rotating breaks in-flight delegated debits; drain pending withdrawals first. |
| `OFFRAMP_WEBHOOK_SECRET` | `app/api/webhooks/offramp` `X-YC-Signature` | Coordinate with Yellow Card — update their webhook config in the same window or deliveries 401. |
| `MOONPAY_WEBHOOK_KEY` / `MOONPAY_SECRET_KEY` | MoonPay webhook + API | Same coordination requirement. |
| `PRIVY_WEBHOOK_SECRET` | `app/api/webhooks/privy` | Rotate in Privy dashboard and env together. |
| `ENCRYPTION_KEY` | `lib/crypto.ts` | **Do not rotate casually** — data encrypted at rest becomes unreadable. Requires re-encryption migration; escalate. |
| `CRON_SECRET` | all `app/api/cron/*` | Update Vercel cron env and redeploy together or crons 401. |
| `BADGE_SYSTEM_SECRET` | badge system-job auth | Rotate freely; only affects automated badge jobs. |

### Verification & rollback

- After rotation, hit a signature-verified webhook/test endpoint and confirm
  200s; check logs for `Invalid signature` spikes.
- Rollback = restore the previous env value and redeploy (keep the old secret
  valid at the provider until the new one is confirmed working).
