# Core API

```ts
import { … } from '@webnet/posta-slovenije'
```

Everything is a plain async function that takes a [`PostaConfig`](configuration.md) first. Nothing reads `process.env` except `configFromEnv()`.

## The short version

| You want to | Call |
|---|---|
| Create a shipment and get the tracking number | `createShipment(cfg, input)` |
| Ask again when Pošta was still processing | `refreshShipment(cfg, guid)` |
| Get the label PDF | `labelPdf(cfg, guid, [trackingNumber], 'a5')` |
| Storno a parcel | `cancelShipment(cfg, guid, trackingNumber)` |
| Get the day's handover list | `getPopis(cfg, guid, '2026-11-10')` |
| Check the data before sending | `validateShipment(input)` |
| Build the customer's tracking link | `trackingUrl(trackingNumber)` |
| Build a branded tracking e-mail | `buildTrackingEmail({ brand, trackingNumber, … })` |

Keep the **guid** of every submission with the order. Labels, storno and the popis all need it.

## Shipments

### `ShipmentInput`

```ts
type ShipmentInput = {
  parcelType: number          // 138 Mini, 133 Midi, 135 Maxi, or the international type
  weightGrams: number
  codAmount?: number | null   // cash on delivery; 0 / omitted = none
  declaredValue?: number | null // označena vrednost (service V)
  services: string[]          // codes from OPTIONAL_SERVICES, e.g. ['D+1']
  addressee: {
    name: string
    name2?: string            // second line, usually the company
    street: string
    postalCode: string
    post: string              // post office / town name
    country: string           // ISO alpha-2
    phone: string
    email?: string            // Pošta notifies by e-mail when present
  }
  reference: string           // shown on tracking and on the COD payment, e.g. 'Narocilo 1024'
  invoice?: string            // for parcels abroad
}
```

### `createShipment(cfg, input | input[], options?)`

Runs the whole flow: validate → `R_GetGuid` → `C_PostData` → poll `R_GetStatus`.

```ts
const r = await createShipment(cfg, input, {
  waitMs: 25_000,                    // how long to wait for processing (default 25 s)
  locale: 'sl',                      // language of validation / status messages ('sl' | 'en')
  onSubmitted: (guid) => saveGuid(guid), // called right after the data was accepted, before polling
})
```

Returns a `ShipmentResult`:

```ts
{
  guid: string
  state: 'ok' | 'processing' | 'error'
  parcels: { recordNumber, trackingNumber, trackingUrl }[]
  trackingNumber?: string   // first parcel
  trackingUrl?: string
  processNumber?: number    // number of the popis
  error?: string            // when state is 'error'
  status: ProcessStatus     // the raw answer
}
```

- `ok` — processed; the tracking numbers are in `parcels`.
- `processing` — Pošta had not finished within `waitMs`. Nothing is lost: call `refreshShipment(cfg, guid)` later. Use `onSubmitted` to persist the guid before the wait, in case your request is cut short.
- `error` — Pošta refused the *data*; `error` holds its own description.

It **throws** `PostaValidationError` (with `.problems: string[]`) when the local checks fail — nothing was sent — and `PostaError` when the service cannot be reached or rejects the call (bad credentials, etc.).

