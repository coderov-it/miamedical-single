# Production SQL hacks

Direct database changes, for what the admin panel cannot do or when it is faster.

- Back up first. This is real data.
- Change the values in quotes, and always keep the `WHERE`.
- `UPDATE 0` means nothing changed: wrong value, or the row is in another state.
- Emails are stored in lowercase.
- Nothing is written to the order timeline, so add a note on the order yourself.

## Customers

There is no customer screen in the admin, so SQL is the only way.

### Find a customer

```sql
SELECT email, first_name, last_name, phone, is_active, last_login_at
FROM customer_accounts
WHERE email ILIKE '%rossi%' OR last_name ILIKE '%rossi%';
```

### Ban a customer

They are signed out at once and cannot sign in. **They can still order as a guest.**

```sql
UPDATE customer_accounts SET is_active = false WHERE email = 'customer@example.com';
```

Unban:

```sql
UPDATE customer_accounts SET is_active = true WHERE email = 'customer@example.com';
```

### Create a customer

No password needed: they ask for a sign-in link on the website.

```sql
INSERT INTO customer_accounts (email, first_name, last_name, phone)
VALUES ('customer@example.com', 'Mario', 'Rossi', '+39 333 1234567');
```

### Change a customer's email

Old orders keep the old email. Check the spelling: whoever owns the new inbox can open
the account.

```sql
UPDATE customer_accounts SET email = 'new@example.com' WHERE email = 'customer@example.com';
```

### Remove a password and sign out everywhere

They come back in with an emailed sign-in link. Run both:

```sql
UPDATE customer_accounts SET password_hash = NULL WHERE email = 'customer@example.com';

DELETE FROM customer_sessions
WHERE customer_account_id = (SELECT id FROM customer_accounts WHERE email = 'customer@example.com');
```

### Give an order to a customer

For an order placed with the wrong email. That customer will see everything in it.

```sql
UPDATE orders
SET customer_account_id = c.id, customer_link_status = 'confirmed'
FROM customer_accounts c
WHERE c.email = 'customer@example.com' AND orders.number = 'MIA-2026-001042';
```

## Admin users

The admin panel does this too (Access page). Use SQL when you are locked out.

### List admins

```sql
SELECT email, full_name, is_superuser, is_active, last_login_at FROM admin_users ORDER BY email;
```

### Ban an admin

```sql
UPDATE admin_users SET is_active = false WHERE email = 'staff@example.com';
```

Set it to `true` to unban. Never ban the last superuser.

### Create a superuser

A password cannot be typed in SQL because it is stored hashed. This copies the password
of an admin you know, so sign in with that one and change it right away.

```sql
INSERT INTO admin_users (email, full_name, password_hash, is_superuser, email_verified_at)
SELECT 'new@example.com', 'New Admin', password_hash, true, now()
FROM admin_users WHERE email = 'known@example.com';
```

### Make an existing admin a superuser

```sql
UPDATE admin_users SET is_superuser = true WHERE email = 'staff@example.com';
```

### Nobody knows a password

Run this from the project, with `DATABASE_URL` pointing at the right database. It creates
the admin or resets their password, and makes them a superuser:

```sh
pnpm --filter @mia/server admin:create -- --email you@example.com --superuser
```

## Orders

### End an order

Skips pickup, the return check and the end-of-rental email. Cancel any extension that is
waiting for payment or signature first.

```sql
UPDATE orders SET status = 'fulfilled'
WHERE number = 'MIA-2026-001042' AND status IN ('delivered', 'out_for_pickup', 'pickup_missed');
```

For a rental, the product does not go back in stock by itself. See "Set the stock" below.

### Change a rental's dates

Overdue = end date before today. Do this only after the order is **Delivered**, and
not while an extension is waiting for payment or signature.

```sql
UPDATE order_items
SET configuration['rental']['startDate'] = '"2026-12-10"',
    configuration['rental']['endDate']   = '"2026-12-17"',
    configuration['rental']['duration']  = '7'
WHERE order_id = (SELECT id FROM orders WHERE number = 'MIA-2026-001042' AND status = 'delivered')
  AND configuration->>'pricingMode' = 'rental';
```

Write down the old dates first, to undo it. The signed contract keeps the old dates.

### Give more time to pay

Only before the order cancels itself (1 hour for a guest, 24 hours if signed in).

```sql
UPDATE orders
SET payment_due_at = now() + interval '3 days'
WHERE number = 'MIA-2026-001042' AND status = 'pending' AND payment_due_at IS NOT NULL;
```

### Undo a wrong status click

Clicked "Out for pickup" by mistake:

```sql
UPDATE orders
SET status = 'delivered'
WHERE number = 'MIA-2026-001042' AND status = 'out_for_pickup';
```

Clicked "Out for delivery" by mistake:

```sql
UPDATE orders
SET status = 'paid'
WHERE number = 'MIA-2026-001042' AND status = 'out_for_delivery';
```

Don't undo cancelled or refunded orders this way: their stock and money have already moved.

### Mark paid without a signed contract

Only when the money has really arrived: it counts as revenue at once. Not while the
customer is paying online.

```sql
UPDATE orders
SET status = 'paid', payment_status = 'paid'
WHERE number = 'MIA-2026-001042' AND status = 'pending' AND stock_taken;
```

### Reopen an expired contract link

Makes the link the customer already has work for 7 more days.

```sql
UPDATE contract_signing_tokens
SET expires_at = now() + interval '7 days'
WHERE consumed_at IS NULL
  AND contract_id = (SELECT id FROM contracts WHERE number = 'CTR-NUMBER' AND status IN ('sent', 'viewed'));
```

## Products

Find a product by the last part of its Italian page address. The website can take a few
minutes to show the change.

### Set the stock

```sql
UPDATE products SET stock = 5
WHERE id = (SELECT product_id FROM product_translations
            WHERE language_code = 'it' AND slug = 'product-slug');
```

### Hide a product

```sql
UPDATE products SET status = 'archived'
WHERE id = (SELECT product_id FROM product_translations
            WHERE language_code = 'it' AND slug = 'product-slug');
```

Set it to `active` to show it again.
