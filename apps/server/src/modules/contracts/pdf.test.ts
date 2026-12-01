import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ContractVariant } from '@mia/validators';
import { parseDocument } from 'htmlparser2';

import { draftContract } from './draft.ts';
import { contractPdf } from './pdf.ts';
import { contractContent, imageSources } from './pdf-content.ts';
import { renderSigned, TEMPLATE_MAP } from './render.ts';

const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const VARIANTS = Object.keys(TEMPLATE_MAP) as ContractVariant[];

function signed(variant: ContractVariant, image = PIXEL, at = '2026-12-01T10:00:00Z'): string {
  const { data } = draftContract(
    {
      orderNumber: 'MIA-2026-001050',
      customerType: variant.endsWith('tourist') ? 'tourist' : 'company',
      customerName: 'Anna <Rossi> & Figli',
      email: 'anna@example.invalid',
      phone: '+39 333 1234567',
      address: 'Via Nazionale 22, 00184 Roma',
      codiceFiscale: 'RSSNNA80A41H501Z',
      partitaIva: '01234567890',
      items: [
        {
          productTitle: 'Letto',
          quantity: 1,
          unitPrice: '180.00',
          total: '180.00',
          startDate: '2026-12-01',
          endDate: '2026-12-07',
          duration: 7,
          durationUnit: 'day',
        },
      ],
      subtotal: '180.00',
      shippingTotal: '0.00',
      discountTotal: '20.00',
      total: '160.00',
      currency: 'EUR',
      hasDepositProduct: variant.startsWith('scooter'),
    },
    'CTR-2026-001025',
  );
  return renderSigned(variant, data, image, new Date(at));
}

const words = (text: string) => text.replace(/\s+/g, '');

function htmlText(nodes: ReturnType<typeof parseDocument>['children']): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.data;
      if (!('children' in node) || ('name' in node && node.name === 'head')) return '';
      return htmlText(node.children);
    })
    .join('');
}

function pdfText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(pdfText).join('');
  if (!value || typeof value !== 'object') return '';
  const node = value as Record<string, unknown>;
  const { body } = (node.table ?? {}) as { body?: unknown };
  return [node.text, node.stack, node.columns, node.ul, body].map(pdfText).join('');
}

for (const variant of VARIANTS) {
  test(`${variant}: the PDF says everything the page says, in the same order`, async () => {
    const html = signed(variant);
    const images = new Map(imageSources(html).map((source) => [source, source]));
    const content = contractContent(html, images);
    assert.equal(words(pdfText(content)), words(htmlText(parseDocument(html).children)));
    assert.equal((await contractPdf(html)).subarray(0, 5).toString(), '%PDF-');
  });

  test(`${variant}: both parties carry the signature date`, () => {
    assert.equal(signed(variant).match(/(?:Data|Date): 2026-12-01/g)?.length, 2);
  });
}

test('a signature just after midnight in Rome carries the Rome date', () => {
  assert.match(signed('scooter_italian', PIXEL, '2026-11-30T23:30:00Z'), /Data: 2026-12-01/);
});

test('an image that is not a raster data URL is refused, never fetched', async () => {
  await assert.rejects(contractPdf(signed('scooter_tourist', 'https://example.invalid/a.png')));
  await assert.rejects(
    contractPdf(signed('scooter_tourist', 'data:image/svg+xml;base64,PHN2Zy8+')),
  );
});
