/** A "contains" pattern for ILIKE: `%` and `_` typed by a person are text, not wildcards. */
export const likeTerm = (q: string): string => `%${q.replace(/[\\%_]/g, '\\$&')}%`;
