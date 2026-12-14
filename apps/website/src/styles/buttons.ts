/**
 * Shared storefront actions, in the miamedicalitalia.it style.
 * PRIMARY, SECONDARY (blue outline) and DANGER for forms; WHATSAPP is the green
 * outline and belongs to WhatsApp links only; SOFT for product-card actions;
 * PILL_WHATSAPP for the header pill;
 * ICON and ICON_ROUND for icon controls; LINK_ARROW for "see all" links;
 * INVERSE for actions on dark bands. BUTTON_SM compacts any variant;
 * BUTTON_COMPACT is the signed-in client area's smaller scale.
 */
export const BUTTON_PRIMARY = 'font-ui inline-flex min-h-[52px] mid:min-h-[60px] items-center justify-center gap-2.5 rounded-control bg-accent px-[30px] text-[18px] mid:text-[20px] font-bold text-white no-underline shadow-raised transition-[background-color,box-shadow,color] hover:bg-accent-deep';
export const BUTTON_SECONDARY = 'font-ui inline-flex min-h-[52px] mid:min-h-[60px] items-center justify-center gap-2 rounded-control border-2 border-accent-border bg-white px-6 text-[18px] mid:text-[17px] font-bold text-accent no-underline transition-[background-color,box-shadow,color] hover:bg-accent-tint';
export const BUTTON_WHATSAPP = 'font-ui inline-flex min-h-[52px] mid:min-h-[60px] items-center justify-center gap-2 rounded-control border-2 border-ok-border bg-white px-6 text-[18px] mid:text-[17px] font-bold text-ok no-underline transition-[background-color,box-shadow,color] hover:bg-ok-tint';
export const BUTTON_SOFT = 'font-ui inline-flex min-h-12 items-center justify-center gap-2 rounded-field border border-accent-border bg-accent-tint px-4 text-base font-bold text-accent no-underline transition-[background-color,box-shadow,color,border-color] hover:border-accent';
export const BUTTON_QUIET = 'font-ui inline-flex min-h-12 items-center justify-center gap-2 rounded-field border border-hair bg-white px-4 text-base font-bold text-ink-2 no-underline transition-[background-color,color] hover:bg-tint hover:text-ink';
export const BUTTON_PILL_WHATSAPP = 'font-ui inline-flex items-center justify-center gap-2 rounded-field border border-ok-border bg-ok-tint px-[15px] py-[9px] text-base font-bold text-ok no-underline transition-[background-color,box-shadow,color] hover:bg-white';
export const BUTTON_ICON = 'font-ui inline-grid size-[46px] shrink-0 place-items-center rounded-field border border-accent-edge bg-accent-tint font-bold text-accent transition-[background-color,box-shadow,color] hover:bg-white';
export const BUTTON_ICON_ROUND = 'font-ui inline-grid size-12 shrink-0 place-items-center rounded-full border border-accent-edge bg-white font-bold text-accent shadow-chip transition-[background-color,box-shadow,color] hover:bg-accent-tint';
export const BUTTON_LINK_ARROW = 'group font-ui inline-flex items-center gap-2 py-1.5 text-[17px] font-bold text-accent no-underline transition-[background-color,box-shadow,color] hover:text-accent-deep [&_svg]:transition-transform hover:[&_svg]:translate-x-1';
export const BUTTON_DANGER = 'font-ui inline-flex min-h-[52px] mid:min-h-[60px] items-center justify-center gap-2.5 rounded-control bg-danger px-[30px] text-[18px] mid:text-[20px] font-bold text-white no-underline shadow-raised transition-[background-color,box-shadow,color,opacity] hover:opacity-90';
export const BUTTON_INVERSE = 'font-ui inline-flex min-h-[52px] mid:min-h-[60px] items-center justify-center gap-2.5 rounded-control bg-white px-6 text-[18px] mid:text-[17px] font-bold text-accent no-underline transition-[background-color,box-shadow,color] hover:bg-accent-tint';
/**
 * The client area's size for any variant: 44px on phones (the tap minimum), 40px
 * from `mid`, 15px text, 8px corners, no raised shadow. Its rows and cards set
 * 15–16px text, and a 60px storefront button with 12px corners dwarfed them
 * (owner, 2026-12-14).
 */
export const BUTTON_COMPACT = '!min-h-11 mid:!min-h-10 !gap-2 !rounded-lg !px-4 !text-[15px] mid:!text-[15px] !shadow-none';
export const BUTTON_SM = '!min-h-12 mid:!min-h-12 !px-4 !text-base mid:!text-base';
export const BUTTON_HEADER_CTA = 'font-ui inline-flex h-[46px] flex-none items-center rounded-field bg-accent px-[18px] text-base font-bold whitespace-nowrap text-white no-underline shadow-[0_3px_10px_rgb(46_70_153/0.25)] transition-[background-color,box-shadow,color] hover:bg-accent-deep';
