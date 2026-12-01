import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contractPdf } from '../contracts/pdf.ts';
import { draftTermination, renderTermination } from './document.ts';

const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const line = (title: string, pricingMode: string) => ({
  productTitle: title,
  quantity: 2,
  unitPrice: '50.00',
  total: '100.00',
  configuration: {
    pricingMode,
    rental: { startDate: '2026-12-01', endDate: '2026-12-08', duration: 7, unit: 'day' },
  },
});

function source(customerType: 'private' | 'tourist') {
  return {
    order: {
      number: 'MIA-2026-001050',
      customerType,
      firstName: 'Anna',
      lastName: '<Rossi>',
      email: 'anna@example.invalid',
      phone: null,
      shippingAddress: { line1: 'Via Roma 12' },
      codiceFiscale: null,
      partitaIva: null,
    },
    items: [line('Letto', 'rental'), line('Cuscino', 'fixed')],
    contractNumbers: ['CTR-2026-001025', 'CTR-2026-001031'],
  } as unknown as Parameters<typeof draftTermination>[0];
}

const row = (draft: ReturnType<typeof draftTermination>, signedAt: Date | null = null) => ({
  language: draft.language,
  documentData: draft.data as unknown as Record<string, unknown>,
  signedAt,
  signatureData: signedAt ? { imageDataUrl: PIXEL } : null,
});

test('it names the order, every signed contract, the return day and only what was rented', () => {
  const draft = draftTermination(source('private'), '2026-12-08');
  assert.equal(draft.number, 'FIN-MIA-2026-001050');
  const html = renderTermination(row(draft));
  assert.match(html, /MIA-2026-001050 \(contratto CTR-2026-001025, CTR-2026-001031\)/);
  assert.match(html, /terminato in data 2026-12-08/);
  assert.match(html, /Letto/);
  assert.doesNotMatch(html, /Cuscino/);
  assert.doesNotMatch(html, /<Rossi>/);
});

test('a tourist reads English; unsigned leaves both dates blank, signed fills both', () => {
  const draft = draftTermination(source('tourist'), '2026-12-08');
  assert.match(renderTermination(row(draft)), /End of rental agreement/);
  assert.equal(renderTermination(row(draft)).match(/Date: _+/g)?.length, 2);
  const signed = renderTermination(row(draft, new Date('2026-12-08T23:30:00Z')));
  assert.equal(signed.match(/Date: 2026-12-09/g)?.length, 2);
});

test('it becomes a PDF, signed and unsigned', async () => {
  const draft = draftTermination(source('private'), '2026-12-08');
  for (const signedAt of [null, new Date()]) {
    const pdf = await contractPdf(renderTermination(row(draft, signedAt)));
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  }
});
