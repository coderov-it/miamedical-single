import { BRAND } from '../../../brand.ts';
import { escapeHtml } from './escape.ts';
import { LOGO_DATA_URL } from './logo-data.ts';

export function contractHeader(props: {
  contractNumber: string;
  title: string;
  date: string;
}): string {
  return `<div class="logo"><img src="${LOGO_DATA_URL}" alt="${BRAND.name}" /></div>
<div class="header">
  <div>
    <div class="brand-name">${BRAND.name}</div>
  </div>
  <div class="contract-ref">
    <strong>${escapeHtml(props.contractNumber)}</strong>
    ${escapeHtml(props.title)}<br>
    ${escapeHtml(props.date)}
  </div>
</div>`;
}
