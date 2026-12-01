/**
 * The cart, server side: how a stored line becomes a priced row.
 *
 * The cart itself is CLIENT-side — there is no cart or orders endpoint on the API,
 * so a line lives in `localStorage` and the server holds none. But no price and no
 * product fact is ever taken from storage. A line records only what the customer
 * CHOSE (a slug plus their configuration); every title, label, line item and
 * amount is re-derived here by `resolveCart()`, a thin wrapper over the same
 * `resolveCheckout()` the checkout uses. Storage is a shopping list, not a receipt.
 *
 * That split is what makes a user-writable store safe: editing `localStorage` can
 * change which product you are asking about and how many, and nothing else. A
 * crafted `config` cannot invent an option — `resolveRequest()` drops everything
 * that is not a real one — and cannot invent a price, because no price crosses the
 * boundary inward.
 *
 * The browser-side half is `cart-store.ts`, which imports nothing on purpose.
 * Layout, the island, and the no-JavaScript path: docs/code/storefront-cart.md
 */
import { formatMoney, mediaUrl } from './api.ts';
import {
  CART_ITEM_PREFIX,
  CART_PRODUCT_FIELD,
  CART_QUANTITY_FIELD,
  CART_START_FIELD,
  type CartLine,
  MAX_CART_LINES,
  MAX_CART_QUANTITY,
  clampQuantity,
  lineKey,
} from './cart-store.ts';
import {
  type CheckoutItem,
  type EstimateLine,
  ITEM_PREFIX,
  type ItemFact,
  MAX_ITEMS,
  splitItemParams,
} from './checkout.ts';
import type { ProductDetail } from './catalog.ts';
import { resolveCheckout } from './checkout-resolve.ts';
import { getDeliveryFallback, homeDeliveryFee } from './delivery-fee.ts';
import { t } from './labels.ts';
import { localeForRequest, localeTag } from './i18n.ts';
import { FIELD, MAX_QUANTITY } from './request-config.ts';
import { todayInRome } from './rome-today.ts';
import { productPath } from './routes.ts';

/**
 * The drift guard `cart-store.ts` promises.
 *
 * That module cannot import the checkout's vocabulary — it has to stay free of
 * server imports — so it restates six values. These declarations make the
 * restatement checked: each annotation is a string or numeric LITERAL type, so if
 * `ITEM_PREFIX` is ever renamed to `line.` or `MAX_ITEMS` raised to 50, this file
 * stops type-checking and `astro check` says so. Nothing reads these bindings;
 * their whole job is to fail.
 */
const _itemPrefixAgrees: typeof CART_ITEM_PREFIX = ITEM_PREFIX;
const _productFieldAgrees: typeof CART_PRODUCT_FIELD = FIELD.product;
const _quantityFieldAgrees: typeof CART_QUANTITY_FIELD = FIELD.quantity;
const _startFieldAgrees: typeof CART_START_FIELD = FIELD.startDate;
const _maxLinesAgrees: typeof MAX_CART_LINES = MAX_ITEMS;
const _maxQuantityAgrees: typeof MAX_CART_QUANTITY = MAX_QUANTITY;
void _itemPrefixAgrees;
void _productFieldAgrees;
void _quantityFieldAgrees;
void _startFieldAgrees;
void _maxLinesAgrees;
void _maxQuantityAgrees;

/** One resolved row, shaped for the island. Everything here is server-derived. */
export interface CartLineView {
  /** Echoes `CartLine.id`, so the island can match a response to its row. */
  id: string;
  slug: string;
  title: string;
  href: string;
  /** The product's own currency, so the island can format its own arithmetic. */
  currency: string;
  /** Already through `mediaUrl()`. */
  thumbnail: string | null;
  thumbnailAlt: string;
  /** "Taglia M · Buono · Pacchetto weekend" — the one-line configuration recap. */
  summary: string;
  /**
   * The rental read as a RANGE — "Inizio 25/08/2026 → Riconsegna 01/09/2026" — so
   * the island can draw it as one booking instead of two unrelated columns.
   *
   * Split out here rather than found in `facts` by the island, because finding it
   * there would mean the island comparing Italian label strings, and it holds no
   * Italian at all. Null on a product with no period (a sale, or a rental with no
   * dates yet), in which case `facts` still carries whatever there is to say.
   */
  period: { fromLabel: string; from: string; toLabel: string; to: string } | null;
  /**
   * What neither the period nor a control on the card already says. Empty today:
   * the card's stepper states the quantity and the summary states the package.
   */
  facts: ItemFact[];
  lines: EstimateLine[];
  quantity: number;
  /** Formatted, at this quantity. */
  subtotal: string;
  /**
   * The row's total at quantity 1. The island multiplies this to repaint a stepper
   * press immediately, then the resolve response replaces it. It is the ONE number
   * the client is allowed to do arithmetic on, and a plain multiply is not a
   * pricing rule — every rule that decides WHAT to multiply already ran here.
   */
  unitTotal: number;
  total: number;
  /** The rental has no package picked, so there is nothing to price. */
  noPackage: boolean;
  /** A rental line — it comes back, so the cart's copy talks about a return leg. */
  rental: boolean;
  /** "/giorno", or empty. Appended to the figure the island formats itself. */
  unitSuffix: string;
}

