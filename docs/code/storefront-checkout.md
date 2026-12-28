# Checkout

`/checkout/` is the owner-authored reference design, implemented 1:1. Its spec is
the Claude Design file `Checkout.dc.html`, from the same project as the product
detail page (`Product Details.dc.html`).

Like the PDP, it is **deliberately released from Variante B**. Read
[storefront-design-system.md](./storefront-design-system.md) § The product detail
page first: the same rule applies here, for the same reason, and the same three
things carry over from the site and nothing else —

- the brand accent `#2e4699`, standing in for the reference's own `accentColor`
  prop (`oklch(0.45 0.17 272)`);
- the ink / tint / hairline palette;
- the two-paint focus ring, and the 48px target rule (see below — it survives
  without deforming the design).

Everything else is the reference design's language: Instrument Sans via
`--font-pdp`, sub-16px secondary text, its own radii (14px step card, 16px
overview panel, 12px option card, 10px control) and its own spacing.
**Do not "correct" the checkout back toward Variante B tokens.**

## One page, two entry points

The whole of "direct product or cart" lives in `resolveCheckout()`
(`src/lib/checkout-resolve.ts`; the wire format and estimate stay in
`src/lib/checkout.ts`). It reads both shapes into one `CheckoutItem[]`, so
nothing in the page branches on where the request came from — only on **how
many** items came with it.

```text
# One product, configured on its detail page: GET, the format
# request-config.ts already defines, so a PDP can point here unchanged.
/checkout/?product=<slug>&question.<questionKey>=…
          &addon=<addonId>&package=<code>&from=YYYY-MM-DD&to=YYYY-MM-DD&qty=<1..10>

# Several products, from a cart: POST, same field names, one `item.<n>.` prefix.
POST /checkout/
  item.0.product=<slug>&item.0.question.piano=3&item.0.qty=2
  &item.1.product=<slug>&item.1.package=7-days
```

The keys are English because a wire format is code, not content — nobody reads it
but a program. (Public SEO route paths are the opposite case and stay Italian; see the
RULES section of AGENTS.md.)

**The cart POSTs.** A multi-item request outgrows a URL, and none of it belongs in
browser history. It is a NATIVE form post of hidden inputs, not a `fetch`, so it
still works with JavaScript off; `readRequestParams()` normalises the `FormData`
into `URLSearchParams` so everything downstream reads one shape and cannot tell a
POST from a GET. Astro's default `security.checkOrigin` rejects a cross-origin
post with a 403 before any of this runs — verified.

The trade-off accepted: a POSTed checkout is not bookmarkable and a refresh
re-submits. That is the right way round for a page that is `no-store`, `noindex`
and built out of one person's details. A server-side draft (`POST` → persist →
`303` to `/checkout/<id>`) removes even that, and is the next step when the orders
endpoint lands.

The prefix is the **only** addition — a cart never needs a second vocabulary,
and `resolveRequest()` runs unmodified on each per-item slice. Rules:

- Indices **group and order** only; they are not preserved. A cart that removed
  its middle item does not have to renumber the rest.
- If any `item.<n>.` key is present the un-prefixed keys are ignored, so the two
  forms can never half-merge into one hybrid item.
- A group with no `product` is dropped. An unknown or unpublished slug is
  dropped too, rather than rendered as an unavailable row: the customer cannot
  act on it here, and a checkout showing a product we cannot rent is worse than
  one showing fewer.
- **Only a 404 (or a 400/422 refusing the slug itself) is "unknown".** A 5xx,
  a 429 or a dropped connection says nothing about whether the product exists,
  so `getProductBySlug()` throws instead of returning `null`, and the line is
  counted in `Checkout.unavailable` — never dropped. `blocked` becomes
  `unavailable`, the confirm CTA is replaced by "Non riusciamo a caricare tutta
  la richiesta" with a **Riprova** that re-sends the exact request (a form with
  the same method and fields, `CheckoutRetryForm.astro`), and if nothing at all
  could be read the body shows that notice instead of "nothing to confirm".
- Each slug is looked up in the **request's language** — the language the link
  was written in — because a slug is unique per language only. Each order line
  also sends `productId`, which the server prefers over the slug.
- `MAX_ITEMS` (20) bounds the fan-out. Not a business limit — each item costs one
  product read, so an unbounded index would let a crafted URL fan out into
  arbitrarily many API calls.

