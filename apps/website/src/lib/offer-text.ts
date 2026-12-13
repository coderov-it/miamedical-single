import { unitLabel } from '@mia/i18n';
import { formatMoney } from './api.ts';
import { localeTag, translate, type SiteLocale } from './i18n.ts';
import type { ProductSummary } from './catalog.ts';

type RentalUnit = ProductSummary['pricing']['rentalUnit'];

/** Format a card or category offer; package totals have no rental unit. */
export function offerText(amount: string, currency: string, unit: RentalUnit, locale: SiteLocale, showFrom = true): string {
  let money = formatMoney(amount, currency, localeTag(locale));
  /* Italian cards print the euro sign first ("da €1,33/giorno"), as
     miamedicalitalia.it does; Intl's it-IT puts it after ("1,33 €"). Cards and
     tiles only: cart and checkout keep Intl's format. */
  if (locale === 'it' && currency === 'EUR') {
    money = `€${Number(amount).toLocaleString(localeTag(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (!showFrom) return money;
  if (unit) return translate(locale, 'catalog.tile.fromRate', { price: money, unit: unitLabel(unit, locale) });
  return translate(locale, 'catalog.tile.from', { price: money });
}

/** The marketing rate is per unit; the fallback package is a total. */
export function productOfferText(product: ProductSummary, locale: SiteLocale): string | null {
  const amount = product.pricing.marketingRate ?? product.pricing.fromPrice;
  if (amount === null) return null;
  let unit: RentalUnit = null;
  if (product.pricing.mode === 'rental' && product.pricing.marketingRate !== null) unit = product.pricing.rentalUnit;
  return offerText(amount, product.pricing.currency, unit, locale, product.pricing.mode === 'rental');
}
