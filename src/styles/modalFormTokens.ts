import { baseTheme } from './theme';

const { sizes, weights } = baseTheme.typography;

export const MODAL_DESIGN_TOKENS = {
  container: {
    radius: '16px',
    radiusMobile: '12px',
    paddingX: '20px',
    paddingY: '18px',
    paddingMobileX: '12px',
    paddingMobileY: '14px',
    maxHeight: 'min(82vh, calc(100vh - 48px))',
  },
  width: {
    sm: '500px',
    md: '680px',
    lg: '840px',
  },
  header: {
    marginBottom: '16px',
    titleSize: sizes.xl,            // 1.25rem · was 1.35rem (Δ -1.6px)
    titleWeight: weights.semibold,  // 600 · was 700 (matches role card)
    subtitleSize: sizes.sm,         // 0.875rem · was 0.9rem (Δ -0.4px)
  },
  footer: {
    marginTop: '14px',
    paddingTop: '12px',
    gap: '10px',
  },
  section: {
    radius: '8px',
    padding: '10px',
    titleSize: sizes.sm,            // 0.875rem · was 0.85rem (Δ +0.4px)
    titleWeight: weights.semibold,
  },
  field: {
    controlHeight: '40px',
    controlRadius: '8px',
    controlFontSize: sizes.sm,      // 0.875rem · was 0.85rem (Δ +0.4px)
    labelSize: sizes.xs,            // 0.75rem · was 0.78rem (Δ -0.5px)
    hintSize: sizes.xs,             // 0.75rem · NEW (was inlined per modal)
  },
} as const;

export const MODAL_FORM_TOKENS = {
  formGap: '8px',
  formRowGap: '12px',
  formGroupGap: '6px',
  sectionPadding: MODAL_DESIGN_TOKENS.section.padding,
  sectionMarginBottom: '0px',
  sectionTitleMarginBottom: '8px',
  sectionTopMargin: '6px',
  sectionTopPadding: '10px',
  inlineFieldSpacing: '8px',
  radioGroupGap: '12px',
} as const;

export type ModalFormToken = keyof typeof MODAL_FORM_TOKENS;
