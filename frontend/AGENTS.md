# Wardline frontend contribution rules

Read the [Wardline Brand Kit](../docs/Wardline-Brand-Kit.pdf) before changing the interface. These rules apply to new screens, fixes and refactors throughout this directory.

## Build with the existing system

- Start with [tokens.css](src/theme/tokens.css), the [Chakra theme](src/theme/theme.ts) and [shared styles](src/index.css). Add missing semantic tokens centrally for both themes. Avoid page-specific palettes and duplicate theme providers.
- Reuse [WardlineLogo and ThemeToggle](src/components/Brand.tsx). Preserve the supplied SVGs, clear space, dark variant and logo-only coral. Use local Outfit, outline icons, visible field labels and accessible names for icon buttons.
- Follow the 4, 8, 16, 24 and 32 px spacing scale. Use the input, tile, card and pill radii. Keep controls at least 44 × 44 CSS pixels and preserve visible keyboard focus.
- Keep forms, clinical records, tables, calendar details, alerts and dialogs opaque. Use glass only for the shell, summary cards and sign-in identity. Provide a solid fallback for reduced transparency.
- Communicate status in words as well as colour. Preserve permissions, routing and clinical behaviour during styling changes.

## Verify each change

1. Run the [Wardline browser checks](tests/wardline.spec.ts) using the [README instructions](../README.md#wardline-frontend-design). Add coverage for new screens and interaction states. Use synthetic fixtures only.
2. Check light and dark themes, keyboard order, contrast, reduced transparency, 200% zoom and 320, 390 and 1366 px widths. Confine necessary horizontal scrolling to tables or calendar grids.
3. Include screenshots and test results in the pull request. Explain any deviations. For intentional system changes, update the brand kit, shared tokens, examples and tests together. Do not weaken tests to bypass design regressions.