The overview renders one item **expanded** (there is nothing to compare it
against, and hiding its dates behind a disclosure would be hiding the whole
order) and several as collapsible rows with their own subtotals — exactly the
reference design's two shapes.

**That repointing has since happened.** The product page's form now targets
`/checkout/` directly — "Richiedi il noleggio" is a book-now and goes straight to
confirmation with its one product — and its second button overrides the target with
`formaction={routes.cart}` to add to the cart instead. Both entry points therefore
exercise the two shapes above, and neither needed a new field name:
[storefront-cart.md](./storefront-cart.md).

## Not one Italian word in the code

Every Italian string the checkout shows comes from `src/lib/labels.ts`, keyed by
an English identifier: a component asks for `t('storePickup')` and never contains
"Ritiro in sede". A delivery option's `id` doubles as its label key, so
`storePickup` / `storePickupDetail` / `storePickupShort` resolve the name, the
sub-line and the order-overview row from the one token.

The mechanism is `createLabels()` in `@mia/i18n`, and the fallback order is
**requested language → the `en` entry → the key humanised** (`sameAddress` →
"Same address"), so a missing translation degrades instead of blanking a page.
That is the one difference from `enum-labels.ts` in the same package, which is
deliberately exhaustive and has NO fallback because a new pgEnum member must fail
`tsc` until every registered language exists. The key type is `keyof` the catalog either way,
so a misspelled key does not compile.

The page script holds no Italian either. It cannot import `t` — that would put the
whole catalog in the browser bundle — so the ~17 words it needs at click time ship
as a JSON island (`SCRIPT_LABELS`, rendered `<script type="application/json">`),
and the delivery names ride on their own cards as data attributes. The
"Grazie {name}!" greeting carries its template in `data-greeting-template` for the
same reason.

## Pricing is a display estimate

Same status as the PDP's order panel, and the same rules — the owner's:

- A rental **is its package**. The package price is the price for that duration,
  and a rental with no package picked has no price at all.
- A fixed product **is its base price**. There is nothing to configure on a
  product and so nothing to modify its rate.
- A rental-mode add-on is priced on its own terms: `price × quantity ×` the
  package duration read in the add-on's unit, rounded up to a whole unit. A
  fixed-mode add-on is charged once.
- Add-ons come only from the URL, and only up to the quantity the back office
  allowed on each.

`estimate()` in `src/lib/checkout.ts` reads a **`ResolvedRequest`**, not the URL.
That is why `ResolvedEntry` grew an `amount: number` field: `resolveRequest()` has
already dropped everything that is not a real option, and a second walk over the
product to recover the numbers would be a second chance to disagree with it.

**A rental with no package cannot be priced**, and that is the only unpriceable
state left:

- the qualifier under the total reads `stima · scegli un pacchetto` instead of
  `IVA inclusa`;
- the figure shown is `0,00 €` and means nothing, so the confirm CTA is replaced
  by a notice pointing back at the product page.

The **return date is derived**, never sent: `resolvePeriod()` in `@mia/pricing`
turns the start and the package's duration into the end, and the server writes
that same computation onto the order. A start of 10 September on a 3-day package
returns on 13 September. An hour package additionally asks for a start time and
can roll past midnight.

## The frame and the stepper

The page follows the miamedicalitalia.it checkout, with its faults fixed. No
breadcrumb, no "Checkout" H1: on the `bg-page` tint, a "← Indietro" link, the step
row (`CheckoutProgress.astro`), then ONE step at a time with its title as the page
heading plus a one-line subtitle (`CheckoutStep.astro`). The review of what was typed
is the last step's job ("Consegna a" / "Ti chiamiamo" cards with a "Modifica" that
goes to that step), not a collapsed header per step.

Three steps for a sale — details, delivery, confirm. A rental adds **Contratto**
as step 3 and confirmation moves to 4 (`context.contractStep` /
`context.confirmStep`); the contract step is in
[contracts.md](./contracts.md) § Signed at checkout.

`data-state` on each `<section data-step>` — `todo` / `active` / `done` — is the
switch the page script writes; the step row's items get the same value from the same
rule (`steps.ts`), and `hidden` is set on every section but the open one. What a
state looks like is CSS (data variants). A done step in the row is pressable and goes
to that step (going forward past the open step runs its gate first); todo and active
are indicators only.

"Indietro" is the link to where the request came from on step 1 (the cart after a
POST, else the product page) and the previous step afterwards — never gated. A step
change scrolls the frame top (`data-checkout-top`) into view and focuses the heading.

