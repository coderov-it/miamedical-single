/**
 * The single page -> permission mapping.
 *
 * Both the sidebar and the route guard read this table, so a link can never
 * drift from the checkpost behind it: if a page is locked, its nav entry
 * disappears; if a nav entry shows, following it works. Nav files carry
 * presentation only and never declare a permission of their own.
 *
 * `requiredAny` is OR — holding any one code opens the page. An empty array
 * means the page is open to any signed-in user.
 *
 * `superuserOnly` is the exception: no set of codes opens such a page.
 */

import { P } from '@mia/permissions';

import { routePatterns, routes } from './routes.ts';

export interface RouteAccess {
  readonly pattern: string;
  readonly requiredAny: readonly number[];
  readonly superuserOnly?: boolean;
}

export const ROUTE_ACCESS: readonly RouteAccess[] = [
  { pattern: routes.dashboard, requiredAny: [P.DASHBOARD_READ] },
  { pattern: routes.analytics, requiredAny: [P.ANALYTICS_READ] },

  { pattern: routes.products, requiredAny: [P.PRODUCT_READ] },
  { pattern: routes.productNew, requiredAny: [P.PRODUCT_CREATE] },
  { pattern: routePatterns.productDetail, requiredAny: [P.PRODUCT_READ] },

  { pattern: routes.categories, requiredAny: [P.CATEGORY_READ] },
  { pattern: routes.terms, requiredAny: [P.TERMS_READ] },

  { pattern: routes.rentals, requiredAny: [P.RENTAL_READ] },
  { pattern: routes.returns, requiredAny: [P.RETURN_READ] },
  { pattern: routes.payments, requiredAny: [P.PAYMENT_READ] },

  { pattern: routes.orders, requiredAny: [P.ORDER_READ] },
  { pattern: routes.orderNew, requiredAny: [P.ORDER_CREATE] },
  { pattern: routePatterns.orderDetail, requiredAny: [P.ORDER_READ] },
  { pattern: routes.contracts, requiredAny: [P.CONTRACT_READ] },
  { pattern: routes.contractNew, requiredAny: [P.CONTRACT_CREATE] },
  { pattern: routePatterns.contractDetail, requiredAny: [P.CONTRACT_READ] },
  { pattern: routes.carts, requiredAny: [P.ORDER_CART_READ] },
  { pattern: routes.orderDisputes, requiredAny: [P.ORDER_DISPUTE_READ] },

  { pattern: routes.blog, requiredAny: [P.BLOG_READ] },
  { pattern: routes.blogNew, requiredAny: [P.BLOG_CREATE] },
  { pattern: routePatterns.blogDetail, requiredAny: [P.BLOG_READ] },
  { pattern: routes.blogCategories, requiredAny: [P.BLOG_CATEGORY_READ] },
  { pattern: routes.privacyPolicy, requiredAny: [P.LEGAL_PAGE_READ] },

  { pattern: routes.settings, requiredAny: [P.SETTING_READ] },
  { pattern: routes.mediaOrphans, requiredAny: [P.MEDIA_READ] },

  // Bypasses the rules every other screen enforces, so no grant reaches it.
  { pattern: routes.superOperation, requiredAny: [], superuserOnly: true },

  // Reading the operator list is its own grant, not part of "can look around":
  // it names every account and everything each one can reach.
  { pattern: routes.adminUsers, requiredAny: [P.ADMIN_READ] },

  // Open to anyone signed in, and listed rather than left to the "unmapped
  // paths are open" default so the intent is on the record: your own name,
  // phone and password are yours whatever you were granted.
  { pattern: routes.profile, requiredAny: [] },

  // Same reasoning. What an operator is told about is decided when the row is
  // written — see ADMIN_EVENT_PERMISSION on the server — so a grant here would
  // re-answer a question already answered, and could only ever answer it
  // differently by being wrong.
  { pattern: routes.notifications, requiredAny: [] },
];

/**
 * Static segments beat `:param` ones, so `/products/new` resolves to its own
 * entry rather than to `/products/:id`. Scored rather than ordered because an
 * ordered list silently breaks the first time someone appends to it.
 */
function score(pattern: string): number {
  return pattern
    .split('/')
    .filter(Boolean)
    .reduce((total, segment) => total + (segment.startsWith(':') ? 1 : 3), 0);
}

function matches(pattern: string, pathname: string): boolean {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return false;
  return patternParts.every((part, i) => part.startsWith(':') || part === pathParts[i]);
}

/** The most specific matching entry, or undefined when nothing matches. */
export function resolveRouteAccess(pathname: string): RouteAccess | undefined {
  let best: RouteAccess | undefined;
  let bestScore = -1;

  for (const entry of ROUTE_ACCESS) {
    if (!matches(entry.pattern, pathname)) continue;
    const entryScore = score(entry.pattern);
    if (entryScore > bestScore) {
      best = entry;
      bestScore = entryScore;
    }
  }
  return best;
}

/** Whether a subject may open a path. Unmapped paths are open. */
export function canVisit(
  pathname: string,
  can: (code: number) => boolean,
  isSuperuser = false,
): boolean {
  const entry = resolveRouteAccess(pathname);
  if (!entry) return true;
  if (entry.superuserOnly) return isSuperuser;
  if (entry.requiredAny.length === 0) return true;
  return entry.requiredAny.some(can);
}
