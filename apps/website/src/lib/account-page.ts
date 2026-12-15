/**
 * The account pages' browser-side copy and routes, resolved on the server.
 *
 * Every page under the customer area renders its list from `/api/customer/*`
 * in the browser, because the session is a cookie on the API's origin and this
 * app is a different host. That means the strings those scripts write into the
 * DOM cannot be `translate()`d where they are used — the script has no request
 * and no locale.
 *
 * So the server resolves them once and ships them as a JSON blob, exactly as the
 * product page and the checkout already do (`data-pdp-labels`,
 * `data-checkout-labels`). The ROUTES travel the same way and for the same
 * reason: `routes.account` is the Italian path, and an English page that
 * redirects there drops the reader out of their language.
 */
import { notificationKeys, notificationLabel } from '@mia/i18n';
import { NOTIFICATION_TYPES } from '@mia/validators';

import { LOCALES, translate, type SiteLocale } from './i18n.ts';
import { accountOrderPathTemplate, routePath } from './routes.ts';

/**
 * Every string the account island renders.
 *
 * ONE set, shared by all three shims, because they mount the same island and a
 * per-page list would let a screen reach a key its entry point never shipped —
 * a blank label that only appears when you arrive from the other page. The
 * four pages that are NOT the island keep declaring their own `keys`; nothing
 * about `<AccountCopy>` changes for them.
 *
 * It includes the `*.metaTitle` keys, which the server also uses for `<title>`:
 * a client-side navigation has to move the title too, and only the island can.
 *
 * Keys outside `account.` are reused verbatim from the checkout — the field
 * errors and the gate's count templates are the same sentences, and a second
 * translation of "Inserisci il tuo nome." is a second thing to keep in step.
 */
export const ACCOUNT_ISLAND_KEYS = [
  // shell
  'account.metaTitle',
  'account.loading',
  'account.order.loading',
  'account.orders.loading',
  'account.notifications.loading',
  'account.notifications.preferences.loading',
  'account.title',
  'account.signOut',
  'account.signOutConfirm.title',
  'account.signOutConfirm.cancel',
  'account.signOutConfirm.confirm',
  'account.myOrders',
  'account.genericError',
  'account.retry',
  'account.nav.overview',
  'breadcrumbs.label',
  // online payment
  'payNow',
  'orderAwaitingPayment',
  'account.order.payBy',
  'onDeliveryTitle',
  'account.order.onDeliveryDetail',
  'openingPayment',
  'payment.openFailed',
  'payAndConfirm',
  'account.extension.pendingPaymentOnline',
  'account.renewal.paymentOnline',
  'deliveryPaidToCarrier',
  'deliveryFromAtDoor',
  // notifications
  'account.notifications.metaTitle',
  'account.notifications.title',
  'account.notifications.empty',
  'account.notifications.emptyHint',
  'account.notifications.markAllRead',
  'account.notifications.markAllConfirm.one',
  'account.notifications.markAllConfirm.many',
  'account.notifications.markAllConfirm.cancel',
  'account.notifications.markAllConfirm.confirm',
  'account.notifications.unreadOne',
  'account.notifications.unreadMany',
  'account.notifications.loadMore',
  'account.notifications.new',
  'account.notifications.preferences.title',
  'account.notifications.preferences.hint',
  'account.notifications.preferences.show',
  'account.notifications.preferences.hide',
  'account.notifications.preferences.order',
  'account.notifications.preferences.rental',
  'account.notifications.preferences.contract',
  // profile
  'yourDetails',
  'firstName',
  'lastName',
  'account.whatsappNumber',
  'account.preferredLanguage',
  'account.save',
  'account.profileSaved',
  'errorFirstName',
  'errorLastName',
  'errorPhone',
  // password
  'account.password',
  'account.changePassword',
  'account.changePasswordNote',
  'account.setPassword',
  'account.setPasswordNote',
  'account.signIn.showPassword',
  'account.signIn.hidePassword',
  'account.currentPassword',
  'account.newPassword',
  'account.minChars',
  'account.savePassword',
  'account.passwordSaved',
  'account.passwordTooShort',
  'account.errorCurrentPassword',
  'account.wrongCurrentPassword',
  // the gate's live region
  'errorCountOne',
  'errorCountMany',
  // orders
  'account.orders.metaTitle',
  'account.orders.breadcrumb',
  'account.orders.empty',
  'account.orders.browse',
  'account.orders.itemOne',
  'account.orders.itemMany',
  'account.orders.verifyPrompt',
  'account.orders.confirm',
  'account.orders.reject',
  'account.orders.recent',
  'account.orders.all',
  'account.orders.viewAll',
  'account.summary.lastOrder',
  // signed contracts
  'account.contracts.title',
  'account.contracts.signedOn',
  'account.contracts.openPdf',
  'retry',
  // one order
  'account.order.metaTitle',
  'account.order.title',
  'account.order.placedOn',
  'account.order.subtotal',
  'account.order.storePickup',
  'account.order.pieces',
  'account.order.yourNotes',
  'account.order.unavailable',
  'account.order.backToOrders',
  // extending a rental
  'account.extension.title',
  'account.extension.loading',
  'account.extension.dueBack',
  'account.extension.extend',
  'account.extension.pick',
  'account.extension.pickError',
  'account.extension.pendingPayment',
  'account.extension.pendingSignature',
  'account.extension.withdraw',
  'account.extension.extendedTo',
  'account.extension.noOptions',
  'account.extension.hourly',
  'account.extension.closed',
  'account.extension.orderAgain',
  'account.extension.orderAgainItem',
  // the renewal modal — its contract step reuses the checkout's sentences
  'account.renewal.stepDuration',
  'account.renewal.stepContract',
  'account.renewal.stepConfirm',
  'account.renewal.summary',
  'account.renewal.currentEnd',
  'account.renewal.newEnd',
  'account.renewal.until',
  'account.renewal.pickToSee',
  'account.renewal.continue',
  'account.renewal.contractIntro',
  'account.renewal.changed',
  'account.renewal.confirmTitle',
  'account.renewal.period',
  'account.renewal.payment',
  'account.renewal.doneTitle',
  'account.renewal.doneDetail',
  'contract.title',
  'contract.signatureHint',
  'contract.clear',
  'contract.consent',
  'contract.errorSignature',
  'contract.errorConsent',
  'contract.signError',
  'edit',
  'checkoutContract.document',
  'checkoutContract.preparing',
  'checkoutContract.view',
  'checkoutContract.loadFailed',
  'checkoutContract.signHere',
  'checkoutContract.submit',
  'checkoutContract.signed',
  'checkoutContract.close',
  'checkoutContract.cancelTitle',
  'checkoutContract.cancelDetail',
  'checkoutContract.cancelConfirm',
  'checkoutContract.cancelKeep',
  'orderSummary',
  'homeDeliveryShort',
  'delivery',
  'total',
] as const;

