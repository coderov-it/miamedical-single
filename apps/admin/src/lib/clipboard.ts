/**
 * Copies the field's whole value and says whether it worked. The Clipboard API is
 * refused without a recent click, and missing on plain http: the selected field is
 * then copied the old way. Either way it stays selected, ready for Ctrl/Cmd + C.
 */
export async function copyField(field: HTMLInputElement): Promise<boolean> {
  field.focus();
  field.select();
  try {
    await navigator.clipboard.writeText(field.value);
    return true;
  } catch {
    field.focus();
    field.select();
    return document.execCommand('copy');
  }
}
