# How Pošta's service behaves

Things learned while integrating eSpremnica for a production web shop in November 2026 — from Pošta's guides ("Navodila za uporabo spletnega servisa REST" v1.4, "Navodila za pripravo podatkovne strukture JSON" 12/2025), the contract's list of parcels and services, and answers from Pošta's integration team. Where a date is given, that is when Pošta confirmed it.

## The flow

One submission:

1. `R_GetGuid` — a token for this submission.
2. `C_PostData` — the parcel records, as a JSON string (`DataType` 4).
3. `R_GetStatus` — poll (first after about 3 s) until the data is processed. This returns the tracking number (`ParcelNumber`) and the number of the popis (`ProcessNumber`).
4. `R_GetDocument` — the label as a base64 PDF.

`D_PostDeleteParcel` storno-s a parcel. Submit the data on the day the parcel is handed to Pošta.

The same Basic-auth user and password work on test and production. The KomitentId and PogodbaId differ; production ones come from the shop's contract manager at Pošta. A shop using this module does not need to repeat the test submissions ([going-live.md](going-live.md)).

## Parcel types

From a MojPaket contract ("Seznam pošiljk in storitev MINI-MIDI-MAXI"):

| Id | Type | Limit |
|---|---|---|
| 138 | MojPaket Mini | 500 g |
| 133 | MojPaket Midi | 31.5 kg |
| 135 | MojPaket Maxi | above that |

MojPaket is domestic only. For parcels abroad the type id comes from configuration (`intlParcelType`, default 107 "Paket – mednarodni"). **That value was not confirmed by Pošta** — check it, and the customs requirements, before the first parcel abroad. Your contract may list different types; `PARCEL_TYPES` reflects the one this was built against.

## Services

| Code | Meaning | Allowed on |
|---|---|---|
| `D+1` | Guaranteed next-day delivery | Mini, Midi |
| `DOB` | Delivery note, returned signed | Midi, Maxi |
| `DO10.URE` | Delivery by 10:00 — only for destination post offices on Pošta's list | Midi |
| `PO16.URI` | Delivery after 16:00 | Midi |
| `D.18-20.U` | Delivery 18:00–20:00 (Ljubljana) | Midi |
| `RMA` | Manual handling | Midi |
| `AR` | Advice of delivery (povratnica) | Midi |
| `V` | Declared value — sent when `declaredValue` is set | |
| `ODKBN` / `ODK` | Cash on delivery — sent when `codAmount` is set | |

Delivery-time services (`D+1`, `DO10.URE`, `PO16.URI`, `D.18-20.U`, `D+0`) exclude each other.

### Cash on delivery

Sent as `ODKBN` with a UPN block of type 99, paid to your IBAN (`codIban`) with the shipment's `reference`. Set `codCode` to `ODK` if your contract uses that instead; then no UPN block is sent. The builder only offers COD within Slovenia.

## VEČ KOS

(Pošta, 2026-11-10.)

- The service **automatically** merges MojPaket **Midi / Maxi** parcels into a series (VEČ KOS) when one submission holds two or more parcels for the same addressee with **identical** name, second name line, address, postal code and post. They are then delivered together. Mini never merges.
- Delivery-time services (`D+1`, `DO10.URE`, …) must be on **every** parcel of the series, or the parcels travel separately. Other services (`V`, `DOB`) can be on any of them.
- `ODKBN`: recommended on one parcel — the last — with the full order amount.

Consequences:

- Sending each order in its own submission (what the Payload plugin does) means orders never merge by accident.
- To ship one order as several parcels on purpose, pass an array to `createShipment(cfg, [a, b, c])` with identical addressees.

## Labels

- The service returns **A6** (292 × 413 pt), or an **A4** sheet with up to four A6 labels. **There is no A5** (Pošta, 2026-11-10).
- For A5 sticker sheets this package lays the A6 label onto an A5 page: proportional, vector, with a margin. Pošta confirmed that is fine as long as the barcode stays sharp.
- Safeguard: if a single label ever arrives on an A4 sheet, the top-left slot is used rather than shrinking the whole sheet.
- Pošta also offers ZPL 100 × 150 mm for thermal printers. Not implemented here.

## Popis oddanih pošiljk

The handover list is tied to a submission. Ask with the guid of **any submission from that day** plus the date and you get the whole day; a fresh, unused guid answers 560 NoData. `R_GetDocument` with empty `Data` answered 412 on the test server, so `getPopis` tries the documented variants in turn.

## Tracking link

`https://moja.posta.si/tracking?trackingNumber=<number>` — confirmed by Pošta on 2026-11-11; the customer sees the status without a security code.

## Answers come in two encodings

Either plain JSON (when asked with `Accept-Encoding: identity`, which this client does) or base64 of a 4-byte length followed by gzip-compressed UTF-16LE JSON. `decodeBody` reads both. Field names are PascalCase in the guide and camelCase in some samples; the client accepts either.

## Phones

Pošta uses the phone for SMS notifications and for the courier, so the builder requires one. Slovenian numbers are sent in national form (`+386 41 …` → `041…`); numbers abroad keep the leading `+`.
