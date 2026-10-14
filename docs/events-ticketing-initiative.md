# Acrux Events & Ticketing — approved initiative

Authority: Joe, Product Authority; architecture reviewed with Chett. Product scope and roadmap placement approved and recorded **2026-10-13** (America/Los_Angeles), from assignment attachment `31b34a33-2d53-45d0-86aa-6e30d7d2c65a`.

**Status on this isolated Events branch: DEVELOPMENT IMPLEMENTED / READY FOR PREVIEW & QA / PRODUCTION NOT AUTHORIZED.**

The original documentation-only approval is preserved in commit `f909dd3`. Joe subsequently authorized the full Development build; this record does not authorize canonical integration or final Events closure.

## Development authorization superseding the original documentation-only gate

Joe authorized complete bounded EV-1–EV-6 Development implementation on 2026-10-13 in attachment `fb57aa12-931f-4ad8-b1f4-ebbeba988d2e`. This isolated branch may implement, verify and correct all six boundaries without per-slice approval. The original approval record below is retained as history. Production, real payment/refund execution, provider/account changes, canonical integration and final closure remain unauthorized. Protected hosted operations require the established operator procedure. Current state: **DEVELOPMENT IMPLEMENTED / READY FOR PREVIEW & QA**. See [the integrated candidate](events/development-candidate.md) for evidence and limitations.

## Roadmap disposition and checkpoint

**Events & Ticketing** is the next approved reusable **Business Operations** module initiative in [the canonical roadmap](roadmap-state.json). The inspected roadmap uses Layers 1–6 and historical commerce slices 6.8–6.16; the module catalog names Events & Ticketing without a numeric module identifier. No suitable cross-module numbering convention is established. Keep this canonical name, with **EV-1 through EV-6 as working implementation labels**, not permanent layer identifiers or six platform engines. Do not assign L6-S12 or renumber existing records.

Canonical branch: `product/layer3-public-entry`. Starting closure commit: `20a03a1449227fd2f4689be53555a0b693e67ef3`. Latest completed slice: [L6-S11 — External Media Library Integration](layer-6/l6-s11-canonical-closure.json), Development closed with qualifications. S10, VOD Rental Lifecycle, S8B, S9 and all prior booking, commerce and operating-core records remain intact and closed as previously recorded. Roadmap selection does not reopen Layer 6 or authorize a build.

## Architecture and ownership

**NO CUSTOM SOFTWARE. ONLY CUSTOM USER EXPERIENCES.**

Events is configurable by independently operated businesses. Vega Dance+Lab is the Development reference business and full-experience acceptance context, not a hard-coded dependency. Each business configures events/performances, venues/layouts, categories/prices, sales availability/capacity, complimentary policies, holder assignments, staff operations, admission rules and customer presentation without changing application source.

| Owner | Authoritative responsibility |
| --- | --- |
| Business Core | Identity, ownership, tenant authority, roles and permissions; existing customer relationships. |
| Scheduling & Allocation | Time, space and capacity allocation, including shared venue conflicts and authoritative inventory correctness. Events supplies ticket/seating policy; no competing inventory owner. |
| Commerce | Products/offers, orders, frozen pricing, payment evidence, purchase recovery and financial refund coordination. |
| Shared fulfillment | Recoverable, idempotent purchase-to-ticket issuance coordination. |
| Events | Event definitions, performance configurations, ticket validity, admission credentials and redemption history. |
| Communications | Transactional ticket delivery and event notifications using existing messaging contracts. |
| Experience layer | Business-branded discovery and customer presentation through existing website/account capabilities. |

Preserve one authoritative owner for each state. Do not create another payment engine, identity system, generic entitlement ledger or Digital Front Door engine. Payment, allocation, fulfillment, ticket validity, credential validity and admission remain distinct outcomes.

## Complete approved product scope

- **Event management:** definitions, scheduled performances, descriptions, images, venues, publication, status, availability and event changes.
- **Venues and seating:** reusable venues and versioned layouts; sections/areas, rows/numbered seats, general admission, standing-room capacity, accessible seating, blocked/reserved areas and performance-specific arrangements. Preserve performance snapshots and sold assignments when reusable layouts change.
- **Categories and inventory:** business-configurable ticket types, pricing references, quantities, sales windows, assigned-seat inventory, GA capacity, temporary holds/expiration and complimentary allocations. Authoritative capacity must prevent concurrent overselling; quotas do not create extra capacity.
- **Commerce and issuance:** existing products/offers, frozen pricing, multi-ticket checkout, payment confirmation/recovery and refund coordination. Each issued ticket is one independently identifiable admission right for one performance; one purchase can issue multiple tickets. Preserve purchaser, holder, attendee, allocation, fulfillment and validity distinctions. Issuance is recoverable and idempotent.
- **Digital credentials:** retrievable, replaceable credentials suitable for QR scanning and authorized manual lookup, exposing no private customer information or account secrets. Credential replacement does not recreate the admission right.
- **Admission:** performance/event guest lists, narrowly authorized door staff, QR scanning and manual lookup through the same atomic redemption operation, duplicate denial and auditable corrections.
- **Operations:** cancellations, rescheduling, authorized seat moves and ticket reassignment, individual-ticket refunds and inventory consequences, attendee notifications and reporting. Distinguish sales, issued tickets, allocated capacity and actual attendance.
- **Customer experience:** discover events, select eligible tickets/seats, purchase through Commerce, retrieve digital tickets and present them for admission through existing Acrux website/account capabilities.

## Joe's five binding decisions

