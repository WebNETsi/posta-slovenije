# Changelog

## 1.1.0 — 2026-12-16

### Added
- **Tracking e-mail.** `buildTrackingEmail()` in the core: a table-based HTML + plain-text e-mail in sl, en, de, hr, sr and mk, styled through an `EmailBrand` (logo, colours, font, corner radius, footer) with every text overridable per language.
- **Plugin `email` option.** The plugin sends that e-mail through Payload's e-mail adapter: `brand` (object or per-order function), `locale`, `to`, `orderNumber`, `texts`, `from`, `replyTo`, `bcc`, `render` (your own HTML instead of the built-in template) and `afterSend`.
- `GET /:id/posta/email-preview` — the e-mail for an order as an HTML page, also before a shipment exists; linked from the panel.
- **Panel theming.** `panel: { className, styles }` and `postaPanelField(name, { className, styles })`; the stylesheet is driven by `--wps-*` variables.
- `mapOrder` can return `trackingNote` and `trackingSentMessage`; the panel shows who the tracking e-mail went to.

### Changed
- `trackingEmailSentAt` is added when either `email` or `sendTracking` is set.
- `sendTracking` is unchanged and takes precedence over `email`.

No breaking changes from 1.0.0.

## 1.0.0 — 2026-12-16

First release, extracted from an in-house shop integration.

### Core
- eSpremnica REST client: `getGuid`, `postData`, `getStatus`, `waitForStatus`, `getDocument`, `deleteParcel`, `getPopis`.
- Shipment builder and local validation: `buildRecord`, `validateShipment`, `suggestParcelType`, `normalisePhone`, `trackingUrl`.
- Labels: `labelPdf` (A5 enlarged from A6, A6, 4× on A4) and `toA5`.
- New high-level flow: `createShipment` (one or several parcels in a submission), `refreshShipment`, `cancelShipment`, `interpretStatus`.
- Config is an object (`createConfig`, `configFromEnv`); no function reads `process.env` on its own.
- Validation and status messages in Slovenian (default) and English.

### Payload plugin
- `postaPlugin`: adds the `posta` group and tracking fields, seven endpoints and the `PostaPanel` order-screen component (Slovenian / English).
- Access defaults to the collection's `update` access.
- Hooks: `beforeCreate`, `afterCreate`, `afterCancel`; optional `sendTracking`.

### CLI
- `posta-slovenije check`, `test`, `test --final`.

### Differences from the original in-house code
- `buildRecord(input, { codCode, codIban })`, `suggestParcelType(grams, country, intlType)` and `labelFormat(value, fallback)` take what they used to read from `process.env`. The record they produce is unchanged (covered by a parity test against the original implementation).
- A failed connection is reported as a `PostaError` ("povezava ni uspela") instead of a raw fetch error.
- `OPTIONAL_SERVICES` entries have an `en` label next to `sl`.
