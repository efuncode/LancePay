# API Error Codes
#
Machine-readable `code` values returned in API response bodies. The typed
source of truth is `lib/error-codes.ts` (`ERROR_CODES`); this document is
generated from it — keep them in sync. `tests/error-codes-catalogue.test.ts`
fails CI when a route emits a code missing from the catalogue.

Clients should branch on `code`, not on message text. Most error bodies
also carry `error` (human message) and optional `details`.

## Generic

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `BAD_REQUEST` | 400 | Malformed or invalid request input | Fix the request body/params and retry |
| `VALIDATION_ERROR` | 400 | Request failed schema validation | Read `details` for per-field errors and correct them |
| `UNAUTHORIZED` | 401 | Missing or invalid authentication | Re-authenticate and retry with a fresh token |
| `FORBIDDEN` | 403 | Authenticated but not permitted | Do not retry; request elevated access if legitimate |
| `NOT_FOUND` | 404 | Referenced resource does not exist | Check the id/path and retry |
| `CONFLICT` | 409 | Request conflicts with current state | Refresh state and retry with a new request |
| `UNPROCESSABLE_ENTITY` | 422 | Well-formed but semantically invalid request | Correct the request per `error` message |
| `RATE_LIMITED` | 429 | Too many requests | Back off and retry after `Retry-After` |
| `INTERNAL_SERVER_ERROR` | 500 | Unexpected server error | Retry with backoff; report if persistent |
| `UPSTREAM_ERROR` | 502 | A downstream provider failed | Retry with backoff |
| `KYC_NOT_FOUND` | 403 | No KYC application on file | Submit a KYC application first |
| `CONCURRENCY_CONFLICT` | 409 | Concurrent modification detected (optimistic lock) | Re-read the resource and retry |
| `INVOICE_NOT_FOUND` | 404 | Invoice does not exist or is not owned by the caller | Check the invoice id |
| `WALLET_NOT_FOUND` | 404 | User has no wallet provisioned | Provision a wallet first |
| `PROPOSAL_NOT_FOUND` | 404 | Proposal does not exist | Check the proposal id |
| `SIGNER_NOT_FOUND` | 404 | Signer not found on this wallet | Check the signer id |
| `FLAG_NOT_FOUND` | 404 | Feature flag does not exist | Check the flag key |
| `INCIDENT_NOT_FOUND` | 404 | Incident does not exist | Check the incident id |
| `REVOCATION_FORBIDDEN` | 403 | Caller may not revoke this badge/resource | Only admins or the system job may revoke |
| `API_KEY_NOT_FOUND` | 404 | API key does not exist | Check the key id |
| `SESSION_NOT_FOUND` | 404 | Session does not exist or expired | Re-authenticate |
| `SANDBOX_SESSION_NOT_FOUND` | 404 | Sandbox session does not exist | Create a new sandbox session |
| `USER_NOT_FOUND` | 404 | User does not exist | Check the user id |
| `GOAL_NOT_FOUND` | 404 | Savings goal does not exist | Check the goal id |
| `TAX_VAULT_NOT_FOUND` | 404 | Tax vault does not exist | Check the vault id |
| `PRODUCT_NOT_FOUND` | 404 | Product does not exist | Check the product id |

## Withdrawals: sanctions & KYC

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `SANCTIONS_REQUIRED` | 403 | No sanctions screening on file for the user | Complete sanctions screening, then retry |
| `SANCTIONS_BLOCKED` | 403 | Sanctions screening is flagged or under review | Do not retry; contact support/compliance |
| `SANCTIONS_NOT_CLEAR` | 403 | Sanctions screening exists but is not clear | Wait for screening to reach `clear` |
| `KYC_PENDING` | 403 | KYC application is pending review | Wait for review; poll status later |
| `KYC_REJECTED` | 403 | KYC application was rejected | Do not retry; appeal or re-apply per KYC flow |
| `KYC_INVALID_STATUS` | 403 | KYC status is not `approved` | Complete KYC approval before withdrawing |

