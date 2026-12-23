/**
 * State of the info panel. Wide pages show it beside the form and remember the
 * choice; narrower ones open it as a drawer. The drawer is a history entry
 * (shallow routing), so the browser's Back button closes it and nothing else.
 */
import { goto } from '$app/navigation';
import { page } from '$app/state';

const STORAGE_KEY = 'mia:super-op-info';
/** 64rem: the page width from which form and panel fit side by side. */
const INLINE_FROM_REM = 64;

export class InfoPanel {
  /** Width of the page container, bound by the page. 0 until measured. */
  width = $state(0);
  #shown = $state(true);
  /* Both moves are asynchronous: these stop a double click or a repeated Escape. */
  #opening = false;
  #closing = false;

  constructor() {
    if (typeof localStorage !== 'undefined') {
      this.#shown = localStorage.getItem(STORAGE_KEY) !== 'hidden';
    }
  }

  get inline(): boolean {
    if (this.width === 0) return false;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return this.width >= INLINE_FROM_REM * rem;
  }

  get shown(): boolean {
    return this.#shown;
  }

  get drawerOpen(): boolean {
    return page.state.superOpInfo === true;
  }

  toggleShown() {
    this.#shown = !this.#shown;
    localStorage.setItem(STORAGE_KEY, this.#shown ? 'shown' : 'hidden');
  }

  async openDrawer() {
    if (this.#opening || this.drawerOpen) return;
    this.#opening = true;
    this.#closing = false;
    try {
      await goto('', { shallow: true, state: { superOpInfo: true } });
    } finally {
      this.#opening = false;
    }
  }

  closeDrawer() {
    if (this.#closing || !this.drawerOpen) return;
    this.#closing = true;
    history.back();
  }

  /** The drawer is gone. Forward may bring it back, and it must close again. */
  drawerClosed() {
    this.#closing = false;
  }
}
