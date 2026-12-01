import type { ContractLanguage } from '../contract/language.ts';

import { button } from './component/button.ts';
import { footer } from './component/footer.ts';
import { header } from './component/header.ts';
import type { EmailMessage } from './component/message.ts';
import { paragraph } from './component/paragraph.ts';
import { textBody } from './component/text.ts';

interface Input {
  to: string;
  customerName: string;
  orderNumber: string;
  language: ContractLanguage;
}

/** The rental is over: the customer signs the end-of-rental document. */
export function terminationReady(input: Input & { signingUrl: string }): EmailMessage {
  const { language, orderNumber } = input;
  if (language === 'en') {
    return compose(
      input,
      `Your rental ${orderNumber} has ended: please sign`,
      [
        `Dear ${input.customerName},`,
        `we have received the aids of order ${orderNumber}. Please check and sign the end of rental agreement.`,
        'This link is valid for 30 days.',
      ],
      { href: input.signingUrl, label: 'Sign the end of rental agreement' },
    );
  }
  return compose(
    input,
    `Il noleggio ${orderNumber} è terminato: firma il documento`,
    [
      `Gentile ${input.customerName},`,
      `abbiamo ricevuto gli ausili dell'ordine ${orderNumber}. Ti chiediamo di verificare e firmare il contratto di fine noleggio.`,
      'Questo link è valido per 30 giorni.',
    ],
    { href: input.signingUrl, label: 'Firma il contratto di fine noleggio' },
  );
}

/** The signed copy. `attached` is false when the PDF could not be made. */
export function terminationSigned(input: Input & { attached: boolean }): EmailMessage {
  const { language, orderNumber } = input;
  if (language === 'en') {
    const copy = input.attached ? ['A copy of the signed document is attached to this email.'] : [];
    return compose(input, `End of rental ${orderNumber} signed`, [
      `Dear ${input.customerName},`,
      `you have signed the end of rental agreement for order ${orderNumber}. Thank you for choosing us.`,
      ...copy,
    ]);
  }
  const copy = input.attached ? ['In allegato trovi una copia del documento firmato.'] : [];
  return compose(input, `Fine noleggio ${orderNumber} firmata`, [
    `Gentile ${input.customerName},`,
    `hai firmato il contratto di fine noleggio dell'ordine ${orderNumber}. Grazie per averci scelto.`,
    ...copy,
  ]);
}

/** The button, when there is one, sits before the last line. */
function compose(
  input: Input,
  subject: string,
  lines: string[],
  action?: { href: string; label: string },
): EmailMessage {
  const { language } = input;
  const before = action ? lines.slice(0, -1) : lines;
  const after = action ? lines.slice(-1) : [];
  const html = [
    header({ heading: subject, audience: 'customer', language }),
    ...before.map((text) => paragraph({ text })),
    ...(action ? [button(action)] : []),
    ...after.map((text) => paragraph({ text })),
    footer({ audience: 'customer', language }),
  ];
  const text = [...before, ...(action ? [action.href] : []), ...after].flatMap((line) => [
    line,
    '',
  ]);
  return {
    to: [input.to],
    subject,
    html: html.join('\n'),
    text: textBody(text.slice(0, -1), 'customer', language),
  };
}