## Idempotency & concurrency

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `IDEMPOTENCY_IN_PROGRESS` | 409 | A request with this idempotency key is still running | Retry later or reuse the original response |
| `IDEMPOTENCY_KEY_MISMATCH` | 409 | Idempotency key reused with a different request body | Use a new key or the original payload |
| `CONCURRENCY_TOKEN_REQUIRED` | 428 | Concurrency token (etag/version) required | Send the current token with the request |
| `HASH_MISMATCH` | 400 | Persisted query hash does not match the registered query | Re-register the query or fix the hash |

## GraphQL gateway

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `GATEWAY_DEPTH_EXCEEDED` | 400 | Query nesting depth exceeds the limit | Flatten the query or request a higher depth limit |
| `GATEWAY_COMPLEXITY_EXCEEDED` | 400 | Query complexity score exceeds the limit | Reduce selections or paginate |
| `UNSUPPORTED_EVALUATOR_FIELD` | 400 | Automation rule references an unknown field | Fix the rule field name |

## Invoices, quotes, credit notes

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `INVOICE_NOT_OPEN` | 409 | Invoice is not in an open (payable) state | Check status; only pending/overdue/partially_paid accept payment |
| `INVOICE_CHANGED` | 409 | Invoice changed while the operation ran | Nothing was applied; re-read and retry |
| `DUPLICATE_INVOICE` | 409 | An invoice with this number already exists | Use the generated invoice number |
| `ALLOCATION_EXCEEDS_INVOICE_BALANCE` | 400 | Credit allocation exceeds the invoice remaining balance | Reduce the allocation amount |
| `INSUFFICIENT_CREDIT_BALANCE` | 409 | Credit note balance is lower than the requested allocation | Reduce the amount or use a different credit note |
| `QUOTE_EXPIRED` | 410 | Quote is past its validity window | Request a new quote |
| `QUOTE_ALREADY_CONVERTED` | 409 | Quote was already converted to an invoice | Use the existing invoice |
| `QUOTE_DECLINED` | 409 | Quote was declined | Issue a new quote |
| `FX_RATE_UNAVAILABLE` | 503 | No FX rate available for the requested pair | Retry later or pick another currency |
| `INVALID_CURSOR` | 400 | Pagination cursor is malformed or tampered | Restart pagination from the first page |

## Stellar / chain

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `TRUSTLINE_ALREADY_EXISTS` | 409 | Wallet already holds the USDC trustline | No action needed; treat as success |
| `HORIZON_SUBMISSION_RETRYABLE` | 503 | Horizon submission failed but was recorded for retry | Retry after backoff; check `retryable`/`sentinelId` |
| `NO_SIGNING_KEY` | 500 | Required Stellar signing key is not configured | Escalate to ops — server misconfiguration |

## Multisig / collective wallets

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `PROPOSAL_EXPIRED` | 410 | Proposal passed its expiry | Create a new proposal |
| `NOT_A_SIGNER` | 403 | Caller is not a signer on this wallet | Ask a signer to act |
| `NOT_PROPOSER` | 403 | Only the proposer may cancel this proposal | Ask the proposer to cancel |
| `ALREADY_SIGNED` | 409 | Signer already signed this proposal | No action; treat as success |
| `ALREADY_EXECUTED` | 409 | Proposal was already executed | No action; treat as success |
| `ALREADY_EXECUTING` | 409 | Proposal execution is in flight | Poll status later |
| `QUORUM_VIOLATION` | 422 | Signer weights cannot reach the threshold | Adjust signer weights/threshold |
| `THRESHOLD_NOT_MET` | 409 | Not enough signature weight collected | Collect more signatures |
| `THRESHOLD_EXCEEDS_SIGNER_WEIGHTS` | 422 | Threshold is higher than total signer weight | Lower the threshold or add signers |
| `MAJORITY_APPROVAL_REQUIRED` | 403 | Action requires majority signer approval | Obtain the required signatures first |
| `PENDING_PROPOSALS` | 409 | Wallet has unresolved proposals blocking this action | Resolve or cancel pending proposals first |
| `DUPLICATE_SIGNER` | 409 | Signer is already on the wallet | No action; treat as success |
| `ELEVATED_SECURITY_CONTEXT` | 403 | Action requires an elevated (recently re-authed) session | Re-authenticate and retry |
| `JUSTIFICATION_REQUIRED` | 400 | A justification/reason field is required | Provide the required reason |
| `ROLLBACK_ROLE_REQUIRED` | 403 | Only a rollback-authorized role may perform this | Escalate to an authorized admin |
| `CANNOT_IMPERSONATE_SELF` | 400 | Admins cannot impersonate their own account | No action |
| `SWITCH_ALREADY_ENGAGED` | 409 | Kill switch is already engaged | No action; treat as success |
| `INCIDENT_ALREADY_RESOLVED` | 409 | Incident is already resolved | No action; treat as success |

