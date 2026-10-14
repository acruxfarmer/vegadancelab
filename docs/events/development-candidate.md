# Events & Ticketing — Development candidate

**DEVELOPMENT IMPLEMENTED / READY FOR PREVIEW & QA**

Joe's full EV-1–EV-6 Development authorization: attachment `fb57aa12-931f-4ad8-b1f4-ebbeba988d2e`, 2026-10-13 (America/Los_Angeles). Architecture/product scope remains the [approved initiative](../events-ticketing-initiative.md). This is a candidate package, **not final closure**.

## Source and isolation

- Branch: `build/events-ticketing-development`.
- Canonical base and unchanged S11 closure: `20a03a1449227fd2f4689be53555a0b693e67ef3` on `product/layer3-public-entry`.
- Exact approved product documentation preserved in `f909dd3` before authorization updates.
- Integrated implementation commit: `c60521614246ab22034d0f85f67f160e95b3967a`.
- Evidence/package commit: the commit containing this record; obtain with `git log -1 --format=%H -- docs/events/development-candidate.md` (exact hash returned to Joe).
- Working directory: `D:/JOES WIP/ACRUX/Codex Projects/vega-events`.
- Original canonical worktree and its two approved uncommitted documentation files remain unchanged. No canonical merge, integration, push or deployment was performed.

## Complete implementation and reused responsibilities

The six [engineering checkpoints](implementation-checkpoints.md) cover event definitions and imagery; multi-area versioned venue layouts; assigned seating, accessible/blocked seats, GA and standing-room capacity; per-performance snapshots; category pricing/quotas/windows; holds, expiry, release and payment uncertainty; multi-ticket paid/free/complimentary purchases; individual ticket issuance; credential replacement and authorized holder reassignment; selected-ticket refunds; QR/manual admission and corrections; cancellation, rescheduling and seat moves; notices and reports.

Events uses the existing account/business authority, staff-role system, locked `app_state` transactions, `app_commands` deduplication, encrypted independent recovery outbox, Commerce offers/purchases/payment attempts, shared fulfillment dispatcher, financial refund-operation records, durable transactional email queue and session/request journal. It adds event-specific ownership inside the existing aggregate; it does not create another payment engine, customer database or generic entitlement ledger.

Class creation, duplication through its existing creation path, and editing now check Event-exclusive room occupancy. Event creation/rescheduling checks existing classes in the same business using the normalized existing location name. Inventory views are computed from one allocation set. Pending/unresolved payment allocations are not expired or silently released.

## Verification evidence

| Evidence class | Result | Record |
| --- | --- | --- |
| Local regression suite | **1,414 passed, 0 failed** | [Regression output](regression-tests.txt) |
| Targeted Events, notices and staff permissions | **24 passed, 0 failed** | [Targeted output](targeted-tests.txt) |
| Native restricted PostgreSQL | **13 checks passed** | [Database verification](database-verification.json) |
| Browser → real API/store → native PostgreSQL | **8 integrated scenarios passed, no page errors** | [Browser verification](browser-verification.json) |
| Existing allowlisted frontend build | Passed | [Build output](build.txt) |

The database proof uses a fresh local PostgreSQL 18.4 cluster and the restricted `vega_app_runtime` role with forced RLS. It demonstrates concurrent final-seat and GA holds, concurrent QR/manual redemption, duplicate-request fulfillment, business/door isolation, atomic receipt/notice rollback, safe public publication, and legacy application projections. The confirmed paid four-ticket purchase uses synthetic normalized financial evidence, the actual Commerce/fulfillment transitions and persisted records. Refunding one selected ticket leaves three independently admissible tickets. No provider executes a payment or refund.

Local tests also cover hold expiration, unresolved payment retention, frozen prices, failed issuance after confirmed payment followed by recovery, credential replacement, holder reassignment, seat moves, complimentary issuance, cancellation/rescheduling, and both directions of class/event room conflict.

