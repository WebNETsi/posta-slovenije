# Changelog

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