## Admin / flags / incidents

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `FLAG_KEY_EXISTS` | 409 | Feature flag key already exists | Update the existing flag instead |
| `SWITCH_NOT_ENGAGED` | 409 | Kill switch is not currently engaged | Engage it first |
| `INCIDENT_NOT_RESOLVED` | 409 | Incident must be resolved before this action | Resolve the incident first |
| `INCIDENT_REF_REQUIRED` | 400 | An incident reference is required | Provide the incident id |

## API keys / sessions / sandbox

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `API_KEY_INACTIVE` | 401 | API key is revoked or past its deactivation time | Rotate or re-issue the key |
| `INVALID_SESSION_ID` | 400 | Session id is malformed | Fix the session id |
| `SANDBOX_SESSION_ACTIVE` | 409 | A sandbox session is already active | Reuse it or end it first |
| `SANDBOX_SESSION_EXPIRED` | 410 | Sandbox session expired | Create a new sandbox session |
| `SANDBOX_JOB_IN_FLIGHT` | 409 | A sandbox job is already running | Poll job status instead of resubmitting |

## Savings / plans / misc

| Code | HTTP | Meaning | Expected client behaviour |
| ---- | ---- | ------- | ------------------------- |
| `GOAL_INACTIVE` | 409 | Savings goal is not active | Reactivate or pick another goal |
| `GOAL_NOT_IN_PROGRESS` | 409 | Goal is not in a state that accepts this action | Check goal status |
| `INVALID_GOAL_STATUS` | 400 | Unknown goal status value | Use one of the documented statuses |
| `INSUFFICIENT_GOAL_BALANCE` | 409 | Goal balance is lower than the requested amount | Reduce the amount |
| `SAVINGS_LIMIT_EXCEEDED` | 422 | Contribution would exceed the goal limit | Reduce the amount |
| `PRODUCT_INACTIVE` | 409 | Product is not active | Pick an active product |
| `PRODUCT_DELETED` | 410 | Product was deleted | Pick another product |
| `UNSUBSCRIBED_EVENT` | 400 | Webhook event type is not subscribed | Subscribe to the event or stop sending it |
| `PERMANENT_FAILURE` | 502 | Delivery failed permanently (dead-lettered) | Inspect `lastError`; fix endpoint before replaying |
| `DUPLICATE` | 409 | Resource already exists | Use the existing resource |
| `INVALID` | 400 | Generic invalid input | Read `error` for details |
| `NOT_FAILED` | 409 | Resource is not in a failed state | Only failed resources may be retried |
| `WRONG` | 400 | Incorrect value supplied (e.g. wrong code) | Correct the value and retry |
| `SCHEMA_FILE_MISSING` | 500 | Required schema file is missing | Escalate to ops |
| `SCHEMA_PARSE_ERROR` | 500 | Schema file could not be parsed | Escalate to ops |
| `SCHEMA_READ_ERROR` | 500 | Schema file could not be read | Escalate to ops |
| `INVALID_SDK_REQUEST` | 400 | SDK request payload is invalid | Fix the request per SDK docs |

See also: [RUNBOOK.md](./RUNBOOK.md) for operational handling of webhook and key-rotation failures.