Transactional notices cover purchase confirmation, ticket retrieval, cancellation, rescheduling and ticket changes. They use verified purchaser contact authority and the existing prepare/claim/lease/retry/finish infrastructure. Local delivery proof uses a synthetic adapter and records **provider accepted**, never delivered. It does not claim inbox delivery. Missing contact/sender authority produces review state. No provider credentials or configuration were changed.

Browser proof includes owner configuration/publication of both venue types; customer GA and specific-seat selection, Commerce free checkout and independent digital tickets; actual jsQR image decoding; manual guest search; duplicate denial; camera decoding using synthetic MediaStream frames; public discovery; and offline admission denial. The camera hardware itself is not verified.

Screenshots: [Owner](owner.png), [Customer mobile tickets](customer-mobile.png), [Door mobile](door-mobile.png), [Offline door](door-offline.png).

## Database proposal and release gates

[SQL proposal](../../db/proposals/events-notices-and-discovery.sql) and [checksum/application manifest](migration-manifest.json).

The proposal extends the existing email kind constraint, adds verified event-account recipient/enqueue contracts, adds a purchaser notice projection and anonymous published-event metadata projection, and extends the existing message preparation/claim functions. `booking_email_configuration.events_enabled` defaults to **false**. Existing booking delivery, sender settings and allowlists are preserved. Events state itself uses the existing aggregate and needs no separate inventory/admission tables.

Applied only to fresh synthetic local verification/preview databases. **Not applied to hosted Development or Production.** The [operator handoff](operator-handoff.md) describes the exact bounded migration, expected result and Preview QA sequence. It has not been executed.

## Preview

Current synthetic loopback preview: [Open Events & Tickets](http://127.0.0.1:59985/events.html?studio=local-theatre).

- Owner: `owner@local.test`.
- Customer: `member@local.test`.
- Door staff: `door@local.test`.
- Password for these local-only fixtures: `synthetic`.

The preview uses a separate synthetic business, not Vega's hosted data. This demonstrates business-neutral configuration. It includes a GA evening and an assigned-seat showcase. Free checkout is fully usable; paid categories can be configured but financial execution remains disabled. Anonymous discovery is visible before sign-in. No hosted Preview URL has been created. If the local process is stopped, restart with `node scripts/serve-events-preview.mjs`; it prints a fresh URL. The preview occupies local database port 55447; use a different `PG_TEST_PORT` for concurrent verification.

## Known limits and unverified scenarios

- Hosted Vega authentication, migration privileges, real-device camera permission/scanning and hosted concurrency/recovery remain Preview QA; local evidence is not substituted for them.
- Payments/refunds use existing disabled execution gates. Production tax/payment readiness, provider-backed recovery and real delivery are not demonstrated or enabled by these tests. The selected-ticket refund observation contract is server-only; no browser can supply financial evidence.
- Initial admission is online-only; use the [door connectivity procedure](door-connectivity-procedure.md). No offline success or queued presumed admission exists.
- Images are bounded PNG/JPEG uploads under 190 KB, stored with event metadata. No new media provider or video-contract misuse.
- Initial authorized seat moves preserve the ticket category and frozen price; cross-price exchanges are not introduced. Room identity uses the existing class location convention within each business, so operators must use matching physical-room names.
- Accountless attendees receive individual admission rights through the authenticated purchaser; notification links go to the verified purchaser account. Guest checkout and customer self-service transfers remain deferred.
- Verification has not established high-volume aggregate scale or cross-business physical-resource sharing. Venue allocation is business-scoped like the existing scheduling authority.
- Independent recovery intents are atomically captured locally; no B2 delivery or independent hosted restore was executed.

## Next review

Joe and Chett can review this local candidate now. Shelly's bounded hosted-Development migration procedure and safe Preview QA are the next protected steps. Recommend GA and assigned-seat checkout/issuance, two-device QR/manual races, camera permissions, selected-ticket refunds with controlled synthetic financial observations, venue conflicts, recipient authority and notification status checks.

**Production untouched. No live or Square Sandbox financial execution, provider operations, provider/account changes, canonical integration or final Events closure. Prior S10/S11, VOD, booking, Commerce, Communications and operating-core closure records remain unchanged.**
