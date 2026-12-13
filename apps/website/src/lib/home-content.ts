/**
 * Editorial copy for the home page, transcribed from the approved blueprint
 * (docs/blueprint/home.html).
 *
 * TEMPORARY — this belongs in the back office as page sections plus a governed
 * reviews source. See the "Known gaps" section of
 * docs/code/storefront-design-system.md.
 */
import { perUnitLabel } from '@mia/i18n';

import { formatMoney } from './api.ts';
import type { Category, ProductSummary } from './catalog.ts';
import { localeTag, translate, type SiteLocale } from './i18n.ts';
import { formatRating } from './rating.ts';
import { categorySlugs, PRODUCT_TYPES, productTypeImage, productTypeLabel, productTypeLede, selectProducts } from './product-types.ts';
import { catalogPath } from './routes.ts';

/**
 * The products shown in the hero showcase (3) and the "I più noleggiati"
 * grid (4), in a stable order.
 *
 * Editorially featured rentals come first — that flag is the back office's
 * only way to say "show this on the home page". Remaining slots are filled
 * with other rentals so the rail is never half empty on a fresh catalogue.
 */
export function selectHomeFeatured(products: ProductSummary[], limit = 3): ProductSummary[] {
  const rank = (product: ProductSummary) =>
    (product.pricing.mode === 'rental' ? 0 : 2) + (product.isFeatured ? 0 : 1);

  // Rentals first, editorially featured ones ahead of the rest, then sale items
  // to top up — a rail of one card on a young catalogue reads as broken.
  return [...products].sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}

export interface ProductOffer {
  /** "4,90 €" — already formatted for it-IT. */
  money: string;
  /** "al giorno", or null when the figure is a total rather than a rate. */
  unit: string | null;
}

/**
 * The home page's price line: big rate, small unit ("4,90 € al giorno").
 *
 * On a rental the rate is the back office's MARKETING copy; with none typed it
 * falls back to the cheapest package's total, which is a total, not a rate —
 * so it carries no unit. `null` only when the product has no figure at all.
 */
export function productOffer(
  product: ProductSummary,
  locale: SiteLocale = 'it',
): ProductOffer | null {
  const amount = product.pricing.marketingRate ?? product.pricing.fromPrice;
  if (amount === null) return null;
  const isRate = product.pricing.mode === 'rental' && product.pricing.marketingRate !== null;
  return {
    money: formatMoney(amount, product.pricing.currency, localeTag(locale)),
    unit: isRate ? perUnitLabel(product.pricing.rentalUnit, locale) : null,
  };
}

export function buildHomeSituations(categories: Category[], products: ProductSummary[], locale: SiteLocale) {
  return PRODUCT_TYPES.flatMap((type) => {
    const matches = selectProducts(products, categorySlugs(categories, type.categories));
    if (matches.length === 0) return [];
    const rates = matches.filter((product) =>
      product.pricing.mode === 'rental' && product.pricing.rentalUnit === 'day' && product.pricing.marketingRate !== null,
    );
    rates.sort((a, b) => Number(a.pricing.marketingRate) - Number(b.pricing.marketingRate));
    let offer: ProductOffer | null = null;
    if (rates[0]) offer = productOffer(rates[0], locale);
    return [{
      id: type.id,
      title: productTypeLabel(type, locale),
      description: productTypeLede(type, locale),
      image: productTypeImage(type, categories, matches),
      href: catalogPath({ type: type.id }, locale),
      count: matches.length,
      offer,
    }];
  });
}

export interface FaqItem {
  question: string;
  answer: string;
}

/** Shared support and homepage FAQ order. */
const SUPPORT_FAQ_KEYS = [
  'payment',
  'deposit',
  'deliveryCost',
  'hygiene',
  'extend',
  'unsuitable',
] as const;

function faqFrom(namespace: string, keys: readonly string[], locale: SiteLocale): FaqItem[] {
  return keys.map((key) => ({
    question: translate(locale, `${namespace}.${key}.q`),
    answer: translate(locale, `${namespace}.${key}.a`),
  }));
}

export function supportFaq(locale: SiteLocale): FaqItem[] {
  return faqFrom('support.faq', SUPPORT_FAQ_KEYS, locale);
}

/**
 * Aggregate rating, shown in the PDP order panel.
 *
 * The reviews are NOT a single platform's: they are collected from the social
 * profiles below and aggregated by hand, so the label must stay source-neutral.
 * Calling them "recensioni Google" would claim a Google-verified figure the
 * business does not have. This still needs a governed source before launch,
 * which is why it is deliberately absent from the pages' JSON-LD: a stale
 * aggregate rating in structured data is a Google policy problem, not just an
 * inaccuracy.
 */
export const REVIEW_AGGREGATE = {
  /** A number — `ratingText()` writes it in the reader's language. */
  rating: 4.9,
  /** The count is prose a customer reads — `home.reviews.count` carries it. */
  countKey: 'home.reviews.count',
  sources: ['Google Maps', 'Trustpilot', 'Facebook'],
} as const;

export function homeTestimonials(locale: SiteLocale) {
  return ['1', '2', '3'].map((key) => ({
    name: translate(locale, `home.testimonial.${key}.name`),
    text: translate(locale, `home.testimonial.${key}.text`),
  }));
}

/** A rating as the locale writes it: "4,9" in Italian, "4.9" in English. */
export function ratingText(value: number, locale: SiteLocale): string {
  return formatRating(value, localeTag(locale));
}
