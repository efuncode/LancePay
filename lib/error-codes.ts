// Canonical catalogue of machine-readable `code` values returned in API
// error/success bodies. docs/ERROR_CODES.md is the human-readable mirror;
// tests/error-codes-catalogue.test.ts fails when a route emits a code that
// is not registered here.
//
// `status` is the HTTP status the code is normally returned with;
// `remedy` is the expected client behaviour.

export interface ErrorCodeEntry {
  status: number
  meaning: string
  remedy: string
}

export const ERROR_CODES = {
  // ── Generic ──────────────────────────────────────────────────────────
  BAD_REQUEST: {
    status: 400,
    meaning: 'Malformed or invalid request input',
    remedy: 'Fix the request body/params and retry',
  },
  VALIDATION_ERROR: {
    status: 400,
    meaning: 'Request failed schema validation',
    remedy: 'Read `details` for per-field errors and correct them',
  },
  UNAUTHORIZED: {
    status: 401,
    meaning: 'Missing or invalid authentication',
    remedy: 'Re-authenticate and retry with a fresh token',
  },
  FORBIDDEN: {
    status: 403,
    meaning: 'Authenticated but not permitted',
    remedy: 'Do not retry; request elevated access if legitimate',
  },
  NOT_FOUND: {
    status: 404,
    meaning: 'Referenced resource does not exist',
    remedy: 'Check the id/path and retry',
  },
  CONFLICT: {
    status: 409,
    meaning: 'Request conflicts with current state',
    remedy: 'Refresh state and retry with a new request',
  },
  UNPROCESSABLE_ENTITY: {
    status: 422,
    meaning: 'Well-formed but semantically invalid request',
    remedy: 'Correct the request per `error` message',
  },
  RATE_LIMITED: {
    status: 429,
    meaning: 'Too many requests',
    remedy: 'Back off and retry after `Retry-After`',
  },
  INTERNAL_SERVER_ERROR: {
    status: 500,
    meaning: 'Unexpected server error',
    remedy: 'Retry with backoff; report if persistent',
  },
  UPSTREAM_ERROR: {
    status: 502,
    meaning: 'A downstream provider failed',
    remedy: 'Retry with backoff',
  },

  // ── Withdrawals: sanctions & KYC gates ───────────────────────────────
  SANCTIONS_REQUIRED: {
    status: 403,
    meaning: 'No sanctions screening on file for the user',
    remedy: 'Complete sanctions screening, then retry',
  },
  SANCTIONS_BLOCKED: {
    status: 403,
    meaning: 'Sanctions screening is flagged or under review',
    remedy: 'Do not retry; contact support/compliance',
  },
  SANCTIONS_NOT_CLEAR: {
    status: 403,
    meaning: 'Sanctions screening exists but is not clear',
    remedy: 'Wait for screening to reach `clear`',
  },
  KYC_NOT_FOUND: {
    status: 403,
    meaning: 'No KYC application on file',
    remedy: 'Submit a KYC application first',
  },
  KYC_PENDING: {
    status: 403,
    meaning: 'KYC application is pending review',
    remedy: 'Wait for review; poll status later',
  },
  KYC_REJECTED: {
    status: 403,
    meaning: 'KYC application was rejected',
    remedy: 'Do not retry; appeal or re-apply per KYC flow',
  },
  KYC_INVALID_STATUS: {
    status: 403,
    meaning: 'KYC status is not `approved`',
    remedy: 'Complete KYC approval before withdrawing',
  },

  // ── Idempotency & concurrency ────────────────────────────────────────
  IDEMPOTENCY_IN_PROGRESS: {
    status: 409,
    meaning: 'A request with this idempotency key is still running',
    remedy: 'Retry later or reuse the original response',
  },
  IDEMPOTENCY_KEY_MISMATCH: {
    status: 409,
    meaning: 'Idempotency key reused with a different request body',
    remedy: 'Use a new key or the original payload',
  },
  CONCURRENCY_CONFLICT: {
    status: 409,
    meaning: 'Concurrent modification detected (optimistic lock)',
    remedy: 'Re-read the resource and retry',
  },
  CONCURRENCY_TOKEN_REQUIRED: {
    status: 428,
    meaning: 'Concurrency token (etag/version) required',
    remedy: 'Send the current token with the request',
  },
  HASH_MISMATCH: {
    status: 400,
    meaning: 'Persisted query hash does not match the registered query',
    remedy: 'Re-register the query or fix the hash',
  },

  // ── GraphQL gateway ──────────────────────────────────────────────────
  GATEWAY_DEPTH_EXCEEDED: {
    status: 400,
    meaning: 'Query nesting depth exceeds the limit',
    remedy: 'Flatten the query or request a higher depth limit',
  },
  GATEWAY_COMPLEXITY_EXCEEDED: {
    status: 400,
    meaning: 'Query complexity score exceeds the limit',
    remedy: 'Reduce selections or paginate',
  },
  UNSUPPORTED_EVALUATOR_FIELD: {
    status: 400,
    meaning: 'Automation rule references an unknown field',
    remedy: 'Fix the rule field name',
  },

  // ── Invoices, quotes, credit notes ───────────────────────────────────
  INVOICE_NOT_FOUND: {
    status: 404,
    meaning: 'Invoice does not exist or is not owned by the caller',
    remedy: 'Check the invoice id',
  },
  INVOICE_NOT_OPEN: {
    status: 409,
    meaning: 'Invoice is not in an open (payable) state',
    remedy: 'Check status; only pending/overdue/partially_paid accept payment',
  },
  INVOICE_CHANGED: {
    status: 409,
    meaning: 'Invoice changed while the operation ran',
    remedy: 'Nothing was applied; re-read and retry',
  },
  DUPLICATE_INVOICE: {
    status: 409,
    meaning: 'An invoice with this number already exists',
    remedy: 'Use the generated invoice number',
  },
  ALLOCATION_EXCEEDS_INVOICE_BALANCE: {
    status: 400,
    meaning: 'Credit allocation exceeds the invoice remaining balance',
    remedy: 'Reduce the allocation amount',
  },
  INSUFFICIENT_CREDIT_BALANCE: {
    status: 409,
    meaning: 'Credit note balance is lower than the requested allocation',
    remedy: 'Reduce the amount or use a different credit note',
  },
  QUOTE_EXPIRED: {
    status: 410,
    meaning: 'Quote is past its validity window',
    remedy: 'Request a new quote',
  },
  QUOTE_ALREADY_CONVERTED: {
    status: 409,
    meaning: 'Quote was already converted to an invoice',
    remedy: 'Use the existing invoice',
  },
  QUOTE_DECLINED: {
    status: 409,
    meaning: 'Quote was declined',
    remedy: 'Issue a new quote',
  },
  FX_RATE_UNAVAILABLE: {
    status: 503,
    meaning: 'No FX rate available for the requested pair',
    remedy: 'Retry later or pick another currency',
  },
  INVALID_CURSOR: {
    status: 400,
    meaning: 'Pagination cursor is malformed or tampered',
    remedy: 'Restart pagination from the first page',
  },

  // ── Stellar / chain ──────────────────────────────────────────────────
  TRUSTLINE_ALREADY_EXISTS: {
    status: 409,
    meaning: 'Wallet already holds the USDC trustline',
    remedy: 'No action needed; treat as success',
  },
  HORIZON_SUBMISSION_RETRYABLE: {
    status: 503,
    meaning: 'Horizon submission failed but was recorded for retry',
    remedy: 'Retry after backoff; check `retryable`/`sentinelId`',
  },
  NO_SIGNING_KEY: {
    status: 500,
    meaning: 'Required Stellar signing key is not configured',
    remedy: 'Escalate to ops — server misconfiguration',
  },
  WALLET_NOT_FOUND: {
    status: 404,
    meaning: 'User has no wallet provisioned',
    remedy: 'Provision a wallet first',
  },

  // ── Multisig / collective wallets ────────────────────────────────────
  PROPOSAL_NOT_FOUND: {
    status: 404,
    meaning: 'Proposal does not exist',
    remedy: 'Check the proposal id',
  },
  PROPOSAL_EXPIRED: {
    status: 410,
    meaning: 'Proposal passed its expiry',
    remedy: 'Create a new proposal',
  },
  NOT_A_SIGNER: {
    status: 403,
    meaning: 'Caller is not a signer on this wallet',
    remedy: 'Ask a signer to act',
  },
  NOT_PROPOSER: {
    status: 403,
    meaning: 'Only the proposer may cancel this proposal',
    remedy: 'Ask the proposer to cancel',
  },
  ALREADY_SIGNED: {
    status: 409,
    meaning: 'Signer already signed this proposal',
    remedy: 'No action; treat as success',
  },
  ALREADY_EXECUTED: {
    status: 409,
    meaning: 'Proposal was already executed',
    remedy: 'No action; treat as success',
  },
  ALREADY_EXECUTING: {
    status: 409,
    meaning: 'Proposal execution is in flight',
    remedy: 'Poll status later',
  },
  QUORUM_VIOLATION: {
    status: 422,
    meaning: 'Signer weights cannot reach the threshold',
    remedy: 'Adjust signer weights/threshold',
  },
  THRESHOLD_NOT_MET: {
    status: 409,
    meaning: 'Not enough signature weight collected',
    remedy: 'Collect more signatures',
  },
  THRESHOLD_EXCEEDS_SIGNER_WEIGHTS: {
    status: 422,
    meaning: 'Threshold is higher than total signer weight',
    remedy: 'Lower the threshold or add signers',
  },
  MAJORITY_APPROVAL_REQUIRED: {
    status: 403,
    meaning: 'Action requires majority signer approval',
    remedy: 'Obtain the required signatures first',
  },
  PENDING_PROPOSALS: {
    status: 409,
    meaning: 'Wallet has unresolved proposals blocking this action',
    remedy: 'Resolve or cancel pending proposals first',
  },
  DUPLICATE_SIGNER: {
    status: 409,
    meaning: 'Signer is already on the wallet',
    remedy: 'No action; treat as success',
  },
  SIGNER_NOT_FOUND: {
    status: 404,
    meaning: 'Signer not found on this wallet',
    remedy: 'Check the signer id',
  },
  ELEVATED_SECURITY_CONTEXT: {
    status: 403,
    meaning: 'Action requires an elevated (recently re-authed) session',
    remedy: 'Re-authenticate and retry',
  },
  JUSTIFICATION_REQUIRED: {
    status: 400,
    meaning: 'A justification/reason field is required',
    remedy: 'Provide the required reason',
  },
  ROLLBACK_ROLE_REQUIRED: {
    status: 403,
    meaning: 'Only a rollback-authorized role may perform this',
    remedy: 'Escalate to an authorized admin',
  },
  CANNOT_IMPERSONATE_SELF: {
    status: 400,
    meaning: 'Admins cannot impersonate their own account',
    remedy: 'No action',
  },

  // ── Admin / feature flags / kill switches / incidents ────────────────
  FLAG_KEY_EXISTS: {
    status: 409,
    meaning: 'Feature flag key already exists',
    remedy: 'Update the existing flag instead',
  },
  FLAG_NOT_FOUND: {
    status: 404,
    meaning: 'Feature flag does not exist',
    remedy: 'Check the flag key',
  },
  SWITCH_ALREADY_ENGAGED: {
    status: 409,
    meaning: 'Kill switch is already engaged',
    remedy: 'No action; treat as success',
  },
  SWITCH_NOT_ENGAGED: {
    status: 409,
    meaning: 'Kill switch is not currently engaged',
    remedy: 'Engage it first',
  },
  INCIDENT_NOT_FOUND: {
    status: 404,
    meaning: 'Incident does not exist',
    remedy: 'Check the incident id',
  },
  INCIDENT_ALREADY_RESOLVED: {
    status: 409,
    meaning: 'Incident is already resolved',
    remedy: 'No action; treat as success',
  },
  INCIDENT_NOT_RESOLVED: {
    status: 409,
    meaning: 'Incident must be resolved before this action',
    remedy: 'Resolve the incident first',
  },
  INCIDENT_REF_REQUIRED: {
    status: 400,
    meaning: 'An incident reference is required',
    remedy: 'Provide the incident id',
  },
  REVOCATION_FORBIDDEN: {
    status: 403,
    meaning: 'Caller may not revoke this badge/resource',
    remedy: 'Only admins or the system job may revoke',
  },

  // ── API keys / sessions / sandbox ────────────────────────────────────
  API_KEY_NOT_FOUND: {
    status: 404,
    meaning: 'API key does not exist',
    remedy: 'Check the key id',
  },
  API_KEY_INACTIVE: {
    status: 401,
    meaning: 'API key is revoked or past its deactivation time',
    remedy: 'Rotate or re-issue the key',
  },
  SESSION_NOT_FOUND: {
    status: 404,
    meaning: 'Session does not exist or expired',
    remedy: 'Re-authenticate',
  },
  INVALID_SESSION_ID: {
    status: 400,
    meaning: 'Session id is malformed',
    remedy: 'Fix the session id',
  },
  SANDBOX_SESSION_NOT_FOUND: {
    status: 404,
    meaning: 'Sandbox session does not exist',
    remedy: 'Create a new sandbox session',
  },
  SANDBOX_SESSION_ACTIVE: {
    status: 409,
    meaning: 'A sandbox session is already active',
    remedy: 'Reuse it or end it first',
  },
  SANDBOX_SESSION_EXPIRED: {
    status: 410,
    meaning: 'Sandbox session expired',
    remedy: 'Create a new sandbox session',
  },
  SANDBOX_JOB_IN_FLIGHT: {
    status: 409,
    meaning: 'A sandbox job is already running',
    remedy: 'Poll job status instead of resubmitting',
  },
  USER_NOT_FOUND: {
    status: 404,
    meaning: 'User does not exist',
    remedy: 'Check the user id',
  },

  // ── Savings / payment plans / misc ───────────────────────────────────
  GOAL_NOT_FOUND: {
    status: 404,
    meaning: 'Savings goal does not exist',
    remedy: 'Check the goal id',
  },
  GOAL_INACTIVE: {
    status: 409,
    meaning: 'Savings goal is not active',
    remedy: 'Reactivate or pick another goal',
  },
  GOAL_NOT_IN_PROGRESS: {
    status: 409,
    meaning: 'Goal is not in a state that accepts this action',
    remedy: 'Check goal status',
  },
  INVALID_GOAL_STATUS: {
    status: 400,
    meaning: 'Unknown goal status value',
    remedy: 'Use one of the documented statuses',
  },
  INSUFFICIENT_GOAL_BALANCE: {
    status: 409,
    meaning: 'Goal balance is lower than the requested amount',
    remedy: 'Reduce the amount',
  },
  SAVINGS_LIMIT_EXCEEDED: {
    status: 422,
    meaning: 'Contribution would exceed the goal limit',
    remedy: 'Reduce the amount',
  },
  TAX_VAULT_NOT_FOUND: {
    status: 404,
    meaning: 'Tax vault does not exist',
    remedy: 'Check the vault id',
  },
  PRODUCT_NOT_FOUND: {
    status: 404,
    meaning: 'Product does not exist',
    remedy: 'Check the product id',
  },
  PRODUCT_INACTIVE: {
    status: 409,
    meaning: 'Product is not active',
    remedy: 'Pick an active product',
  },
  PRODUCT_DELETED: {
    status: 410,
    meaning: 'Product was deleted',
    remedy: 'Pick another product',
  },
  UNSUBSCRIBED_EVENT: {
    status: 400,
    meaning: 'Webhook event type is not subscribed',
    remedy: 'Subscribe to the event or stop sending it',
  },
  PERMANENT_FAILURE: {
    status: 502,
    meaning: 'Delivery failed permanently (dead-lettered)',
    remedy: 'Inspect `lastError`; fix endpoint before replaying',
  },
  DUPLICATE: {
    status: 409,
    meaning: 'Resource already exists',
    remedy: 'Use the existing resource',
  },
  INVALID: {
    status: 400,
    meaning: 'Generic invalid input',
    remedy: 'Read `error` for details',
  },
  NOT_FAILED: {
    status: 409,
    meaning: 'Resource is not in a failed state',
    remedy: 'Only failed resources may be retried',
  },
  WRONG: {
    status: 400,
    meaning: 'Incorrect value supplied (e.g. wrong code)',
    remedy: 'Correct the value and retry',
  },
  SCHEMA_FILE_MISSING: {
    status: 500,
    meaning: 'Required schema file is missing',
    remedy: 'Escalate to ops',
  },
  SCHEMA_PARSE_ERROR: {
    status: 500,
    meaning: 'Schema file could not be parsed',
    remedy: 'Escalate to ops',
  },
  SCHEMA_READ_ERROR: {
    status: 500,
    meaning: 'Schema file could not be read',
    remedy: 'Escalate to ops',
  },
  INVALID_SDK_REQUEST: {
    status: 400,
    meaning: 'SDK request payload is invalid',
    remedy: 'Fix the request per SDK docs',
  },
} as const satisfies Record<string, ErrorCodeEntry>

export type ErrorCode = keyof typeof ERROR_CODES

export function isKnownErrorCode(code: string): code is ErrorCode {
  return code in ERROR_CODES
}
