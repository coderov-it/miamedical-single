import { parseDocument } from 'htmlparser2';
import type { Content, ContentText, TableCell } from 'pdfmake/interfaces';

/**
 * The contract's HTML as pdfmake content, so the legal text has one source: the
 * templates in `@mia/templates`. It knows their class names for styling only; an
 * element it does not know still prints its text (pdf-content.test.ts holds it to that).
 */

type Node = ReturnType<typeof parseDocument>['children'][number];
type Element = Extract<Node, { attribs: unknown }>;
type Images = ReadonlyMap<string, string>;

const SKIPPED = new Set(['head', 'style', 'script', 'title']);
const INLINE = new Set(['strong', 'b', 'em', 'i', 'span', 'br', 'label']);
const HAIR = '#e7e8ea';
const SOFT = '#525358';

const STYLES: Record<string, Partial<ContentText>> = {
  'brand-name': { fontSize: 14, bold: true },
  'article-title': { bold: true, margin: [0, 5, 0, 2] },
  'article-body': { color: SOFT },
  'intro-line': { bold: true, margin: [0, 0, 0, 6] },
  'clause-critical': { color: '#b3312a' },
  'bank-details': { margin: [0, 0, 0, 10] },
  footer: { fontSize: 7, color: '#929397', alignment: 'center', margin: [0, 18, 0, 0] },
};

const BOXES: Record<string, { fill: string; border: string; color: string }> = {
  'deposit-box': { fill: '#fef3c7', border: '#f59e0b', color: '#303137' },
  'warning-box': { fill: '#fdf1f0', border: '#d9534a', color: '#8f2b24' },
};

const isElement = (node: Node): node is Element => 'attribs' in node;
const classes = (el: Element) => (el.attribs.class ?? '').split(/\s+/);
const elements = (el: { children: Node[] }) => el.children.filter(isElement);

function findAll(nodes: Node[], match: (el: Element) => boolean): Element[] {
  return nodes.flatMap((node) => {
    if (!isElement(node)) return [];
    return [...(match(node) ? [node] : []), ...findAll(node.children, match)];
  });
}

export function imageSources(html: string): string[] {
  return findAll(parseDocument(html).children, (el) => el.name === 'img').map(
    (el) => el.attribs.src ?? '',
  );
}

export function contractContent(html: string, images: Images): Content[] {
  return blocks(parseDocument(html).children, images);
}

/** Text and inline tags, as one paragraph's runs. Whitespace collapses as in a browser. */
function runs(nodes: Node[], style: Partial<ContentText> = {}): ContentText[] {
  return nodes.flatMap((node): ContentText[] => {
    if (node.type === 'text') return [{ ...style, text: node.data.replace(/\s+/g, ' ') }];
    if (!isElement(node)) return [];
    if (node.name === 'br') return [{ text: '\n' }];
    const bold = node.name === 'strong' || node.name === 'b';
    return runs(node.children, bold ? { ...style, bold } : style);
  });
}

/** The runs of a paragraph, its outer and after-break whitespace removed. */
function paragraph(nodes: Node[]): ContentText | null {
  const parts = runs(nodes);
  parts.forEach((part, index) => {
    const before = parts[index - 1]?.text;
    const after = parts[index + 1]?.text;
    let text = String(part.text);
    if (text === '\n') return;
    if (!before || before === '\n') text = text.trimStart();
    if (after === undefined || after === '\n') text = text.trimEnd();
    part.text = text;
  });
  if (!parts.some((part) => String(part.text).trim())) return null;
  return { text: parts };
}

/** Consecutive inline nodes form one paragraph; a block element stands alone. */
function blocks(nodes: Node[], images: Images): Content[] {
  const out: Content[] = [];
  let pending: Node[] = [];
  const flush = () => {
    const text = paragraph(pending);
    if (text) out.push(text);
    pending = [];
  };
  for (const node of nodes) {
    if (!isElement(node)) {
      pending.push(node);
      continue;
    }
    if (SKIPPED.has(node.name)) continue;
    if (INLINE.has(node.name)) {
      pending.push(node);
      continue;
    }
    flush();
    out.push(block(node, images));
  }
  flush();
  return out;
}

function block(el: Element, images: Images): Content {
  const names = classes(el);
  if (el.name === 'img') return image(el, images, [160, 60]);
  if (el.name === 'table') return table(el);
  if (el.name === 'ul') {
    const items = elements(el).map((item): Content => ({ stack: blocks(item.children, images) }));
    return { ul: items, margin: [8, 2, 0, 4] };
  }
  if (el.name === 'h2') {
    const text = paragraph(el.children) ?? { text: '' };
    return { ...text, fontSize: 11, bold: true, margin: [0, 12, 0, 5], headlineLevel: 1 };
  }
  if (names.includes('logo')) return logo(el, images);
  if (names.includes('header')) return header(el, images);
  if (names.includes('info-grid')) return infoGrid(el, images);
  if (names.includes('signature-block')) return signatureBlock(el, images);
  const boxName = names.find((name) => name in BOXES);
  if (boxName) return box(el, BOXES[boxName]!, images);

  /* A price list stays with its title rather than leaving it at the foot of a page. */
  if (names.includes('article') && findAll(el.children, (c) => c.name === 'table').length > 0) {
    return { stack: blocks(el.children, images), unbreakable: true } as Content;
  }

  const style = names.map((name) => STYLES[name]).find(Boolean) ?? {};
  if (names.includes('info-block')) return { ...infoBlock(el), ...style } as Content;
  return { stack: blocks(el.children, images), ...style } as Content;
}

