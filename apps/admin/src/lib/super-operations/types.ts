/** Rows of `/api/admin/super-operations`, as they travel over the wire. */
import type { SuperOperationCode, SuperOperationValues } from '@mia/validators';

export interface CustomerOption {
  id: string;
  label: string;
  hint: string;
}

export interface OrderOption {
  id: string;
  label: string;
  hint: string;
  status: string;
  rental: { startDate: string; endDate: string } | null;
  paymentDueAt: string | null;
  undoTo: string | null;
  customerEmail: string | null;
}

export interface HistoryEntry {
  id: string;
  operation: SuperOperationCode;
  targetLabel: string;
  orderId: string | null;
  reason: string;
  before: SuperOperationValues | null;
  after: SuperOperationValues | null;
  actorEmail: string | null;
  createdAt: string;
}

export interface HistoryPage {
  data: HistoryEntry[];
  meta: { page: number; perPage: number; total: number; pageCount: number };
}
