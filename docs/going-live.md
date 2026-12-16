# Going live

Pošta issues production ids only after it has seen test submissions from your integration. The CLI runs them for you.

## 1. Test credentials

Get the Basic-auth user and password plus the **test** KomitentId and PogodbaId from Pošta, put them in `.env` with `POSTA_ENV=test`, then:

```bash
pnpm exec posta-slovenije check
```

It asks the service for a GUID and sends no parcel data. "OK — TEST server accepted the credentials" means the connection and the ids work.

## 2. Test submission

```bash
pnpm exec posta-slovenije test
```

Sends ten made-up parcels in one submission — Mini, Midi and Maxi with cash on delivery, declared value, D+1, DO10.URE and DOB — and saves into `./posta-test/`:

- `spremnica-NN-<number>.pdf` — each label (A5)
- `vse-nalepke-A4.pdf` — all labels on A4 sheets
- `popis-oddanih-posiljk.pdf` — the handover list
- `oddaja.json` — exactly what was sent

Pošta asks for test data covering every parcel type and service used in production, then one popis and ten labels by e-mail. Send the files to your contact at Pošta. If your contract has other services, test those too with a short script built on `createShipment`.

## 3. Closing test

Pošta then asks for a closing test "as in production":

```bash
pnpm exec posta-slovenije test --final
```

Eight parcels, **each in its own submission with a different addressee** (as the Payload panel sends them), plus one intended VEČ KOS series (3 × Midi, same addressee, D+1 on all, ODKBN on the last only). Output in `./posta-test-final/`: every label in A5 and A6, an A4 sheet of the series, the day's popis and `seznam.txt` listing what is what. Send Pošta the popis and some labels.

Both commands refuse to run when `POSTA_ENV=production`.

## 4. Production checklist

1. Put the **production** KomitentId and PogodbaId in `.env` and set `POSTA_ENV=production`.
2. Set `POSTA_COD_IBAN` to the account cash on delivery should be paid to.
3. Confirm `POSTA_POSTA_ID` with Pošta.
4. Run `pnpm exec posta-slovenije check` — it should now say PRODUCTION.
5. Restart the app. The panel's "testni strežnik" badge disappears.
6. Create the first real shipment, print the label and check the barcode scans.
7. Open the first parcel's tracking link in a private browser window.
8. Before the first parcel abroad: confirm the international parcel type id and customs requirements with Pošta.

Shipments created on the test server keep `posta.test = true` on the order, so you can tell them from real ones later.