function image(el: Element, images: Images, fit: [number, number]): Content {
  const source = images.get(el.attribs.src ?? '');
  if (!source) throw new Error('A contract image was not prepared for the PDF.');
  return { image: source, fit };
}

function logo(el: Element, images: Images): Content {
  const [img] = findAll(el.children, (child) => child.name === 'img');
  if (!img) return { stack: blocks(el.children, images) };
  return {
    ...(image(img, images, [130, 75]) as object),
    alignment: 'center',
    margin: [0, 0, 0, 14],
  } as Content;
}

const rule = (color: string, width: number, length: number): Content => ({
  canvas: [{ type: 'line', x1: 0, y1: 0, x2: length, y2: 0, lineWidth: width, lineColor: color }],
});

function header(el: Element, images: Images): Content {
  const [left, right] = elements(el);
  return {
    stack: [
      {
        columns: [
          { stack: left ? blocks(left.children, images) : [] },

          { stack: right ? titleFirst(right) : [], alignment: 'right' },
        ],
      },
      { ...(rule('#303137', 1.2, 483) as object), margin: [0, 8, 0, 8] } as Content,
    ],
  };
}

/** Where the page sets `<strong>` as a block, it is a line of its own here too. */
function titleFirst(el: Element): Content[] {
  const strong = elements(el).find((child) => child.name === 'strong');
  const first = strong && paragraph(strong.children);
  const rest = paragraph(el.children.filter((child) => child !== strong));
  return [...(first ? [{ ...first, bold: true }] : []), ...(rest ? [{ ...rest }] : [])];
}

/** A small label above its value. */
function infoBlock(el: Element): { stack: Content[] } {
  const stack = elements(el).flatMap((child): Content[] => {
    const text = paragraph(child.children);
    if (!text) return [];
    if (child.name === 'label') return [{ ...text, fontSize: 7, color: '#929397' }];
    return [text];
  });
  return { stack };
}

function infoGrid(el: Element, images: Images): Content {
  const cells = elements(el).map((child): TableCell => block(child, images) as TableCell);
  const body: TableCell[][] = [];
  for (let i = 0; i < cells.length; i += 2) body.push([cells[i]!, cells[i + 1] ?? '']);
  return { table: { widths: ['*', '*'], body }, layout: 'noBorders', margin: [0, 0, 0, 4] };
}

function table(el: Element): Content {
  const rows = findAll(el.children, (child) => child.name === 'tr').map((tr) =>
    elements(tr).flatMap((cell): TableCell[] => {
      const span = Number(cell.attribs.colspan ?? 1);
      const content: TableCell = {
        ...(paragraph(cell.children) ?? { text: '' }),
        bold: cell.name === 'th',
        colSpan: span,
        alignment: classes(cell).includes('num') ? 'right' : 'left',
      };
      return [content, ...Array.from({ length: span - 1 }, (): TableCell => ({ text: '' }))];
    }),
  );
  const columns = rows[0]?.length ?? 0;
  const headerRows = findAll(el.children, (child) => child.name === 'thead').length;
  const widths = ['*', ...Array.from({ length: Math.max(0, columns - 1) }, () => 'auto')];
  return {
    table: { headerRows, dontBreakRows: true, widths, body: rows },
    layout: { hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => HAIR },
    margin: [0, 2, 0, 8],
  };
}

function box(
  el: Element,
  look: { fill: string; border: string; color: string },
  images: Images,
): Content {
  const names = classes(el);
  const cell: TableCell = {
    stack: names.includes('deposit-box') ? titleFirst(el) : blocks(el.children, images),
    fillColor: look.fill,
    color: look.color,
  };
  return {
    table: { widths: ['*'], body: [[cell]] },
    layout: {
      hLineColor: () => look.border,
      vLineColor: () => look.border,
      hLineWidth: () => 0.7,
      vLineWidth: () => 0.7,
      paddingLeft: () => 9,
      paddingRight: () => 9,
      paddingTop: () => 7,
      paddingBottom: () => 7,
    },
    margin: [0, 6, 0, 6],
  };
}

function signatureBlock(el: Element, images: Images): Content {
  const columns = elements(el).map((area): Content => ({
    stack: [
      rule('#303137', 0.7, 226),
      { stack: blocks(area.children, images), margin: [0, 6, 0, 0] },
    ],
  }));
  return { columns, columnGap: 30, unbreakable: true, margin: [0, 24, 0, 0] } as Content;
}
