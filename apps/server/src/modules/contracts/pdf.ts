import type { ContractData } from '@mia/templates';
import sharp from 'sharp';

import { renderPdf } from '../../infra/pdf/index.ts';
import { contractContent, imageSources } from './pdf-content.ts';
import { renderSigned } from './render.ts';
import type { ContractRow } from './repo.ts';

/** Drawn on a pad by the customer, so treated as any upload: decoded, bounded, re-encoded. */
const RASTER_DATA_URL = /^data:image\/(?:png|jpe?g|webp);base64,(.+)$/s;
const MAX_PIXELS = 20_000_000;

async function toPng(source: string): Promise<string> {
  const encoded = RASTER_DATA_URL.exec(source)?.[1];
  if (!encoded) throw new Error('A contract image must be a PNG, JPEG or WebP data URL.');
  const png = await sharp(Buffer.from(encoded, 'base64'), { limitInputPixels: MAX_PIXELS })
    .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
}

/** A rendered contract (`TEMPLATE_MAP` / `renderSigned`) as an A4 PDF. */
export async function contractPdf(html: string): Promise<Buffer> {
  const images = new Map<string, string>();
  for (const source of imageSources(html)) images.set(source, await toPng(source));
  return renderPdf({
    pageSize: 'A4',
    pageMargins: [56, 50, 56, 50],
    defaultStyle: { font: 'Roboto', fontSize: 9, lineHeight: 1.2, color: '#303137' },
    content: contractContent(html, images),
    /* A section heading never sits alone at the foot of a page. */
    pageBreakBefore: (node, { getFollowingNodesOnPage }) =>
      node.headlineLevel === 1 && getFollowingNodesOnPage().length === 0,
  });
}

/** The signed copy of a stored contract: the email's attachment and the account's download. */
export async function signedContractPdf(contract: ContractRow): Promise<Buffer> {
  const { imageDataUrl } = (contract.signatureData ?? {}) as { imageDataUrl?: string };
  if (!imageDataUrl || !contract.signedAt) throw new Error('The contract carries no signature.');
  const data = contract.contractData as unknown as ContractData;
  return contractPdf(renderSigned(contract.variant, data, imageDataUrl, contract.signedAt));
}
