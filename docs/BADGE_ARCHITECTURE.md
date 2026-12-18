# On-Chain Badge System - Architecture Flow

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         LANCEPAY FRONTEND                        │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Badge Gallery│  │ Profile Page │  │ Verification │          │
│  │   Component  │  │   Component  │  │    Widget    │          │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘          │
│         │                 │                   │                  │
└─────────┼─────────────────┼───────────────────┼──────────────────┘
          │                 │                   │
          │ Auth Token      │ Auth Token        │ No Auth
          │                 │                   │
┌─────────▼─────────────────▼───────────────────▼──────────────────┐
│                      API LAYER (Next.js)                          │
│                                                                   │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              CANONICAL BADGE ROUTES (app/api)               │  │
│  │                                                            │  │
│  │  🔓 GET  /api/badges                 → List active badges  │  │
│  │       (?unearned=true filters to unearned; optional auth)  │  │
│  │  🔒 POST /api/badges/award           → Evaluate criteria   │  │
│  │       and record newly earned UserBadge rows (self/admin/  │  │
│  │       BADGE_SYSTEM_SECRET; idempotent via unique pair)     │  │
│  │  🔒 DEL  /api/badges/[badgeId]/revoke → Revoke a held      │  │
│  │       badge (admin or system secret only)                  │  │
│  │  🔓 GET  /api/users/[id]/badges      → A user's badges     │  │
│  │       (self/admin, or public when profile is public)       │  │
│  │  🔒 GET  /api/admin/badges/revocations → Revocation audit  │  │
│  │       (admin only; ?userId / ?badgeId filters)             │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                   │
│                            ↓                                      │
│                                                                   │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │                   BUSINESS LOGIC                           │  │
│  │                                                            │  │
│  │  lib/badges.ts:                                           │  │
│  │  • parseBadgeCriteria()     → Validate criteriaJson       │  │
│  │  • meetsBadgeCriteria()     → Evaluate criteria           │  │
│  │  • loadBadgeSignals()       → Revenue/invoice/dispute     │  │
│  │                              stats via lib/trust-score    │  │
│  │                                                            │  │
│  │  app/api/_lib/badge-auth.ts:                              │  │
│  │  • resolveBadgeActor()      → user/admin/system actor     │  │
│  │                                                            │  │
│  │  lib/stellar.ts (capability, NOT wired to badge routes):  │  │
│  │  • soulbound trustline + issue helpers exist for a future │  │
│  │    on-chain issuance flow; award currently records DB     │  │
│  │    rows only                                               │  │
│  └────────────────────────────────────────────────────────────┘  │
└───────────────────────────┬──────────────────┬────────────────────┘
                            │                  │
                    ┌───────▼──────┐   ┌──────▼──────┐
                    │  PostgreSQL  │   │   Stellar   │
                    │   Database   │   │  Blockchain │
                    └──────────────┘   └─────────────┘
```

## 🔄 Badge Claiming Flow

```
┌─────────┐
│  User   │
│ Requests│
│  Badge  │
└────┬────┘
     │
     ▼
┌─────────────────────────────────────┐
│ 1️⃣  Authentication Check            │
│    • Verify auth token              │
│    • Get user from database         │
└────┬────────────────────────────────┘
     │ ✅ Valid
     ▼
┌─────────────────────────────────────┐
│ 2️⃣  Badge Validation                │
│    • Badge exists?                  │
│    • Badge is active?               │
│    • Already claimed?               │
└────┬────────────────────────────────┘
     │ ✅ Valid
     ▼
┌─────────────────────────────────────┐
│ 3️⃣  Eligibility Check               │
│    • Evaluate criteria type         │
│    • Query user's data              │
│    • Calculate metrics              │
│    • Compare vs requirements        │
└────┬────────────────────────────────┘
     │ ✅ Eligible
     ▼
┌─────────────────────────────────────┐
│ 4️⃣  Per-Badge Evaluation            │
│    • parseBadgeCriteria(criteriaJson)│
│    • loadBadgeSignals(userId)        │
│    • meetsBadgeCriteria()            │
└────┬────────────────────────────────┘
     │ ✅ Newly earned badges found
     ▼
┌─────────────────────────────────────┐
│ 5️⃣  Idempotent Insert               │
│    • INSERT UserBadge               │
│    • ON CONFLICT (userId,badgeId)   │
│      DO NOTHING — retries safe      │
│    • Only newly inserted rows       │
│      are returned                   │
└────┬────────────────────────────────┘
     │ ✅ Recorded
     ▼
