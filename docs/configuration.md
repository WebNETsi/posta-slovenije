# Configuration

Every function takes a `PostaConfig`. Build it one of two ways.

## From environment variables

```ts
import { configFromEnv } from '@webnet/posta-slovenije'

const cfg = configFromEnv() // null until the four required variables are set
```

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `POSTA_USER` | yes | | Basic-auth user. Same on test and production. |
| `POSTA_PASS` | yes | | Basic-auth password. |
| `POSTA_KOMITENT_ID` | yes | | KomitentId. Test and production ids differ. |
| `POSTA_POGODBA_ID` | yes | | PogodbaId (contract). Test and production ids differ. |
| `POSTA_ENV` | | `test` | `test` → tstePortal.posta.si, `production` → ePortal.posta.si. |
| `POSTA_PODRUZNICA_ID` | | `0` | PodruznicaId. |
| `POSTA_POSTA_ID` | | `7773` | PostaId of the Authentication block. Use the value from Pošta's instructions for your contract. |
| `POSTA_COD_CODE` | | `ODKBN` | Service code for cash on delivery: `ODKBN` (paid to your IBAN, no UPN form) or `ODK`. |
| `POSTA_COD_IBAN` | for COD | | The IBAN that ODKBN is paid out to. |
| `POSTA_INTL_PARCEL_TYPE` | | `107` | Parcel type id for parcels abroad. Not part of the MojPaket list — confirm with Pošta. |
| `POSTA_LABEL_FORMAT` | | `a5` | Default label format: `a5`, `a6` or `a4`. |
| `POSTA_A5_MARGIN_MM` | | `3` | Margin around the label on an A5 page. |
| `POSTA_API_URL` | | | Overrides the service URL. |
| `POSTA_TIMEOUT_MS` | | `30000` | Timeout of one HTTP call. |

`configFromEnv(env)` accepts any object in place of `process.env`, which is handy when one process serves several shops:

```ts
const cfg = configFromEnv({ POSTA_USER: shop.postaUser, POSTA_PASS: shop.postaPass, /* … */ })
```

## Explicitly

```ts
import { createConfig } from '@webnet/posta-slovenije'

const cfg = createConfig({
  user: '…',
  pass: '…',
  komitentId: 123456,
  pogodbaId: 654321,
  env: 'production',      // default 'test'
  postaId: '7773',
  podruznicaId: 0,
  codCode: 'ODKBN',
  codIban: 'SI56…',
  intlParcelType: 107,
  labelFormat: 'a5',
  a5MarginMm: 3,
  timeoutMs: 30_000,
  // apiUrl: 'https://…/api/',   // override the service URL
  // fetch: myFetch,             // replace global fetch (tests, proxies)
})
```

`createConfig` throws when `user`, `pass`, `komitentId` or `pogodbaId` is missing.

## In the Payload plugin

The plugin calls `configFromEnv()` on every request by default, so changing `.env` and restarting is enough. To supply the config yourself (per-tenant credentials, credentials stored in a global):

```ts
postaPlugin({
  config: async () => {
    const s = await getShippingSettings()
    return s.postaUser ? createConfig({ user: s.postaUser, pass: s.postaPass, komitentId: s.komitentId, pogodbaId: s.pogodbaId, env: s.live ? 'production' : 'test' }) : null
  },
  // …
})
```

Return `null` for "not set up"; the panel then shows a hint instead of the form.

## Test or production?

`cfg.test` is `true` on the test server. The plugin stores it with every submission (`posta.test`) and the panel shows a "testni strežnik" badge, so a test label is never mistaken for a real one. The CLI's `test` command refuses to run when `POSTA_ENV=production`.
