/** Wire every server-rendered password reveal control on the page. */
import { PASSWORD_EYE, PASSWORD_EYE_OFF } from '~/lib/password-icons';
import { readAccountCopy } from '~/scripts/account/copy';

const copy = readAccountCopy();

/** The eye beside a password field; `data-reveal` names the field's id. */
function toggleReveal(button: HTMLButtonElement) {
  const input = document.getElementById(button.dataset.reveal ?? '');
  if (!(input instanceof HTMLInputElement)) return;
  const shown = input.type === 'text';
  input.type = shown ? 'password' : 'text';
  button.setAttribute('aria-pressed', String(!shown));
  const key = shown ? 'account.signIn.showPassword' : 'account.signIn.hidePassword';
  button.setAttribute('aria-label', copy.text[key] ?? '');
  button.innerHTML = shown ? PASSWORD_EYE : PASSWORD_EYE_OFF;
  input.focus();
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-reveal]')) {
  button.addEventListener('click', () => toggleReveal(button));
}