┌─────────────────────────────────────┐
│ 6️⃣  Response to User                │
│    • Return awarded badge list      │
│    • Empty list = nothing new       │
│      (already held / not eligible)  │
└─────────────────────────────────────┘

  NOTE: on-chain soulbound minting (lib/stellar.ts trustline + issue
  helpers) is implemented as a capability but is NOT invoked by any badge
  route today — UserBadge.stellarTxHash stays null until that flow ships.
```

## 🎯 Eligibility Evaluation Flow

```
┌────────────────────┐
│ Badge Criteria     │
│ (from JSON)        │
└────────┬───────────┘
         │
         ▼
    ┌────────────┐
    │ Type Check │
    └─┬──┬──┬──┬─┘
      │  │  │  │
  ┌───┘  │  │  └───┐
  │      │  │      │
  ▼      ▼  ▼      ▼
┌───────────────────────────────────────────────────────────────┐
│                                                               │
│  REVENUE        INVOICES     ZERO_DISPUTES   COMPLETION_RATE │
│                                                               │
│  Query total    Query paid   Query invoice   Calculate %     │
│  transaction    invoice      + dispute       completion      │
│  amounts        count        count           rate            │
│                                                               │
│  Compare to     Compare to   Check both      Compare to      │
│  minRevenue     minInvoices  criteria        minRate         │
│                                                               │
└───────┬─────────────┬─────────────┬─────────────┬────────────┘
        │             │             │             │
        └─────────────┴─────────────┴─────────────┘
                       │
                       ▼
              ┌─────────────────┐
              │  Eligible: Y/N  │
              │  Reason: string │
              └─────────────────┘
```

## 🔐 Soulbound Token Implementation

```
                      ┌─────────────────┐
                      │  Badge Issuer   │
                      │  (Platform)     │
                      └────────┬────────┘
                               │
                               │ Issues Badge Asset
                               │
         ┌─────────────────────┼─────────────────────┐
         │                     │                     │
         ▼                     ▼                     ▼
    ┌─────────┐         ┌─────────┐         ┌─────────┐
    │ User A  │         │ User B  │         │ User C  │
    │ (Earned)│         │ (Earned)│         │(Pending)│
    └─────────┘         └─────────┘         └─────────┘
         │                     │
         │                     │
         ▼                     ▼
    Can view in           Can view in
    Stellar wallet        Stellar wallet
         │                     │
         ├─────────────────────┤
         │                     │
         ▼                     ▼
    ❌ CANNOT TRANSFER    ❌ CANNOT TRANSFER

    Why? 
    1. Trustline limited to 1 badge
    2. Issuer doesn't authorize new holders
    3. Stellar network enforces restrictions
```

## 📊 Database Schema Relationships

```
┌──────────────────┐
│      User        │
│──────────────────│
│ id (PK)          │◄─────┐
│ privyId          │      │
│ email            │      │
│ name             │      │
└──────────────────┘      │
         ▲                │
         │                │
         │                │
┌────────┴──────────┐     │
│    UserBadge       │     │
│────────────────────│     │
│ id (PK)            │     │
│ userId (FK) ───────┼─────┘
│ badgeId (FK) ──────┼─────┐
│ stellarTxHash      │     │
│ issuedAt           │     │
└────────────────────┘     │
                           │
                           │
             ┌─────────────┘
             │
             ▼
