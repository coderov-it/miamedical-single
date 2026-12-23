/** Which fields an operation changed: the union of both sides, keeping those that differ. */
import {
  SUPER_OPERATION_FIELDS,
  type SuperOperationField,
  type SuperOperationValues,
} from '@mia/validators';

export interface FieldChange {
  field: SuperOperationField;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
}

export function changedFields(
  before: SuperOperationValues | null,
  after: SuperOperationValues | null,
): FieldChange[] {
  return SUPER_OPERATION_FIELDS.map((field) => ({
    field,
    before: before?.[field] ?? null,
    after: after?.[field] ?? null,
  })).filter((change) => change.before !== change.after);
}
