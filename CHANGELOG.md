# Changelog

All notable changes to **Passable Span Panel Card** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] - 2026-12-02

### Changed
- **M3E Compliance**: Removed non-M3 `backdrop-filter: blur(4px)` from the mobile bottom sheet scrim.
- **M3 Outlined Inputs**: Upgraded editor `.input-text` fields to M3 Outlined style (transparent background, 1px `--md-sys-color-outline` border, 4px radius, 44px min-height).
- **Ripples & Touch Targets**: Added `<ha-ripple>` with `position: relative; overflow: hidden;` to interactive buttons, circuits, popover items, and bottom-sheet rows, with 32–44px+ touch targets and mobile-safe wrapping on `.breaker-metrics`.

## [1.2.0] - 2026-12-01

### Changed
- **Material 3 Expressive (M3E) Design Overhaul**: Adopted full M3E `--m3-*` surface hierarchy, accent roles, harmonized semantic colors (`good`, `warn`, `danger`, `info`), shape scale, spring motion curves, `:focus-visible` focus rings, `tabular-nums` telemetry, and `@media (prefers-reduced-motion: reduce)` support.
- **Panel, Popover & Bottom Sheet Theme Adaptation**: Replaced `--secondary-background-color` panel over-tinting and dark-only `#1e1e1e`/`rgba(255,255,255,...)` popover and mobile bottom-sheet styles with adaptive M3E surface containers while preserving physical breaker switch handles and outage priority indicators.
- **Mobile Bottom Sheet Header & Accessibility**: Added a leading left `40×40px` `.close-button` (`mdi:close`) and `Escape` key dismissal.
- **Resilient Lit Extraction & Grid Options**: Upgraded to 4-element Lit prototype extraction and added `getCardSize()` + `getGridOptions()` for Home Assistant Sections view compatibility.

## [1.1.3] - 2026-10-03

### Fixed
- Subclassed legacy `span-panel-card` / `span-panel-card-editor` and guarded `customElements.define`.

## [1.1.2] - 2026-10-02

### Changed
- **Corner Radius & Clipping**: Restored `overflow: hidden;` on `<ha-card>` to guarantee crisp, clean corner clipping across all Lovelace dashboard themes.
- **Registry Metadata**: Standardized `window.customCards` configuration with `documentationURL`.

## [1.1.1] - 2026-09-21

### Fixed
- Outage alert indicator and breaker priority toggle service calls.

## [1.1.0] - 2026-09-18

### Added
- Breaker priority controls and real-time power telemetry.
