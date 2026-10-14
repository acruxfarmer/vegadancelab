# Event-door connectivity procedure

Initial admission requires connectivity and a confirmed server response. QR and manual admission use the same locked redemption operation. Repeated identical requests retain their request identifier through the existing browser request journal.

1. When the connection fails or a request times out, pause that admission. The interface must say admission is unconfirmed. It must not show a successful offline scan or queue a presumed admission.
2. Keep the holder's ticket available. Restore connectivity, then retry the same QR or manual request. A committed earlier request returns its original result; a distinct attempt against a used ticket reports already admitted.
3. Check the current performance guest list. Use manual lookup if the camera is unavailable; manual lookup still needs connectivity. Confirm ticket identity and performance, not merely a matching name.
4. Escalate unresolved cases to the event lead. Do not treat a local screenshot, queued scan or missing response as confirmation.
5. If the event lead admits someone physically outside the system under a local emergency procedure, keep a separate incident note with ticket reference, time and staff identity. This is not an Acrux admission record. Once online, reconcile against current authoritative admission history. Only an authorized lead may make a reasoned correction; record provenance and avoid redeeming an already-used ticket as if it were unused.
6. Review duplicate, invalidated, refund and recovery exceptions in the performance report after the incident. Keep communications and financial outcomes separate from attendance.

Camera access requires browser permission and an appropriate secure context. Hardware QR readers can use Scanner input. Image scanning and manual lookup provide alternatives without creating a second admission path.