**Layout.** From `wide`: the form column (max 40rem) and the sticky summary card
(24rem) at the right. Below: header, then the summary as a closed bar ("Il tuo ordine
· €80,00 ▾") that opens the same card, then the step. It is ONE DOM
(`CheckoutOverview.astro`): `data-collapsed` on the aside hides the body below `wide`
only, and the inline script in `pages/checkout.astro` sets it before first paint. The
bar's figure is the constant items total; everything `summary.ts` repaints exists
once, in the body.

**Summary card.** Item rows (thumbnail, name, "Dal 16 dicembre al 31 dicembre · ×1" or
just "×qty" for a sale, price), "Totale noleggio" ("Totale" unless every item is a
rental), the transport row once a delivery is chosen, "Da pagare oggi" (the items
total for card, €0,00 for pay on delivery — `data-overview-pay-now`) and the footnote
in a green box.

**Card or information — one rule** (written in `components/checkout/styles.ts` too).
A CARD is something you _choose_: white, hair border, a hover border, selected =
accent border on an accent-tint background. Delivery options, branches and payment
options are cards. INFORMATION is not a card: flat on the page tint, no white box, no
border, no shadow; structure comes from hairlines and type. The review summary and
"Cosa succede dopo" are information. Notices (a placed order, an error) are a state
and keep their box.

**Last step.** Under the 26px page heading, two ~20px sections (`SECTION_HEADING`):

- **Riepilogo** — a flat definition list between hairlines: Consegna (an icon that
  follows the method, truck or shop; the method and the joined address or branch) and
  Contatto (name, phone, email), each with a quiet "Modifica" text link
  (`data-step-edit`). Below `mid` the label sits above the value, Modifica top-right.
  `summary.ts` fills the `data-review` fields and swaps the icon.
- **Come vuoi pagare** — two payment cards side by side from `mid` (stacked below),
  each a 48px accent-tint tile holding a two-tone illustration
  (`PaymentIllustration.astro`: bank card / banknote and coin), a title and ONE short
  line ("Visa, Mastercard · pagina sicura Nexi"; "Contanti o carta, al corriere" or
  "In negozio, al ritiro" by delivery). Radio semantics and hooks unchanged.
- then "Cosa succede dopo" — two server-rendered numbered lists, one per payment
  method, swapped by `payment-method.ts` (`data-next-steps`) — and the CTA.

### Without JavaScript it is still a complete path

The steps are server-rendered **open** and the "Continua" buttons
server-rendered **hidden**. A small synchronous `is:inline` script flips that
during parse, before first paint — which is what keeps the enhanced page from
flashing every step open, and what leaves the no-JS page as one long readable
form rather than two-thirds of a form behind buttons that do nothing.

"Pay and Confirm" is a `<button>`: it places the order and sends the browser to
the payment gateway, which needs JavaScript; a `<noscript>` line says so. The
payment flow is in `docs/code/online-payments.md`.

Nothing the customer types here ever enters a URL.

### The 48px target rule survives

The project minimum target is 48×48 (tremor and reduced motor precision are the
norm in this audience, not the exception). The reference design paints several
controls smaller — a 33px "Modifica" pill, 44px identity chips, an 18px
checkbox — and forcing those to 48 square deforms the layout: an 18px checkbox
becomes a 48px block and the delivery panel falls apart.

So the two are separated. `.checkout` releases buttons and checkboxes from the
base `min-height`/`min-width`, and **`.target-48` puts a centred, invisible
48×48 hit area back** over the painted control. Nothing about the paint changes
and nothing about the target size is lost.

## Step 1: identity first

"Chi sta noleggiando?" ("Chi sta acquistando?" when nothing is rented) opens the
step: Privato / Azienda / Turista as three equal bordered buttons (`CHIP`, selected =
accent border and tint; the ids and order are ours). Then Nome/Cognome and
Telefono/Email (two-up from `mid`), then the fiscal block of the chosen identity.
Fields are white (`FIELD_INPUT` in `components/checkout/styles.ts` — the shared
`styles/fields` stays untouched), required ones carry a red `*` (decoration; the input
has `aria-required`), optional ones say "(facoltativo)". Placeholders are "Es. …"
examples, never a sample that looks typed; names stay empty. Only two help lines
exist: under the phone and under the codice fiscale (private only). The notes box left
step 1 for the end of step 2.

## Step 2 asks two questions, and says so

```text
[ Consegna e ritiro all'indirizzo ]  [ Ritiro in sede ]   ← two cards, side by side
  da €14,50                            GRATIS               (one column under 22rem)

(home)   transport note in a tinted box
         Inserisci l'indirizzo di consegna      ← CheckoutAddressFields.astro
         street · unit · city + CAP · province
(pickup) which branch
☑ Ritiriamo allo stesso indirizzo               ← CheckoutReturn.astro, rentals only
Note (facoltative)                              ← CheckoutNotes.astro
[ Continua ]                                    ← belongs to the STEP
```

The cards sit in an `@container`, so the two-up rule follows the step column's own
width, not the viewport. Each card's panel opens BELOW the cards
(`data-delivery-panel="<id>"`), not inside the card.

**Only when something is rented.** `hasRental` in the page frontmatter —
`items.some((item) => item.product.pricing.mode === 'rental')`. A purchase has no
return question. The script treats `returnSame === null` as "this order has no
return", so nothing is guarded twice. `some`, not `every`: a mixed request with one
rented line still has a collection to arrange.

**One question for both methods.** A home delivery is collected, a branch collection
is brought back, so it is one checkbox; only the wording swaps from
`data-label-home` / `data-label-pickup` in `selectDelivery`
(`homeDelivery` → "Ritiriamo allo stesso indirizzo", `storePickup` → "Riconsegna alla
stessa sede"). Ticked is the server-rendered default; re-ticking **clears** the typed
return address. That address stays one free-text line.

**The "Continua" button sits in the step's own slot,** after everything it commits.

## The delivery address is five controls, one string on the wire

```text
street  "Via Roma 10"       unit "Scala B, piano 2"      (optional)
CAP     "00100"             city "Roma"    province "RM"
        ↓ joinAddress()  (scripts/checkout/address.ts)
→ POST /api/orders
  delivery.address = { line1: "Via Roma 10, Scala B, piano 2\n00100 Roma (RM)" }
```

Fields are `deliveryStreet`, `deliveryUnit`, `deliveryCity`, `deliveryPostalCode`,
`deliveryProvince` (+ `deliveryProvinceOther`); their `name`s are `delivery-street`,
`delivery-unit`, … with the `address-line1` / `address-line2` / `address-level2` /
`postal-code` / `address-level1` autocomplete tokens. The wire format did not change:
`context.value('address')` joins the controls on every read, so the order body, the
review card, the summary and the contract preview all see the same string, and the
same input always joins to the same string (a re-join cannot invalidate a signature).

- **Province** is a select: Roma (RM), Firenze (FI), Altra provincia. "Altra
  provincia" reveals a text input (required; the typed text goes in the brackets).
- **Gates** (`gates.ts`, `homeGates`): street, city, province and CAP — exactly five
  digits (`isPostalCode`) — are each required while home delivery is chosen, and each
  is marked and focused when missing. The server's six-character floor on the joined
  string is met by construction. A 422 on `delivery.address.line1` marks the street.
- **Prefill** (`prefill.ts`): an old order holds ONE string. It goes into the street
  field on one line (newlines become ", "); city, CAP and province are left for the
  customer and their gates ask for them. Resume (`resume.ts`) only re-posts the cart
  and never touches the address.

### What used to be here

A regione → provincia → comune → CAP cascade — three filterable comboboxes over
~17,000 rows of committed ISTAT reference data, a CAP `datalist` per comune, and a
street field completing from HERE — plus the endpoints, the dataset build script and
the four tables underneath it.

All of it existed for one reason: **the delivery fee was keyed on the comune**, and
a picked comune is exact where a typed città is not. Names repeat across provinces
and 18% of Italian CAPs name more than one comune, so a guessed comune was a guessed
price.

The fee no longer depends on the address (`docs/code/delivery-fee.md`: highest of the
products' own fees, else a platform fallback). The structure was buying an exactness
no longer spent on anything, at the cost of four controls between the customer and a finished order,
so it went — `0003_drop_delivery_pricing_and_geography`. A per-kilometre fee will
geocode the free text rather than resolve a comune code.

## Deliberate deviations from the reference file

All business-driven, and all for the same reasons the PDP's are:

- **Copy is Italian**, and the fiscal fields follow from the identity chip: a
  private customer has a codice fiscale, a company has both a partita IVA and its
  own codice fiscale, a tourist has neither.

  Naming follows the project rule — **code is English, data is Italian** — with
  the one carve-out that Italian fiscal instruments are domain terms, not general
  wording, so they keep their Italian names in code and in the database:
  `codiceFiscale`, `partitaIva`, `companyCodiceFiscale` (and `codiceUnivoco` when
  e-invoicing lands). Everything general around them is English: the identity ids
  are `private` / `company` / `tourist`, and the Italian words come from the label
  catalog keyed by those same ids.

- **The delivery options are the site's own**, and the pickup points come from
  `LOCATIONS` (Roma, Firenze) rather than the reference's Amsterdam workshops.
- **Pickup is a choice, not a distribution.** The reference spreads the items
  across every store at once, which only makes sense for a multi-warehouse
  fleet; one order here is collected from one sede.
- **The options are radio groups**, not rows of plain buttons. Three buttons
  announce as three unrelated controls; `role="radiogroup"` + `role="radio"`
  announces the group and the position in it. That obliges the arrow keys to
  work, which the page script handles — native radios would give it for free,
  but the delivery options are whole cards with panels inside them, which an
  `<input>` cannot be.
- **The order overview shows the real product image**; the reference draws a
  diagonal-stripe pattern because it has no catalogue behind it.
- **The confirmation claims only what happened.** The reference promises a
  confirmation email with nothing behind it. This one is really sent, by
  `orders/service.place` once the transaction has committed, so the waiting panel
  says the order is waiting for payment, and — when the server reports
  `accountInvite: 'activate'` — that an activation link is waiting in the inbox.
  That last line stays hidden for a customer who was already signed in or whose
  account was activated long ago; telling them to activate it would read as the
  site not knowing who they are.
- **The sticky panel sits at 96px, not the reference's 24px**, and only from
  `wide` up. The reference page has no site chrome; this one has a sticky 83px
  header, and 24px parks the panel underneath it. Steps carry `scroll-mt-24` for
  the same reason.
- **An empty state exists.** The reference always has a cart behind it. Arriving
  with nothing resolvable is normal (a shared link, a product since unpublished)
  and must not be a dead end.
- The route is `/checkout/` — the loanword Italian e-commerce actually uses, and
  what the reference names this step. It is in `PRIVATE_ROUTES`: `noindex` and
  `no-store`, because the page is built out of one person's request.

## Step 3 records the order

The confirm step posts to `POST /api/orders`, which re-resolves and re-prices the
whole request from the catalogue before writing it. The wire format, the strictness
rules and the stored snapshot are documented in `docs/code/orders-placement.md`;
what matters on this page:

- **`estimate()` no longer owns the pricing rules.** They moved to
  `packages/pricing`, which the server prices the stored order with too — so the
  figure in the overview and the figure in `orders.total` are the same arithmetic.
  This module now only puts Italian words on the structured rows that come back.
- **Step 1 asks for no address at all.** The address belongs to the delivery and
  lives in step 2's home-delivery panel, as five fields joined into one text. Asking in step 1
  meant everyone typed a delivery address, including the customers collecting from a
  branch. A collected order stores no address at all.
- **Step 4 offers two payment cards** (`CheckoutPaymentMethod.astro`, radio
  semantics like the delivery cards; `scripts/checkout/payment-method.ts` owns
  `state.paymentMethod`): card (preselected) or "Pagamento alla consegna". The
  on-delivery detail follows the delivery (home: pay the courier at the door, cash
  or card; pickup: pay at the shop). The CTA reads "Confirm order" instead of
  "Pay and Confirm", the overview footnote becomes `onDeliveryFootnote[Carrier]`,
  and `paymentMethod` is sent with the order (`placementBody()` in `order-body.ts`;
  not in `draftBody`, which the contract preview shares). The answer to an
  `on_delivery` order has `payment: null`: no redirect, the confirmation view
  replaces the checkout, the lock record keeps `method`, and a reload shows the
  same view — never the form, never "Pay now".
- **With the card, the CTA is "Pay and Confirm".** The POST answers with the order number and
  where to pay; the browser goes to the gateway's page at once. The order is
  written first and holds its stock until paid or expired
  (`docs/code/online-payments.md`). The overview's footnote says what is paid now.
  A priced home delivery (`Checkout.homeDeliveryFee`, `data-home-delivery-fee`) is
  part of it: total and pay-now are goods + fee. Only an unpriced one says it is paid
  to the carrier. Rules: `docs/code/delivery-fee.md`.
- **Two gates replace the CTA rather than letting it fail.** A rental with no
  resolvable duration has a daily rate and no total; a line missing a required
  choice is one the API refuses. Either way the panel names what is missing and
  links back to the page where it can be fixed — see `Checkout.blocked`.

## The confirmation view

`components/checkout/OrderConfirmation.astro`, filled by `scripts/confirmation/`.
Used here for `on_delivery` and on `/payment/` for a paid card order.

```text
 POST /api/orders → 201        checkout.ts reads the overview and the form, and stores
                               a snapshot in sessionStorage under the order number
 on_delivery                   the whole checkout is hidden; the view takes its place
 card → gateway → /payment/    result.ts reads the snapshot by the paid order's number

 No snapshot (other tab or browser, link from an email)
                               number, timeline ending in "Consegna o ritiro", the
                               amount from the API, contact card; no lines, no address
 Order body unreadable         no number row
```

The snapshot is display-only: amounts are the strings the server rendered. It is
in `sessionStorage` because it holds an address and a phone. The timeline's steps
are chosen by `timeline.ts`. The call "within 2 working hours" is a promise the shop
made; `checkoutReview.call` says it before the order, so change both together. No step
claims an email; only `accountInvite: 'activate'` adds the activation line.

## One click, one order

Every `POST /api/orders` inserts an order, and nothing on the server de-duplicates
them, so the page makes a second POST for the same checkout impossible.
`scripts/checkout/placement-lock.ts` holds the state machine;
`submit-order.ts` turns an answer into the only fact that matters — may this be
sent again?

```text
                                          phase        record (localStorage, 30 min)
1. click "Pay and Confirm" / "Confirm order" sending      { sending }   CTA "Opening the payment page…"
   double-click / Enter / 2nd tab         ignored — the CTA already says it is sending;
                                          a 2nd tab shows the "uncertain" panel
2a. 201                                   placed       { placed, order }
    → this order's lines leave the cart (`lineKey` match), browser → gateway
    → Back from the gateway / reload      "waiting for payment" panel, same number,
                                          "Pay now" (a new attempt), no POST
    on_delivery: { placed, order, method: 'on_delivery' } → no redirect;
                                          confirmation view, now and after a reload
2b. 422 naming fields                     idle         (cleared)
    customer.email, delivery.address.line1
    → step 1 opens, email AND address marked, focus on email; "Continua"
      stays refused until the rejected answer changes
2c. 422 with no mappable field, 429       idle         (cleared)
    → "Non siamo riusciti a registrare la richiesta" + Riprova
    409 out_of_stock                      → the same panel, naming the sold-out product
2d. 5xx, 60 s timeout, dropped link       uncertain    { uncertain }
    → "Non sappiamo se la richiesta è arrivata": I miei ordini + phone,
      NO retry; a click on the CTA brings this panel back into view
```

Only a 4xx returns to `idle`, because the server refuses a body, a rate or a
route before it opens the transaction. Everything else can land after the commit
(the email and the contract run between the commit and the response), so a
retry there would be the second order. The one failure provably before sending
— `navigator.onLine === false` — shows the retryable error without posting.

The record is keyed by a hash of the line items, so it survives a reload and is
shared by every tab; the Web Locks API serialises two tabs clicking at once.
When another tab writes an outcome, this tab adopts it (placed → confirmation,
refused → back to idle). Storage that refuses to work degrades to a lock that
lasts as long as the page.

## Filled in for a signed-in customer

`scripts/checkout/prefill.ts` asks `GET /api/customer/order-prefill` once on load.

```text
 signed in, ordered before   name, email, phone   ← profile (last order where it has none)
                             type, fiscal fields  ← last CONFIRMED order
                             delivery address     ← last CONFIRMED order that had one
 signed out, or it fails     401 / timeout        → the form stays empty
```

Only an empty field the customer has not touched is written, and only before the
contract step. Unverified orders are never read: they were matched by email alone.

## Known gaps

- **An unpriced home delivery still leaves the customer without a cost.** When no
  product carries a fee and there is no platform fallback, the page keeps the old
  "paid to the carrier" copy and the promise to call (`docs/code/delivery-fee.md`).
  A priced delivery shows its amount and is charged online with the goods.
- **The delivery address is only shape-checked.** Street and city must be non-empty and
  the CAP five digits, but nothing checks that they belong together — the phone call is
  what catches it. Per-kilometre pricing will have to
  geocode this text, and some of it will not geocode.
- **The PDP's inline script still applies the pricing rules a second time**, in
  browser TypeScript, for its live estimate. This module and the server now share
  one implementation; the PDP is the remaining copy. Folding it onto
  `@mia/pricing` is the fix.
