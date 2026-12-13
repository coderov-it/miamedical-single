/** Shared storefront fields: FIELD for text controls; FIELD_LG for search wells;
 * FIELD_SM for compact fields; FIELD_SELECT for selects; FIELD_TEXTAREA for multiline input; FIELD_TRIGGER for
 * picker triggers; CHECK for native checks; LABEL, HINT and FIELD_ERROR for copy.
 * The 2px resting border matches invalid borders so validation does not shift layout.
 */
export const FIELD = 'w-full font-ui text-[17px] font-semibold text-ink min-h-[52px] mid:min-h-[56px] rounded-field border-2 border-hair bg-tint px-4 placeholder:font-normal placeholder:text-ink-placeholder hover:border-hair-strong transition-[border-color,background-color,box-shadow]';
export const FIELD_SM = '!min-h-12 mid:!min-h-12 !text-[16px] !px-3.5';
export const FIELD_LG = '!min-h-[58px] mid:!min-h-[58px] !text-[18px]';
export const FIELD_TRIGGER = 'flex items-center gap-2.5 font-ui text-[17px] font-semibold text-ink w-full min-h-[67px] rounded-control border-2 border-hair bg-tint px-4 py-2.5 text-left hover:border-accent-border transition-[border-color,background-color,box-shadow]';
export const FIELD_SELECT = FIELD + " !bg-white appearance-none pe-10 bg-[url('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2349536b%22%20stroke-width%3D%222.2%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m7%209.5%205%205%205-5%22%2F%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[right_16px_center] bg-[length:16px_16px]";
export const FIELD_TEXTAREA = FIELD + ' py-3 !min-h-28 mid:!min-h-28 resize-y';
export const CHECK = "relative size-5 min-h-0 min-w-0 flex-none cursor-pointer accent-accent after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-12 after:min-w-12 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']";
export const LABEL = 'font-ui text-[16px] font-bold text-ink block mb-2';
export const HINT = 'text-ink-2 text-[15px]';
export const FIELD_ERROR = "text-danger m-0 mt-1.5 flex items-start gap-1.5 text-[14px] font-medium before:flex-none before:content-['⚠']";
