/** Italian prices follow miamedicalitalia.it: the euro sign precedes the amount,
 * while Intl ordinarily places it after. Other currencies and locales retain Intl. */
export function formatMoney(amount: string | number, currency: string, locale: string): string {
  if (locale.toLowerCase().split('-')[0] === 'it' && currency === 'EUR') {
    return `€${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount))}`;
  }
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(Number(amount));
}

/** Formatter shape shared by browser callers that repaint amounts. */
export function moneyFormatter(locale: string, currency: string): { format: (amount: number) => string } {
  return { format: (amount) => formatMoney(amount, currency, locale) };
}
