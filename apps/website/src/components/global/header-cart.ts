/*
   * The cart badge, and the header's only JavaScript.
   *
   * It reads the same store the cart page and the product page write, and listens
   * on two channels because they cover different cases: `mia:cart-changed` for
   * this tab (a native `storage` event never fires in the tab that wrote), and
   * `storage` for the others. The count is a paint, never a source of truth —
   * the cart page always re-reads storage itself — so a badge that is briefly
   * wrong after a bfcache restore is cosmetic, which is why `pageshow` is enough.
   */
  import { CART_CHANGED_EVENT, cartCount, readCartLines } from '~/lib/cart-store';

  const $link = document.querySelector<HTMLAnchorElement>('[data-cart-link]');
  const $badge = document.querySelector<HTMLElement>('[data-cart-count]');

  if ($link && $badge) {
    const baseLabel = $link.getAttribute('aria-label') ?? '';
    const aidOne = $link.dataset.cartAidOne ?? '';
    const aidMany = $link.dataset.cartAidMany ?? '';

    const paint = (count: number) => {
      $badge.hidden = count === 0;
      /* Capped at 9+: two digits do not fit the 18px badge, and a cart of ten
         aids is already a phone call rather than a number to read. */
      $badge.textContent = count > 9 ? '9+' : String(count);
      $link.setAttribute(
        'aria-label',
        count === 0 ? baseLabel : `${baseLabel} — ${count} ${count === 1 ? aidOne : aidMany}`,
      );
    };

    const refresh = () => paint(cartCount(readCartLines()));

    refresh();
    window.addEventListener(CART_CHANGED_EVENT, refresh);
    // Another tab wrote the store.
    window.addEventListener('storage', refresh);
    // Restored from the back/forward cache, where no script re-runs.
    window.addEventListener('pageshow', refresh);
  }
