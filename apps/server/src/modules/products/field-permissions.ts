/**
 * The product fields that carry their own permission, on top of `product:update`.
 * Decided by what CHANGES: a form that sends the stored price back changes nothing.
 *
 *   status              product:publish
 *   stock               product:stock
 *   any price field     product:price   (delivery fee, rental packages and add-ons too)
 *
 * A new product's own first price belongs to creating it, so it asks for nothing more.
 */
import { P } from '@mia/permissions';
import type { AddonInput, CreateProductInput, UpdateProductInput } from '@mia/validators';

type Money = string | null | undefined;

interface StoredPackage {
  code: string;
  price: string;
  duration: number;
  unit: string;
}

export interface StoredProduct {
  status: string;
  stock: number;
  basePrice: Money;
  marketingRate: Money;
  deliveryFee: Money;
  currency: string;
  rentalUnit: string | null;
  rentalPackages: readonly StoredPackage[];
}

export interface StoredAddon {
  id: string;
  price: string;
  currency: string;
  pricingMode: string;
  rentalUnit: string | null;
}

/** `null` and a missing figure are "no price"; "9" and "9.00" are the same price. */
const amount = (value: Money): number | null => (value == null ? null : Number(value));

/** A package's name and place in the list are copy, so they are left out. */
const packageKey = (packages: readonly StoredPackage[]): string =>
  packages
    .map((item) => `${item.code}|${Number(item.price)}|${item.duration}|${item.unit}`)
    .sort()
    .join(';');

function priceChanged(stored: StoredProduct, input: UpdateProductInput): boolean {
  const money = ['basePrice', 'marketingRate', 'deliveryFee'] as const;
  if (money.some((key) => input[key] !== undefined && amount(input[key]) !== amount(stored[key])))
    return true;
  if (input.currency !== undefined && input.currency !== stored.currency) return true;
  if (input.rentalUnit !== undefined && input.rentalUnit !== stored.rentalUnit) return true;
  if (input.rentalPackages === undefined) return false;
  return packageKey(input.rentalPackages) !== packageKey(stored.rentalPackages);
}

export function updatePermissions(stored: StoredProduct, input: UpdateProductInput): number[] {
  const codes: number[] = [];
  if (input.status !== undefined && input.status !== stored.status) codes.push(P.PRODUCT_PUBLISH);
  if (input.stock !== undefined && input.stock !== stored.stock) codes.push(P.PRODUCT_STOCK);
  if (priceChanged(stored, input)) codes.push(P.PRODUCT_PRICE);
  return codes;
}

export function createPermissions(input: CreateProductInput): number[] {
  const codes: number[] = [];
  if (input.status !== 'draft') codes.push(P.PRODUCT_PUBLISH);
  if (input.stock > 0) codes.push(P.PRODUCT_STOCK);
  return codes;
}

/** A free new add-on, a rename and a removal price nothing; everything else does. */
export function addonPermissions(
  stored: readonly StoredAddon[],
  input: readonly AddonInput[],
): number[] {
  const byId = new Map(stored.map((addon) => [addon.id, addon]));
  const priced = input.some((addon) => {
    const before = addon.id ? byId.get(addon.id) : undefined;
    if (!before) return Number(addon.price) !== 0;
    return (
      Number(addon.price) !== Number(before.price) ||
      addon.currency !== before.currency ||
      addon.pricingMode !== before.pricingMode ||
      (addon.rentalUnit ?? null) !== before.rentalUnit
    );
  });
  return priced ? [P.PRODUCT_PRICE] : [];
}