/** Order states, in the storefront's softer wording — not the back office's. */
export const ORDER_STATUS_KEYS = [
  'pending',
  'paid',
  'out_for_delivery',
  'delivery_missed',
  'delivered',
  'out_for_pickup',
  'pickup_missed',
  'received',
  'fulfilled',
  'cancelled',
  'refunded',
] as const;

/**
 * Payment states. A SECOND map rather than more entries in the one above,
 * because the two enums share members — `paid` and `refunded` are in both —
 * and merging them would let a payment notice render an order-status word.
 */
export const PAYMENT_STATUS_KEYS = [
  'unpaid',
  'authorized',
  'paid',
  'partially_refunded',
  'refunded',
  'failed',
] as const;

/** The account paths the island navigates between, for ONE language. */
export interface AccountRouteSet {
  home: string;
  login: string;
  account: string;
  accountOrders: string;
  accountNotifications: string;
  catalog: string;
  /** Product pages are this prefix + slug + `/` — what "Order again" opens. */
  product: string;
  /** `{number}` stands in for the order number the island fills in. */
  orderDetail: string;
  /** Where the gateway returns to — "Pay now" falls back here when it is down. */
  paymentResult: string;
}

export interface AccountCopy {
  /** This request's language — the island asks the API for labels in it. */
  locale: SiteLocale;
  text: Record<string, string>;
  /** This request's language. */
  routes: AccountRouteSet;
  /**
   * The same paths in EVERY language, for the header's switcher.
   *
   * The switcher is server-rendered chrome and the screen is not, so after a
   * client-side hop it still points at the screen the reader ARRIVED on —
   * offering "Deutsch" on an order detail and landing them on the German order
   * LIST. `AccountApp` rewrites its hrefs from this on every screen change.
   * A few dozen strings; the alternative is chrome that lies.
   */
  languageRoutes: Record<string, AccountRouteSet>;
  status: Record<string, string>;
  payment: Record<string, string>;
  /**
   * One notification sentence per event type, with its `{placeholder}` slots
   * still standing.
   *
   * Resolved here rather than in the island for the reason the rest of this
   * blob exists — the browser has no request and no locale — and shipped as
   * TEMPLATES rather than finished strings because a notification's values
   * arrive over SSE long after this page was rendered. The island fills them
   * with the same `fill()` the order screens already use.
   *
   * Only this request's language travels, so the blob carries nine short pairs
   * and not the whole four-language catalogue.
   */
  notifications: Record<string, { title: string; body: string }>;
}

function accountRouteSet(locale: SiteLocale): AccountRouteSet {
  return {
    home: routePath(locale, 'home'),
    login: routePath(locale, 'login'),
    account: routePath(locale, 'account'),
    accountNotifications: routePath(locale, 'accountNotifications'),
    accountOrders: routePath(locale, 'accountOrders'),
    catalog: routePath(locale, 'catalog'),
    product: routePath(locale, 'product'),
    orderDetail: accountOrderPathTemplate(locale),
    paymentResult: routePath(locale, 'paymentResult'),
  };
}

/**
 * `keys` are FULL message keys, and the blob is keyed by the same strings.
 *
 * No `account.` prefix is added for the page: these scripts legitimately need
 * keys from outside that namespace — the order detail prints `total` and
 * `delivery`, which the checkout already owns — and a hidden prefix would make
 * those unreachable while looking like they worked.
 */
export function accountCopy(locale: SiteLocale, keys: readonly string[]): AccountCopy {
  const text: Record<string, string> = {};
  for (const key of keys) text[key] = translate(locale, key);

  const status: Record<string, string> = {};
  for (const key of ORDER_STATUS_KEYS) status[key] = translate(locale, `account.status.${key}`);

  const payment: Record<string, string> = {};
  for (const key of PAYMENT_STATUS_KEYS) {
    payment[key] = translate(locale, `account.paymentStatus.${key}`);
  }

  const notifications: Record<string, { title: string; body: string }> = {};
  for (const type of NOTIFICATION_TYPES) {
    const labelKeys = notificationKeys(type, 'customer');
    notifications[type] = {
      title: notificationLabel(labelKeys.title, locale),
      body: notificationLabel(labelKeys.body, locale),
    };
  }

  return {
    locale,
    text,
    notifications,
    routes: accountRouteSet(locale),
    languageRoutes: Object.fromEntries(LOCALES.map((code) => [code, accountRouteSet(code)])),
    status,
    payment,
  };
}
