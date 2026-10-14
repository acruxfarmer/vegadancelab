# Events hosted Development operator handoff — not executed

Authority requested for this next step is separate from the completed local Development build. Only Shelly/the established authorized operator may access protected hosted credentials. No unlocked credentials are assumed or included here.

## Exact bounded action

1. Confirm the target is the existing **Vega Development** application/database, never Production. Review source commit `c60521614246ab22034d0f85f67f160e95b3967a` on `build/events-ticketing-development`; do not merge into the canonical branch.
2. Inspect current definitions and grants for the existing booking email configuration/intents, recipient helper, pending-message and claim functions, and public projection role. Confirm the source prerequisites match `db/booking-email.sql`, `db/class-waitlist-email.sql`, `db/class-reminder.sql`, and `db/public-discovery.sql`. If the hosted definitions differ materially, return that difference for a bounded compatibility correction instead of replacing them blindly.
3. Verify the exact proposal checksum in `docs/events/migration-manifest.json`, then apply **only** `db/proposals/events-notices-and-discovery.sql` in its explicit transaction through the established protected Development migration procedure. Record its hosted migration identifier, execution time and resulting schema verification. This proposal changes no business rows, payments, tickets, provider bindings or credentials.
4. Confirm `events_enabled = false` for every configuration row. Existing `enabled`, senders, recipient allowlists and prior message records must remain unchanged. Confirm new functions are unavailable to `PUBLIC`, `anon` and `authenticated`; confirm the runtime can execute only the intended private enqueue/projection functions and cannot directly write the email table or read Auth contacts. Verify temporary role grants were removed.
5. Once the migration is confirmed and a Development preview/deployment is explicitly authorized, deploy the isolated source candidate through the existing lane. Keep payment/refund execution, protected rental playback and scoped rental verification disabled. Preserve Vimeo/YouTube connections. Do not create provider accounts, run sandbox transactions or merge canonical source.

## Expected result

The existing runtime serves `/events.html` and authenticated `/api/events`, plus the published read-only route `/api/events/public/<studio-slug>`. Event transitions commit inventory/tickets/audit/request receipts and message intents atomically. The new message kinds are accepted by the existing queue, but no event provider delivery is enabled. Published discovery contains only event metadata; ticket credentials remain purchaser-scoped. Existing booking email behavior and closed module history are preserved.

## Bounded hosted QA after operator confirmation

Use separately authorized Development identities and synthetic events in a clearly designated test business/performance. Verify GA and assigned seats, two-device final-seat and QR/manual races, owner/door/member permissions, class-room conflicts, free/complimentary issuance, ticket replacement, cancellation/rescheduling and reporting. Confirm the actual camera workflow on the intended mobile browsers. Observe queued/review notice states without sending. Paid/refund state-machine evidence is already local; actual provider execution requires its own existing gate and is **not requested by this handoff**.

Event message sending also stays disabled. Any later recipient-allowlisted delivery test requires explicit operator approval, existing contact/sender authority and bounded provider scope; do not enable `events_enabled` as part of merely applying this proposal.

If application QA fails, preserve all created ticket/admission/financial evidence. Do not roll back by deleting business history or removing message kinds that existing rows use. Disable the preview lane through the established process and return the concrete fault for source correction.

No operator action, hosted migration, hosted deployment, production action or provider call has been performed by this assignment.
