# Super operations

Changes only a superuser may make, each with a reason and a history row.

## Walk: ban a customer

```
POST /api/admin/super-operations
  { operation: "customer.ban", customerId: "…", reason: "Fake orders" }

1. lock the account row, check it is active        → else 409, nothing written
2. is_active = false, sessions deleted, sign-in links spent
3. history row: before { active: true }, after { active: false }
4. → { data: { id } }
```

## Walk: a refused one

```
{ operation: "order.mark_paid", orderId, reason }   order holds no stock, shelf is empty

1. status pending → paid ... the stock take fails   → 409
2. whole transaction rolls back: no status, no event, no history row
```

Every operation is one transaction. `before`/`after` are read from the database,
hold only the fields concerned, and never a password hash. Order operations also
write to the order timeline (actor = the admin, note = the reason).

## Operations

| Operation                  | Allowed when                                 | Does                                                                                     |
| -------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `customer.create`          | address unused                               | account, not activated, no email                                                         |
| `customer.ban` / `unban`   | active / banned                              | `is_active`; ban signs out. A banned address cannot order as a guest (`account_blocked`) |
| `customer.change_email`    | address unused and different                 | signs out, spends sign-in links; old orders keep their address                           |
| `customer.remove_password` | has one                                      | removes it, signs out                                                                    |
| `order.end`                | delivered or in pickup, no open extension    | `fulfilled`; `restock` puts rented units back                                            |
| `order.change_dates`       | same, daily rentals only                     | start and end on every rented line                                                       |
| `order.extend_payment`     | online, pending, unpaid, has a deadline      | deadline = end of that day in Rome, later than now and than the old one                  |
| `order.undo_status`        | latest move is in `UNDO_TARGETS` (rules.ts)  | previous status; no stock move, no notification                                          |
| `order.mark_paid`          | pending, unpaid, no card payment in progress | `paid`/`paid`; skips the signed-contract check                                           |
| `order.assign_customer`    | account active and not the current one       | links it as `confirmed`                                                                  |

`order.undo_status` refuses: `delivered` once the rental was extended; `received`
once a unit was inspected or the end-of-rental document signed (an unsigned one
is deleted and re-issued on the next return).

## Info panel (admin)

Each action has "What it does / What to do" copy (`superOps.*What`, `*Step*`), keyed
from `actions.ts`; change it together with the rules above. From 64rem it sits beside
the form; narrower, it is a drawer held in `page.state`, so Back closes it.

## Code

`apps/server/src/modules/super-operations/`: `routes.ts` (`requireSuperuser`, not a
permission code), `service.ts` (the transaction), the `*-operations.ts` handlers,
`customer-options.ts` / `order-options.ts` (dropdowns list only rows the operation
accepts), `history-repo.ts`. Table `super_operations` is append-only.

Tests: `MIA_DB_TESTS=1` with a local `DATABASE_URL`, `*.integration.test.ts` there.
