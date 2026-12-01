# Rental Management

Status: plan, not built.

## Goal

One person is dedicated to rentals. Rental Management must be **enough** for them: every rental
job is done there, in as few clicks as possible, and the system does the remembering.
Orders, Contracts and Returns stay for everyone else.

Test for every feature: *does it save the rental manager a trip to another screen, a phone call,
or a thing to remember?* If not, it's out.

## The rental manager's day: today vs. planned

```text
job                                 today                               planned
----------------------------------  ----------------------------------  -----------------------------
1  Phone booking                    Orders > New order (OK)             "New rental" in Rent Mgmt
2  "Is a bed free on 10 Dec?"       ✗ can't answer: stock is 1 number   availability by date  (L, Q4)
3  Get contract signed              Order page / Contracts              inline on the rental row
4  Get paid                         Order page                          inline on the rental row
5  Plan tomorrow's deliveries       ✗ no list                           Agenda + driver sheet
6  Delivered / missed               Order page only                     next-step button, bulk
7  Remember who to call             ✗ in their head                     call log + morning digest
8  Extension asked                  Rent Mgmt → Order page to pay       inline
9  Patient no longer needs it       ✗ no "end early"                    End early
10 Equipment breaks at home         ✗ no swap                           Swap unit
11 Needs one more item (mattress)   ✗ new order, new contract           Add item to running rental
12 Plan pickups                     ✗ only a due date                   planned pickup day + Agenda
13 Mark pickups                     Order page; Rent Mgmt only last     next-step button, bulk
14 Check returned units             Returns page                        inline on the rental
15 Unit came back damaged           ✗ note only, no charge              Charge damages
16 Customer calls: "what do I have?" search by name/email               search by phone too, customer card
```

✗ = impossible today. These rows are the real value. The rest saves a screen change.

## Features

### New capabilities (things impossible today)

| # | Feature | What the manager does | Size |
| --- | --- | --- | --- |
| F1 | **End early** | Patient recovered, hospitalised or passed away: pick the return day. Due date moves, pickup goes on the Agenda, and the existing refund dialog opens if a refund is due (policy: Q1). | M |
| F2 | **Swap unit** | Broken wheelchair at home: "Swap". A replacement leaves stock, the faulty one goes to the repair queue on return, and the rental keeps running. Both moves land in the order timeline. | M |
| F3 | **Add item to running rental** | Add a mattress to a bed rental. Priced for the remaining days, signed as a contract addendum through the existing renewal-contract path, paid by link. | L |
| F4 | **Charge damages** | At the return check, "Needs attention" → pick from the contract's damage price list (`contracts/render.ts` `defaultDamages`). Taken from the deposit or sent as a payment link (Q2). | M |
| F5 | **Call log** | One-line notes with who and when: "no answer", "caregiver home after 15:00". The latest note shows on the row. Replaces the read-only `orders.notes`. | S |
| F6 | **Planned delivery / pickup day** | The day agreed on the phone, separate from the contract's due date. This is what drives the Agenda. | S |
| F7 | **Availability by date** | Pick product + dates → "2 free, 1 back on 9 Dec". A booking holds a unit only for its dates. Only if the client really double-books or turns customers away (Q4). | L |

### Never leave Rent Management

| # | Feature | Size |
| --- | --- | --- |
| F8 | **Next-step button on every row**: Out for delivery → Delivered → Out for pickup → Received → Check units. Missed moves ask for a note. | S |
| F9 | **Bulk actions**: tick rows → mark out for pickup / delivered, send reminders to everyone due tomorrow. | S |
| F10 | **Rental panel**: a click opens the order drawer with contract (send/copy link), payment (record / link), extension, return check and call log, all inline. | M |
| F11 | **New rental** button: opens the manual order wizard with rental preselected and returns to the list. | S |
| F12 | **Search by phone, name, address**, plus a customer card with all their past and current rentals. The lookup already exists for manual orders (`orders/list-repo.ts:163`). | S |

### Let the system remember

| # | Feature | Size |
| --- | --- | --- |
| F13 | **Agenda + driver sheet**: the day's deliveries and pickups with address, Google Maps link, `tel:` link and items. Printable, readable on a phone. | M |
| F14 | **Morning digest** (push + email to the rental manager): today's runs, overdue, unsigned, units to check. | S |
| F15 | **Customer picks the pickup day** from the reminder email. It fills F6 and saves a phone call per rental. | M |
| F16 | **Overdue alert** when a rental passes its due date (today the staff alert fires only at T−3). | S |

## The list itself (needed under all of the above)

The list today is not trustworthy, so fix it first:

- Only real rentals. Unpaid/undelivered orders never show as Overdue (`rentals/repo.ts:20-40`
  ignores `rentalStartedSql`). The 13 never-expiring phone orders get cleaned up (Q5).
- One row per order, with phone and address.
- Tabs by work: To do · To deliver · With customer · Due soon · To check · History.
- Wrong actions fixed: reminder/extend only once delivered, reminder names the right item and
  reports mail failures, no resend on signed contracts.

## Not building

Separate booking entity · multiple warehouses · contract clause editor · Cargos · WooCommerce ·
invoicing / Google Calendar sync (unless the client asks).

## Phases

```text
Phase 1  Trust + speed        clean list, F8 next-step, F9 bulk, F5 call log, F16 overdue alert
Phase 2  Never leave          F10 rental panel, F11 new rental, F12 search + customer card,
                              Returns folded in as the "To check" tab
Phase 3  Plan the day         F6 planned days, F13 agenda + driver sheet, F14 morning digest,
                              F15 customer picks pickup day
Phase 4  New capabilities     F1 end early, F2 swap, F4 damages, F3 add item
Phase 5  If confirmed         F7 availability by date
```

## Questions for the client

1. End early: refund the unused days, or are rental packages non-refundable?
2. Damages: taken from the deposit, or charged separately by payment link?
3. Do customers buy the item at the end of a rental (rent-to-buy)?
4. Have you turned a customer away, or double-booked, because you couldn't see future availability?
5. The unpaid phone orders from October: cancel them? Should unpaid phone orders expire?
6. Is the day enough for deliveries and pickups, or do you need time windows?
