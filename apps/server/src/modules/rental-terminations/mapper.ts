import type { TerminationDto } from './dto.ts';
import type { TerminationRow } from './repo.ts';

const optIso = (value: Date | null) => (value ? value.toISOString() : null);

export function toTermination(
  row: Pick<TerminationRow, 'number' | 'sentAt' | 'viewedAt' | 'signedAt'>,
): TerminationDto {
  return {
    number: row.number,
    sentAt: optIso(row.sentAt),
    viewedAt: optIso(row.viewedAt),
    signedAt: optIso(row.signedAt),
  };
}
