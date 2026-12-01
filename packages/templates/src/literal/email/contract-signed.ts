import type { ContractLanguage } from '../contract/language.ts';

import { footer } from './component/footer.ts';
import { header } from './component/header.ts';
import type { EmailMessage } from './component/message.ts';
import { paragraph } from './component/paragraph.ts';
import { textBody } from './component/text.ts';

export function contractSigned(input: {
  to: string;
  customerName: string;
  contractNumber: string;
  /** Null for manual contracts, which have no storefront order behind them. */
  orderNumber: string | null;
  language: ContractLanguage;
  /** Whether the signed PDF travels with the message; the copy line is only true then. */
  attached: boolean;
}): EmailMessage {
  const forOrderEn = input.orderNumber ? ` for order ${input.orderNumber}` : '';
  const forOrderIt = input.orderNumber ? ` per l'ordine ${input.orderNumber}` : '';
  if (input.language === 'en') {
    const subject = `Contract ${input.contractNumber} signed successfully`;
    return {
      to: [input.to],
      subject,
      html: `${header({ heading: subject, audience: 'customer', language: input.language })}
${paragraph({ text: `Dear ${input.customerName},` })}
${paragraph({ text: `Your rental contract ${input.contractNumber}${forOrderEn} has been signed successfully.` })}
${input.attached ? paragraph({ text: 'A copy of the signed contract is attached to this email.' }) : ''}
${paragraph({ text: 'If you have any questions, please do not hesitate to contact us.' })}
${footer({ audience: 'customer', language: input.language })}`,
      text: textBody(
        [
          `Dear ${input.customerName},`,
          '',
          `Your rental contract ${input.contractNumber}${forOrderEn} has been signed successfully.`,
          '',
          ...(input.attached
            ? ['A copy of the signed contract is attached to this email.', '']
            : []),
          'If you have any questions, please contact us.',
        ],
        'customer',
        input.language,
      ),
    };
  }

  const subject = `Contratto ${input.contractNumber} firmato con successo`;
  return {
    to: [input.to],
    subject,
    html: `${header({ heading: subject, audience: 'customer', language: input.language })}
${paragraph({ text: `Gentile ${input.customerName},` })}
${paragraph({ text: `Il tuo contratto di noleggio ${input.contractNumber}${forOrderIt} è stato firmato con successo.` })}
${input.attached ? paragraph({ text: 'In allegato trovi una copia del contratto firmato.' }) : ''}
${paragraph({ text: 'Per qualsiasi domanda, non esitare a contattarci.' })}
${footer({ audience: 'customer', language: input.language })}`,
    text: textBody(
      [
        `Gentile ${input.customerName},`,
        '',
        `Il tuo contratto di noleggio ${input.contractNumber}${forOrderIt} è stato firmato con successo.`,
        '',
        ...(input.attached ? ['In allegato trovi una copia del contratto firmato.', ''] : []),
        'Per qualsiasi domanda, non esitare a contattarci.',
      ],
      'customer',
      input.language,
    ),
  };
}