1. **Purchaser and attendee identity:** an authenticated purchaser can buy multiple tickets and assign individual tickets to attendees without Acrux accounts. Guest checkout is a separate future capability.
2. **Transfers and re-entry:** reassignment initially requires appropriate owner/staff authorization. Single admission is the default; corrections require appropriate authority and audit history. Customer self-service transfers are not required initially.
3. **Individual-ticket refunds:** the complete product supports selected-ticket refunds within a multi-ticket purchase. Other valid tickets remain independently usable. Coordinate financial consequences with Commerce, ticket validity and inventory.
4. **Shared venue conflicts:** classes and events cannot double-book exclusively allocated rooms or venue spaces. Reuse shared allocation/conflict-prevention responsibilities without competing scheduling authority.
5. **Door connectivity:** initial admission is online-only. QR and manual check-in use one atomic redemption operation. Connectivity loss must never be shown as a recorded admission. EV-5 must define the operational connectivity-loss procedure; EV-6 verifies it.

## Approved Development sequence

| Working label | Boundary | Acceptance objective |
| --- | --- | --- |
| **EV-1 — Events, Venues & Seating Charts** | Event/performance definitions, reusable venues, versioned layouts, sections, rows, seats, GA areas, scoped permissions, images and publication. | Independent businesses configure events and reusable layouts without source changes; layout changes preserve existing performance snapshots. |
| **EV-2 — Inventory & Allocation** | Assigned-seat/GA selection, authoritative inventory, quotas, temporary holds/expiration, complimentary allocation and shared venue conflicts. | Concurrent allocation cannot oversell seats/GA capacity; overlapping exclusive space use is prevented. |
| **EV-3 — Commerce & Ticket Fulfillment** | Ticket offers, multi-ticket checkout, payment confirmation/recovery, individual issuance and selected-ticket refunds. | Repeated requests and partial failures cannot duplicate tickets, lose paid obligations or corrupt inventory. |
| **EV-4 — Digital Tickets & Credentials** | Customer retrieval, QR credentials, secure validation references, credential replacement and authorized holder reassignment. | Tickets remain independently identifiable, assignable and valid; replacement invalidates the old credential without recreating the admission right. |
| **EV-5 — Door Admission & Operations** | QR/manual guest-list lookup, limited door permissions, atomic redemption, corrections, event reports and connectivity-loss procedure. | Concurrent QR/manual attempts cannot redeem a ticket twice; unconfirmed admission is never represented as recorded. |
| **EV-6 — Complete End-to-End Verification** | Integrated owner-to-customer-to-door verification of assigned seating, GA, refunds, cancellations, rescheduling, corrections and recovery. | The full Events experience works through the existing foundation with documented operating and release limitations. |

EV-1–EV-6 collectively deliver the complete product. EV-1 alone is not Events completion. The integrated scope includes transactional notifications, seat moves, cancellation/rescheduling and their allocation/financial consequences; those obligations cannot fall between slice boundaries.

## Existing technical prerequisites and qualifications

The following source-assessment findings are preserved from Joe's approved assignment; they are prerequisites, not newly verified implementation claims:

- Class scheduling does not yet supply a general assigned-seat allocator.
- Current Commerce checkout has single-participant assumptions requiring bounded extension.
- Current entitlement types do not directly represent multiple independently redeemable tickets.
- Ticket-aware partial refund behavior is not already established.
- Transactional message infrastructure exists but needs event-specific contracts.
- Venue conflicts must coordinate with existing class scheduling.
- Event imagery needs an appropriate supported image capability.

There is no confirmed foundational architectural blocker. Architectural alignment is not implementation completion. Live paid ticket sales require separately demonstrated Production payment readiness, accurate recovery, message delivery and operational safeguards; no existing closure is evidence that those Events conditions have passed.

## References and exclusions

Preserve the existing research and assessment; research informs functional completeness and does not authorize copying Eventbrite's platform. The following shared-workspace references follow the convention in [the operational resume](rooster-operational-resume.md):

- [Canonical architecture](../../docs/consumer-network-architecture.md).
- [Approved module catalog](../../docs/acrux-module-catalog.md).
- [Eventbrite Strata research](../../docs/strata-studies/eventbrite/Strata-Eventbrite-Operations-v1.md).
- [Eventbrite verification and migration acceptance](../../docs/strata-studies/eventbrite/Eventbrite-Verification-and-Migration-Acceptance-v1.md).
- [Astra's Eventbrite architecture evaluation](../../docs/strata-studies/eventbrite/Astra-Eventbrite-1.1-Revision-7-Evaluation.md).
- Astra's current source-level findings are carried above with provenance to Joe's assignment; the earlier Eventbrite evaluation is not represented as a current source audit.

Exclude Eventbrite marketing products, advertising/campaign management, paid promotion networks, audience acquisition, newsletter campaign builders, broad CRM segmentation, loyalty campaigns and mandatory Consumer Network integration. **Marketing & Offers remains separate.** Event descriptions, publication, ticket availability and transactional communications remain Events responsibilities or declared integrations. Guest checkout, initial customer self-service transfers and offline admission are outside this initial delivery. No vendor-specific defaults or wholesale platform replacement is implied.

## Authorization and next gate

Joe's assignment `fb57aa12-931f-4ad8-b1f4-ebbeba988d2e` authorized the complete EV-1–EV-6 Development build, local verification and corrections. The isolated candidate is implemented and locally verified. Next: Joe and Chett Preview/QA review and the bounded hosted Development operator procedure in [the handoff](events/operator-handoff.md).

Production, real financial/provider execution, canonical integration and final Events closure remain unauthorized. Existing payment, rental and provider controls and all prior closures are preserved. No hosted migration or deployment was performed under this assignment.
