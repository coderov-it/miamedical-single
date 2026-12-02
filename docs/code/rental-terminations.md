# Finishing a rental

When the rented aids come back, the operator marks the rental as finished. The order
becomes `received`, its units appear in the return check, and the customer signs an
end-of-rental document. Code: `modules/rental-terminations/`, one row per order in
`rental_terminations`, number `FIN-` + the order's number.

```text
 Normal: MIA-2026-001050, delivered
 1. "Start return"            POST /api/admin/rentals/:id/return  → out_for_pickup
 2. "Mark as finished"        POST /api/admin/rentals/:id/finish
                              ┌ one transaction ─────────────────────────────┐
                              │ order → received, timeline                    │
                              │ FIN-MIA-2026-001050 written                   │
                              └───────────────────────────────────────────────┘
                              → after commit: email with the signing link
 3. Return check              every unit waits for the technician (stock unchanged)
 4. customer opens the link   /sign-contract/?token=…&document=termination
                              GET  /api/rental-terminations/sign → viewed, nothing spent
 5. customer signs            POST /api/rental-terminations/sign → signed once
                              → timeline, operator + customer feed, email with the PDF
 6. technician decides units  last one → order fulfilled

 Also
   aids brought back by the customer    step 1 skipped: delivered → received
   finished from the order page         same move, same document and email
   email failed at step 2               timeline entry; "Send" from the row or the order
   WhatsApp instead of email            "Copy link": a new link in a box to copy; the emailed one still works
   order received before this existed   "Send" / "Copy link" write the document first
   signed twice (second tab or link)    409, nothing written
   link older than 30 days              410
```

Steps 3 and 5 do not wait for each other: the technician's check never depends on the
signature.

It is not a row of `contracts`: those gate payment and renewals through "the newest live
contract", which must never be the paper that ended the rental. Links are stored as
SHA-256 hashes in `signing_links`.

The document says what came back and when. It promises nothing about condition, and
points back at the rental contract for damage and deposit. Its wording
(`packages/templates/src/literal/contract/termination.ts`) was drafted for this system:
**it needs office sign-off**.
