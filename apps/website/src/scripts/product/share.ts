/** Share the current product, or briefly confirm a copied link. */
export function wireShare(): void {
  const button = document.querySelector<HTMLButtonElement>('[data-pdp-share]');
  button?.addEventListener('click', async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url: window.location.href });
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      const label = button.querySelector<HTMLElement>('[data-share-label]');
      if (!label) return;
      const original = label.textContent;
      const originalAria = button.getAttribute('aria-label');
      label.textContent = button.dataset.copied ?? '';
      button.setAttribute('data-share-copied', '');
      button.setAttribute('aria-label', label.textContent);
      window.setTimeout(() => {
        label.textContent = original;
        button.removeAttribute('data-share-copied');
        if (originalAria) button.setAttribute('aria-label', originalAria);
      }, 2000);
    } catch (error) {
      console.warn('[product] Sharing unavailable:', error);
    }
  });
}
