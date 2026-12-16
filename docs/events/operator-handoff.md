# Events hosted Development operator handoff — not executed

Joe and Chett approved the December 16 Milestone 1 configuration. Shelly operates protected credentials. The authorized fixture is `layer3-reuse-fixture / willow-events-m1` with four synthetic accounts (owner, door, buyer A and buyer B). Existing Willow is the read-only sibling control.

## Exact bounded action

1. Pin the reviewed correction on `build/events-ticketing-development` descending from `e832eb34`. Record the protected Vercel Preview ID and its API destination, the Render deployment ID, and the full source SHA from both providers. Both must serve the reviewed SHA before hosted tests. Changing or interrupting the shared Render service requires Joe and Chett's approval of the window and restoration plan. Scope the run to the existing Vega Development database `cjdoczrxcjynjhgpgqop`.
2. Inspect current definitions and grants for the existing booking email configuration/intents, recipient helper, pending-message and claim functions, and public projection role. Confirm the source prerequisites match `db/booking-email.sql`, `db/class-waitlist-email.sql`, `db/class-reminder.sql`, and `db/public-discovery.sql`. If the hosted definitions differ materially, return that difference for a bounded compatibility correction instead of replacing them blindly.
3. Verify the exact proposal checksum in `docs/events/migration-manifest.json`, then apply **only** `db/proposals/events-notices-and-discovery.sql` in its explicit transaction through the established protected Development migration procedure. Record its hosted migration identifier, execution time and resulting schema verification. This proposal changes no business rows, payments, tickets, provider bindings or credentials.
4. Confirm `events_enabled = false` for every configuration row. Existing `enabled`, senders, recipient allowlists and prior message records must remain unchanged. Confirm new functions are unavailable to `PUBLIC`, `anon` and `authenticated`; confirm the runtime can execute only the intended private enqueue/projection functions and cannot directly write the email table or read Auth contacts. Verify temporary role grants were removed.
5. Before fixture writes, verify authenticated access on the paired lane, disabled financial and delivery gates, an empty QA allowlist and the captured Willow baseline. Verify that the runtime can read the Events status projection and still cannot select the Core notice snapshot or account ID. Retain unrelated provider bindings, workers and existing publications. Keep notice intents and selected-ticket financial observations synthetic.

## Expected result

The existing runtime serves `/events.html` and authenticated `/api/events`, plus the published read-only route `/api/events/public/<studio-slug>`. Event transitions commit inventory/tickets/audit/request receipts and message intents atomically. The new message kinds are accepted by the existing queue, but no event provider delivery is enabled. Published discovery contains only event metadata; ticket credentials remain purchaser-scoped. Existing booking email behavior and closed module history are preserved.

## Bounded hosted QA after operator confirmation

Use separately authorized Development identities and synthetic events in a clearly designated test business/performance. Verify GA and assigned seats, two-device final-seat and QR/manual races, owner/door/member permissions, class-room conflicts, free/complimentary issuance, ticket replacement, cancellation/rescheduling and reporting. Confirm the actual camera workflow on the intended mobile browsers. Observe queued/review notice states without sending. Paid/refund state-machine evidence is already local; actual provider execution requires its own existing gate and is **not requested by this handoff**.

Event message sending also stays disabled. Any later recipient-allowlisted delivery test requires explicit operator approval, existing contact/sender authority and bounded provider scope; do not enable `events_enabled` as part of merely applying this proposal.

If application QA fails, preserve all created ticket/admission/financial evidence. Do not roll back by deleting business history or removing message kinds that existing rows use. Disable the preview lane through the established process and return the concrete fault for source correction.

No operator action, hosted migration, hosted deployment, production action or provider call has been performed by this assignment.
