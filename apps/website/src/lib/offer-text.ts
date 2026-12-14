import { unitLabel } from '@mia/i18n';
import { formatMoney } from './api.ts';
import { localeTag, translate, type SiteLocale } from './i18n.ts';
import type { ProductSummary } from './catalog.ts';

type RentalUnit = ProductSummary['pricing']['rentalUnit'];

/** Format a card or category offer; package totals have no rental unit. */
export function offerText(amount: string, currency: string, unit: RentalUnit, locale: SiteLocale, showFrom = true): string {
  const money = formatMoney(amount, currency, localeTag(locale));
  if (!showFrom) return money;
  if (unit) return translate(locale, 'catalog.tile.fromRate', { price: money, unit: unitLabel(unit, locale) });
  return translate(locale, 'catalog.tile.from', { price: money });
}

/** The marketing rate is per unit; the fallback package is a total. */
export function productOfferText(product: Pick<ProductSummary, 'pricing'>, locale: SiteLocale): string | null {
  const amount = product.pricing.marketingRate ?? product.pricing.fromPrice;
  if (amount === null) return null;
  let unit: RentalUnit = null;
  if (product.pricing.mode === 'rental' && product.pricing.marketingRate !== null) unit = product.pricing.rentalUnit;
  return offerText(amount, product.pricing.currency, unit, locale, product.pricing.mode === 'rental');
}