Pass an **array** to send several parcels in one submission. That is how a VEČ KOS series is made; see [posta-notes.md](posta-notes.md#več-kos).

### `refreshShipment(cfg, guid, { waitMs?, locale? })`

Polls again (default 10 s) and returns a `ShipmentResult`.

### `cancelShipment(cfg, guid, trackingNumber)`

Storno of the parcel's e-data. The label becomes void. Only works for a parcel that was submitted successfully.

### `validateShipment(input, locale?)`

Returns a list of problems in plain Slovenian (or English): missing weight, weight over the type's limit, MojPaket abroad, unknown country, missing name / street / postal code / post / phone, a Slovenian postal code that is not 4 digits, COD abroad, more than one delivery-time service, a service not offered for the parcel type. An empty list means "send it".

### `suggestParcelType(grams, country?, intlType?)`

The smallest MojPaket that takes the weight — 138 up to 500 g, 133 up to 31.5 kg, else 135 — or `intlType` (default 107) outside Slovenia.

### Constants

- `PARCEL_TYPES` — `{ 138: { label, maxGrams }, 133: …, 135: … }`
- `OPTIONAL_SERVICES` — `{ code, sl, en, types }[]`: D+1, DOB, DO10.URE, PO16.URI, D.18-20.U, RMA, AR, each with the parcel types it is allowed on
- `EXCLUSIVE_TIME` — delivery-time services that exclude each other
- `SUPPORTED_COUNTRIES`, `countryId(alpha2)` — Pošta's country ids (EU members)
- `DEFAULT_INTL_PARCEL_TYPE` — 107

### Lower level

`buildRecord(input, { codCode?, codIban?, recordNumber? })` builds one eOddajaData record; `normalisePhone(raw, country)` formats a phone the way Pošta's samples do; `trackingUrl(number)` returns `https://moja.posta.si/tracking?trackingNumber=…`.

## Labels and documents

### `labelPdf(cfg, guid, trackingNumbers, format?)` → `Buffer`

| Format | Result |
|---|---|
| `a5` | One label per A5 page. Pošta's A6 label enlarged proportionally, vector, with `cfg.a5MarginMm` margin. |
| `a6` | Pošta's own label, untouched. |
| `a4` | Up to four A6 labels on one A4 sheet (laid out by Pošta). |

`format` defaults to `cfg.labelFormat`. All numbers must belong to the same submission (guid).

### `toA5(pdf, marginMm?)` → `Buffer`

The A6 → A5 step on its own, for a PDF you already have.

### `getPopis(cfg, guid, date?)` → `Buffer`

The popis oddanih pošiljk as a PDF. Pošta ties it to a submission: pass the guid of **any submission from that day** and the date (`YYYY-MM-DD`, default today) to get the whole day. A fresh, unused guid answers "NoData".

### `getDocument(cfg, guid, data, { paperSize? })`

The raw `R_GetDocument` call behind both of the above.

## Tracking e-mail

### `buildTrackingEmail(input)` → `{ subject, html, text, locale }`

The "your parcel is on its way" e-mail, with no dependency on any mailer or framework — send the result with whatever the project uses.

```ts
const mail = buildTrackingEmail({
  brand: { name: 'Moja trgovina', logoUrl: 'https://…/logo.png', colors: { primary: '#e30613' }, supportEmail: 'info@…' },
  trackingNumber: shipment.trackingNumber!,
  trackingUrl: shipment.trackingUrl,   // default: Pošta's public tracking link
  orderNumber: 1024,
  locale: 'sl',                        // sl | en | de | hr | sr | mk; others fall back to English
  codAmount: 59.9,                     // adds the cash-on-delivery line
  texts: { sl: { heading: 'Paket je na poti' } },
})
await mailer.send({ to, subject: mail.subject, html: mail.html, text: mail.text })
```

- `EmailBrand` — `name` (required), `logoUrl`, `logoWidth`, `url`, `supportEmail`, `colors` (`primary`, `onPrimary`, `text`, `muted`, `background`, `card`, `border`, `header`, `onHeader`), `fontFamily`, `radius`, `footer`.
- `TRACKING_EMAIL_TEXTS` holds the built-in wording per language; `TRACKING_EMAIL_LOCALES` lists the languages; `trackingEmailLocale(code)` tells which one a code resolves to.
- The HTML is table-based with inline styles, for mail clients. Values are escaped; only `http(s)` links and plain CSS values are let through.

The Payload plugin uses this for its `email` option — see [payload-plugin.md](payload-plugin.md#tracking-e-mail).

## Raw client

`getGuid(cfg)`, `postData(cfg, guid, records)`, `getStatus(cfg, guid)`, `waitForStatus(cfg, guid, maxMs?)`, `deleteParcel(cfg, guid, number)`, and `call(cfg, route, body)` for anything not wrapped yet. `interpretStatus(guid, status, locale?)` turns a `ProcessStatus` into a `ShipmentResult`.

`ProcessStatus.resultCode`: 0 in transmission, 1 transmitted, 2 in progress, **3 OK**, 4 errors, 5 invalid input, 6 no data, 7 CN23 errors. Codes 0, 1, 2 and 8 count as "still processing" (`PENDING_CODES`).

`decodeBody(raw)` reads both answer formats the service uses: plain JSON, and base64 of a gzip-compressed UTF-16 JSON.

## Errors

| Class | When | Useful fields |
|---|---|---|
| `PostaValidationError` | Local checks failed in `createShipment`; nothing was sent. | `problems: string[]` |
| `PostaError` | The service answered with a code other than 200, an unreadable body, or could not be reached. | `code?: number` — ProviderResponse.Code or the HTTP status |

Service codes: 400 BadRequest, 401 Unauthorized, 403 Forbidden, 408 TimeOut, 412 InvalidArguments, 500 InternalServerError, 501 NotImplemented, 550 ValidationError, 560 NoData, 600 TryAgain. `waitForStatus` retries 600 by itself.

`PostaValidationError` extends `PostaError`, so one `catch (e) { if (e instanceof PostaError) … }` covers both. Messages are written for staff, in Slovenian by default.

## CLI

```bash
pnpm exec posta-slovenije check              # credentials accepted? asks for a GUID, sends no parcel data
pnpm exec posta-slovenije test               # 10 made-up parcels in one submission → labels + popis
pnpm exec posta-slovenije test --final       # closing test: one submission per parcel + a VEČ KOS series
#   --env-file=<path>   default .env        --out=<dir>   default posta-test / posta-test-final
```

`test` refuses to run against production.
