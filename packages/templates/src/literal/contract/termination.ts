import { customerInfoEn, customerInfoIt } from './component/customer-info.ts';
import { escapeHtml } from './component/escape.ts';
import { contractHeader } from './component/header.ts';
import { contractLayout } from './component/layout.ts';
import { signatureBlockEn, signatureBlockIt } from './component/signature.ts';
import type { ContractCustomer, ContractSignature } from './component/types.ts';
import type { ContractLanguage } from './language.ts';

/**
 * The end-of-rental document: what came back, when, and that the rental is over.
 * It promises nothing about the aids' condition, which the technician checks later,
 * and points back at the rental contract for damage and deposit.
 *
 * ⚠️ Drafted for this system, not transcribed from a paper original like the rental
 * contracts. Wording needs office sign-off.
 */
export interface TerminationItem {
  productTitle: string;
  quantity: number;
  startDate: string;
  endDate: string | null;
}

export interface TerminationData {
  number: string;
  orderNumber: string;
  /** The signed rental contracts this ends, oldest first. */
  contractNumbers: string[];
  customer: ContractCustomer;
  items: TerminationItem[];
  /** YYYY-MM-DD, in Rome: the day the aids came back. */
  returnedOn: string;
  signature?: ContractSignature | null;
}

interface Copy {
  title: string;
  itemsHeading: string;
  columns: [string, string, string];
  heading: string;
  clauses: (data: TerminationData) => [string, string][];
}

const listed = (numbers: string[]) => numbers.map(escapeHtml).join(', ');

const COPY: Record<ContractLanguage, Copy> = {
  it: {
    title: 'Contratto di fine noleggio',
    itemsHeading: 'Ausili riconsegnati',
    columns: ['Prodotto', 'Qtà', 'Periodo'],
    heading: 'Dichiarazioni',
    clauses: (data) => [
      [
        'Art. 1 – Fine del noleggio',
        `Il noleggio di cui all'ordine ${escapeHtml(data.orderNumber)}${data.contractNumbers.length > 0 ? ` (contratto ${listed(data.contractNumbers)})` : ''} è terminato in data ${escapeHtml(data.returnedOn)}.`,
      ],
      [
        'Art. 2 – Riconsegna',
        'Il Cliente dichiara di aver riconsegnato a MIA MEDICAL ITALIA SRL gli ausili sopra elencati, con i relativi accessori.',
      ],
      [
        'Art. 3 – Verifica tecnica',
        'Lo stato degli ausili sarà verificato da un tecnico di MIA MEDICAL ITALIA SRL dopo la riconsegna. Restano ferme le condizioni del contratto di noleggio su danni, parti mancanti e, ove previsto, deposito cauzionale.',
      ],
    ],
  },
  en: {
    title: 'End of rental agreement',
    itemsHeading: 'Returned aids',
    columns: ['Product', 'Qty', 'Period'],
    heading: 'Declarations',
    clauses: (data) => [
      [
        'Art. 1 – End of the rental',
        `The rental under order ${escapeHtml(data.orderNumber)}${data.contractNumbers.length > 0 ? ` (contract ${listed(data.contractNumbers)})` : ''} ended on ${escapeHtml(data.returnedOn)}.`,
      ],
      [
        'Art. 2 – Return',
        'The Customer declares to have returned the aids listed above, with their accessories, to MIA MEDICAL ITALIA SRL.',
      ],
      [
        'Art. 3 – Technical check',
        'The condition of the aids will be checked by a MIA MEDICAL ITALIA SRL technician after their return. The terms of the rental contract on damage, missing parts and, where applicable, the security deposit continue to apply.',
      ],
    ],
  },
};

function itemRow(item: TerminationItem): string {
  const end = item.endDate ? ` – ${escapeHtml(item.endDate)}` : '';
  return `<tr><td>${escapeHtml(item.productTitle)}</td><td class="num">${item.quantity}</td><td>${escapeHtml(item.startDate)}${end}</td></tr>`;
}

export function rentalTermination(language: ContractLanguage, data: TerminationData): string {
  const copy = COPY[language];
  const customer = language === 'en' ? customerInfoEn : customerInfoIt;
  const signature = language === 'en' ? signatureBlockEn : signatureBlockIt;
  const articles = copy
    .clauses(data)
    .map(
      ([title, body]) =>
        `<div class="article"><div class="article-title">${title}</div><div class="article-body">${body}</div></div>`,
    )
    .join('\n');
  return contractLayout({
    title: copy.title,
    lang: language,
    body: `${contractHeader({ contractNumber: data.number, title: copy.title, date: data.returnedOn })}
${customer(data.customer)}
<h2>${copy.itemsHeading}</h2>
<table class="items">
  <thead><tr><th>${copy.columns[0]}</th><th class="num">${copy.columns[1]}</th><th>${copy.columns[2]}</th></tr></thead>
  <tbody>${data.items.map(itemRow).join('\n')}</tbody>
</table>
<h2>${copy.heading}</h2>
${articles}
${signature(data.signature)}`,
  });
}