┌────────────────────────┐
│   BadgeDefinition      │
│────────────────────────│
│ id (PK)                │
│ name                   │
│ description            │
│ criteriaJson           │
│ stellarAssetCode       │
│ imageUrl               │
│ isActive               │
└────────────────────────┘
```

## 🔍 Read & Audit Flows (replaces the old "public verification" section)

There is **no** `/api/badges/verify` or `/api/routes-d/reputation/*` route.
Badge reads happen through:

```
┌────────────────────────┐
│  GET /api/badges       │
│  • ?unearned=true      │
│  • optional auth →     │
│    filters out held    │
└───────────┬────────────┘
            ▼
┌──────────────────────────────────┐
│  GET /api/users/[id]/badges      │
│  • self / admin / system always  │
│  • other users only when         │
│    publicVisibility is enabled   │
│  • merges UserBadge + revocation │
│    context                       │
└───────────┬──────────────────────┘
            ▼
┌──────────────────────────────────┐
│  GET /api/admin/badges/          │
│      revocations                 │
│  • admin only                    │
│  • ?userId / ?badgeId filters    │
│  • audit trail of every revoke   │
└──────────────────────────────────┘
```

Revocation (`DELETE /api/badges/[badgeId]/revoke`) deletes the `UserBadge`
row and writes a `UserBadgeRevocation` snapshot (badge definition, trigger,
reason, admin actor) in one transaction, freeing the `(userId, badgeId)` slot
so the badge can be re-earned.

## 🔄 System Initialization

```
┌─────────────────────┐
│  prisma migrate     │
│  deploy             │
└──────────┬──────────┘
           │  creates BadgeDefinition, UserBadge,
           │  UserBadgeRevocation tables + indexes
           ▼
┌─────────────────────────────────────┐
│  Seed BadgeDefinition rows          │
│  • criteriaJson per BADGE_SETUP.md  │
│  • NOTE: scripts/init-badges.ts is  │
│    referenced by BADGE_SETUP.md but │
│    does not exist yet — seeding is  │
│    currently a manual/ops step      │
└──────────┬──────────────────────────┘
           ▼
┌─────────────────────────────────────┐
│  (Optional, not wired)              │
│  Configure BADGE_ISSUER_KEY +       │
│  fund issuer account for the future │
│  on-chain soulbound flow            │
└──────────┬──────────────────────────┘
           ▼
┌─────────────────────────────────────┐
│ ✅ System Ready                     │
│    POST /api/badges/award works     │
└─────────────────────────────────────┘
```

## 🎮 User Journey

```
┌──────────────┐
│ Freelancer   │
│ signs up     │
└──────┬───────┘
       │
       ▼
┌──────────────────────┐
│ Completes work       │
│ • Creates invoices   │
│ • Gets paid          │
│ • Builds reputation  │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────────────┐
│ Views badge gallery          │
│ • Sees 5 available badges    │
│ • Checks eligibility status  │
│ • Some locked, some unlocked │
└──────┬───────────────────────┘
       │
       ▼
┌───────────────────────────────────┐
│ Meets criteria for badge          │
│ Example: 10+ paid invoices        │
│ Badge shows "Eligible - Claim!"   │
└──────┬────────────────────────────┘
       │
       ▼
┌───────────────────────────────────┐
│ Clicks "Claim Badge"              │
│ • Server validates eligibility    │
│ • Mints soulbound token           │
│ • Records in database             │
└──────┬────────────────────────────┘
       │
       ▼
┌───────────────────────────────────┐
│ Badge appears in wallet           │
│ • Visible on Stellar Expert       │
│ • Cannot be transferred           │
│ • Permanent credential            │
└──────┬────────────────────────────┘
       │
       ▼
┌───────────────────────────────────┐
│ Shares on LinkedIn/Portfolio      │
│ • Uses verification URL           │
│ • Anyone can verify authenticity  │
│ • Links to blockchain proof       │
└───────────────────────────────────┘
```

## 🛡️ Security Layers

```
┌─────────────────────────────────────────┐
│          Security Layer 1                │
│         Authentication Required          │
│  • JWT token validation (Privy)         │
│  • User must be logged in               │
└───────────────┬─────────────────────────┘
                │
                ▼
┌─────────────────────────────────────────┐
│          Security Layer 2                │
│        Server-Side Validation            │
│  • Eligibility checked against real DB  │
│  • No client-side criteria bypass       │
└───────────────┬─────────────────────────┘
                │
                ▼
┌─────────────────────────────────────────┐
│          Security Layer 3                │
│         Database Constraints             │
│  • UNIQUE (userId, badgeId)             │
│  • Prevents duplicate claims            │
└───────────────┬─────────────────────────┘
                │
                ▼
┌─────────────────────────────────────────┐
│          Security Layer 4                │
│      Blockchain Immutability             │
│  • Stellar enforces soulbound property  │
│  • Transaction hash = proof              │
│  • Cannot be revoked or altered         │
└─────────────────────────────────────────┘
```

---

## 📈 Performance Considerations

```
Operation                    | Expected Time | Optimization
─────────────────────────────|──────────────|─────────────────
GET /api/badges              | < 500ms      | isActive index
POST /api/badges/award       | < 1s         | 3 aggregate queries + inserts
GET /api/users/[id]/badges   | < 300ms      | userId index
Revocation audit list        | < 300ms      | admin-only, filtered
Stellar block confirmation   | n/a          | on-chain flow not wired
```

---

## 🔗 External Integrations

```
┌──────────────┐
│   LancePay   │
└──────┬───────┘
       │
       ├────────────► Stellar Network
       │              • (reserved) soulbound badge
       │                issuance — lib helpers exist,
       │                no route calls them yet
       │
       ├────────────► PostgreSQL
       │              • User data
       │              • Badge definitions
       │              • Earned badges
       │
       ├────────────► Privy
       │              • Authentication
       │              • User management
       │
       └────────────► Stellar Expert
                      • Block explorer
                      • Public verification
```

---

**Visual Architecture Guide**
*On-Chain Badge System for LancePay*
*Last Updated: regenerated from app/api/badges, app/api/users/[id]/badges, app/api/admin/badges and lib/badges.ts*