export interface CartView {
  lines: CartLineView[];
  itemsTotal: number;
  /** Formatted `itemsTotal`, so the server-rendered total needs no client Intl. */
  itemsTotalLabel: string;
  /**
   * Formatted fee of a HOME delivery of this cart, or `null` while unpriced. The
   * cart does not know the delivery method yet, so this is the figure the
   * checkout will show if the customer picks delivery; collection stays free.
   * Display only — `dueToday` is untouched by it. See docs/code/delivery-fee.md.
   */
  homeDeliveryFeeLabel: string | null;
  noPackage: boolean;
  /** Any line is a rental. A sale-only cart is never collected again (CART-014). */
  hasRental: boolean;
  currency: string;
  /**
   * Today in Rome, ISO. A rental line stored with an earlier start is stale; the
   * island compares against this rather than the browser's clock, so the cart
   * and the checkout agree on the day.
   */
  today: string;
  /**
   * Lines whose product no longer resolves — unpublished, deleted, or a slug
   * someone typed into storage. Only a 404 puts a line here; a catalogue that
   * did not answer makes `resolveCart()` throw instead.
   *
   * The checkout DROPS these silently, on the reasoning that a product we cannot
   * rent is worse than one fewer row. The cart must not: this is the page where
   * the customer can still act, and a row that vanishes between visits with no
   * explanation reads as the site losing their choice. The island reports the
   * count and prunes the dead ids from storage.
   */
  droppedIds: string[];
}

/* --------------------------------------------------------- wire format --- */

/*
 * Only the READ direction lives here. There is deliberately no
 * `serializeCartLines()`: the write direction has exactly one caller, the island,
 * which needs the fields as rendered hidden `<input>`s rather than as a
 * `URLSearchParams` — so a server-side serialiser would be dead code that merely
 * looks like the authority on the format. The island builds them from
 * `CART_ITEM_PREFIX` and `CART_QUANTITY_FIELD`, which the drift guard above ties to
 * the checkout's own constants.
 */

/**
 * Something arrived in the URL.
 *
 * With JavaScript off, "Aggiungi alla richiesta" degrades to a plain GET of the
 * product page's form to `/cart/`, so the page must be able to render a line it
 * was handed rather than one it stored. The island reads the same params back into
 * storage on mount and then clears them from the URL, which is what keeps that
 * merge idempotent across a refresh.
 *
 * `splitItemParams()` accepts both the indexed and the un-prefixed single-item
 * form, so a hand-off from the product page and a whole cart read identically.
 */
export function cartLinesFromParams(params: URLSearchParams): CartLine[] {
  return splitItemParams(params).map((group, index) => {
    const quantity = clampQuantity(group.get(FIELD.quantity) ?? 1);

    // Quantity is held outside `config`, so strip it rather than store it twice.
    const config = new URLSearchParams(group);
    config.delete(FIELD.quantity);
    const serialized = config.toString();

    return {
      /* Derived from the configuration, not random: this runs during SSR too, and
         `Math.random()` here would make the server and client markup disagree on
         every keyed row. Deterministic also means a refresh of the same hand-off
         URL produces the same id, so the merge in the island stays idempotent. */
      id: `url-${index}-${hashConfig(lineKey(serialized))}`,
      config: serialized,
      quantity,
    };
  });
}

