/** The end-of-rental document as operators see it: no snapshot, no signature, no links. */
export interface TerminationDto {
  number: string;
  sentAt: string | null;
  viewedAt: string | null;
  signedAt: string | null;
}