/** FNV-1a, 32-bit. Short, stable, and not a security boundary — just an id. */
function hashConfig(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/* ------------------------------------------------------------- resolve --- */

function toView(line: CartLine, item: CheckoutItem): CartLineView {
  const { product } = item;
  const { thumbnail } = product.media;

  /*
   * The card states each fact ONCE, and states the rental as a range.
   *
   * All four facts `buildFacts()` produces are handled here rather than left to
   * the island: start and return become `period`, which the card draws as
   * "from → to"; "Durata 7 giorni" is dropped because the row's own price caption
   * already says the package; and the quantity goes because the card's stepper
   * sits beside the amount it multiplies and states it as a control. `facts` is
   * therefore normally empty, and the card renders whatever is left generically —
   * it is the slot a future per-line fact arrives in. The checkout's review keeps
   * the full set: there, nothing else states them.
   *
   * The duration goes only when the summary REALLY says it: on an open-ended rental,
   * with no package picked, that fact is the only place the period appears.
   */
  const start = item.facts.find((fact) => fact.label === t('rentalStart'));
  const dropoff = item.facts.find((fact) => fact.label === t('returnDate'));
  const period =
    start && dropoff
      ? {
          fromLabel: start.label,
          from: start.value,
          toLabel: dropoff.label,
          to: dropoff.value,
        }
      : null;

  const rest = item.facts.filter((fact) => {
    if (fact === start || fact === dropoff) return period === null;
    if (fact.label === t('quantity')) return false;
    return !(fact.label === t('duration') && item.summary.includes(fact.value));
  });

  return {
    id: line.id,
    slug: product.slug,
    title: product.title,
    href: productPath(product.slug, {}, localeForRequest()),
    currency: product.pricing.currency,
    thumbnail: thumbnail ? mediaUrl(thumbnail.path) : null,
    thumbnailAlt: thumbnail?.alt ?? product.title,
    summary: item.summary,
    period,
    facts: rest,
    /* The "Quantità × 10" amount row goes too: the stepper is beside the figure it
       multiplies, and it is the only place the cart states a quantity. */
    lines: item.lines.filter((estimateLine) => estimateLine.label !== t('quantity')),
    quantity: line.quantity,
    subtotal: item.subtotal,
    /* `Number()` here and below: the island does one multiplication per stepper
       press to repaint immediately, and that needs a number. Every rule that
       decides WHAT to multiply has already run in exact money — see
       `estimate()` — so this is display arithmetic on a settled figure. */
    unitTotal: Number(item.total) / Math.max(1, line.quantity),
    total: Number(item.total),
    noPackage: item.noPackage,
    rental: product.pricing.mode === 'rental',
    unitSuffix: item.unitSuffix,
  };
}

/** A line that resolved: its view, and the product it was priced from. */
interface KeptLine {
  view: CartLineView;
  product: ProductDetail;
}

/**
 * Prices a cart, one `resolveCheckout()` per line. THROWS when the catalogue
 * cannot read a line — `droppedIds` is for products that are gone, never for
 * an outage.
 *
 * Per line rather than one call for the whole cart because ids have to survive:
 * `resolveCheckout()` drops what it cannot resolve, so a single call would return a
 * shorter list with no way to say WHICH row died — and the cart, unlike the
 * checkout, has to tell the customer. The reads still run in parallel and each line
 * costs exactly the one product read it would have cost anyway.
 */
export async function resolveCart(lines: CartLine[]): Promise<CartView> {
  const capped = lines.slice(0, MAX_CART_LINES);

  const resolved = await Promise.all(
    capped.map(async (line) => {
      const params = new URLSearchParams(line.config);
      params.set(FIELD.quantity, String(clampQuantity(line.quantity)));

      const { items, unavailable } = await resolveCheckout(params);
      /* An outage is not a dead product. Throwing fails the whole re-price, so
         the island keeps every stored line and the last figures it had, and says
         it could not update — instead of pruning a line that still exists. */
      if (unavailable > 0) throw new Error(`cart line ${line.id} could not be read`);
      const item = items[0];
      return item ? { view: toView(line, item), product: item.product } : { droppedId: line.id };
    }),
  );

  const kept = resolved.filter((entry): entry is KeptLine => 'view' in entry);
  const views = kept.map((entry) => entry.view);
  const droppedIds = resolved.flatMap((entry) => ('droppedId' in entry ? [entry.droppedId] : []));

  const fee = homeDeliveryFee(
    kept.map((entry) => entry.product),
    await getDeliveryFallback(),
  );
  const itemsTotal = views.reduce((sum, view) => sum + view.total, 0);

  /* The first resolved line's currency, exactly as `resolveCheckout()` picks it.
     "A cart has one currency" is an assumption inherited from the API — every
     product is priced in EUR today — not something this module can enforce. If
     mixed currencies ever arrive, summing `itemsTotal` is what breaks first. */
  const currency = views[0]?.currency ?? 'EUR';

  let feeLabel: string | null = null;
  if (fee !== null) {
    const amount = formatMoney(fee, currency, localeTag(localeForRequest()));
    feeLabel = t('deliveryFrom', { amount });
  }

  return {
    lines: views,
    itemsTotal,
    itemsTotalLabel: formatMoney(itemsTotal.toFixed(2), currency, localeTag(localeForRequest())),
    homeDeliveryFeeLabel: feeLabel,
    noPackage: views.some((view) => view.noPackage),
    hasRental: views.some((view) => view.rental),
    currency,
    today: todayInRome(),
    droppedIds,
  };
}

/* The island's words live beside this file; re-exported so callers keep one import. */
export { type CartCopy, cartCopy } from './cart-copy.ts';
