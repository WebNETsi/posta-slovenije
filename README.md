# @webnet/posta-slovenije

Pošta Slovenije **eSpremnica** (REST) for Node projects: create shipments, get tracking numbers, print labels (A5 / A6 / 4× on A4), storno parcels and fetch the daily handover list (popis oddanih pošiljk).

It comes in two layers:

| Import | What it is | Needs |
|---|---|---|
| `@webnet/posta-slovenije` | The client and shipment builder. No framework. | Node 20+ |
| `@webnet/posta-slovenije/payload` | A Payload CMS plugin: fields, endpoints, an order-screen panel and a brandable tracking e-mail. | Payload 3, React 19 |

There is also a small CLI (`posta-slovenije check` / `test`) for checking credentials and running the test submissions Pošta asks for before going live.

Extracted from a production web shop, where Pošta's test server processed its test submissions (Mini, Midi, Maxi, VEČ KOS, ODKBN, V, D+1, DO10.URE, DOB, popis, labels, storno) without errors in November 2026.

## Install

`dist/` is committed, so installing straight from git needs no build step. Pin a tag:

```bash
pnpm add "git+https://github.com/WebNETsi/posta-slovenije.git#v1.1.0"
# or, with SSH keys:
pnpm add "git+ssh://git@github.com/WebNETsi/posta-slovenije.git#v1.1.0"
```

Every machine that runs `pnpm install` (your laptop, the server, CI) needs read access to the repo.

Then copy the `POSTA_*` block from [.env.example](.env.example) into the project's `.env` and check it:

```bash
pnpm exec posta-slovenije check
```

## Quick start: Payload

```ts
// payload.config.ts
import { postaPlugin } from '@webnet/posta-slovenije/payload'

export default buildConfig({
  // …
  plugins: [
    postaPlugin({
      collection: 'orders',
      mapOrder: ({ order }) => ({
        addressee: {
          name: order.shippingAddress?.name,
          street: order.shippingAddress?.street,
          postalCode: order.shippingAddress?.postalCode,
          post: order.shippingAddress?.city,
          country: order.shippingAddress?.country ?? 'SI',
          phone: order.shippingAddress?.phone,
          email: order.email,
        },
        weightGrams: 2400,
        codAmount: order.paymentMethod === 'cod' ? Number(order.total) : 0,
      }),
      // Optional: the plugin sends the tracking e-mail, in your colours.
      email: {
        brand: { name: 'Moja trgovina', logoUrl: 'https://moja-trgovina.si/logo.png', colors: { primary: '#e30613' } },
      },
    }),
  ],
})
```

Then regenerate the import map and update the database schema (the plugin adds fields to the collection):

```bash
pnpm payload generate:importmap
pnpm payload generate:types
# + your usual schema step: a migration, or push in development
```

The order screen now has a **Pošiljka · Pošta Slovenije** panel. Full guide: [docs/payload-plugin.md](docs/payload-plugin.md).

## Quick start: core only

```ts
import { configFromEnv, createShipment, labelPdf } from '@webnet/posta-slovenije'

const cfg = configFromEnv()!
const shipment = await createShipment(cfg, {
  parcelType: 133, // MojPaket Midi
  weightGrams: 2400,
  services: [],
  reference: 'Narocilo 1024',
  addressee: { name: 'Janez Novak', street: 'Prešernova ulica 12', postalCode: '4000', post: 'Kranj', country: 'SI', phone: '041111222' },
})

if (shipment.state === 'ok') {
  const pdf = await labelPdf(cfg, shipment.guid, [shipment.trackingNumber!], 'a5')
}
```

Full reference: [docs/core-api.md](docs/core-api.md).

## Documentation

- [Configuration](docs/configuration.md) — every `POSTA_*` variable and `createConfig()` option
- [Core API](docs/core-api.md) — functions, types, errors
- [Payload plugin](docs/payload-plugin.md) — options, fields, endpoints, the panel and its styling, the tracking e-mail and its branding, hooks
- [How Pošta's service behaves](docs/posta-notes.md) — parcel types, services, VEČ KOS, labels, popis, things Pošta confirmed
- [Going live](docs/going-live.md) — test submissions, closing test, production checklist
- [Development](docs/development.md) — build, test, release
- [Changelog](CHANGELOG.md)

Examples: [examples/core.ts](examples/core.ts), [examples/payload-plugin.ts](examples/payload-plugin.ts).

## What it does not do

- **PHP / WordPress.** This is a Node package. WooCommerce shops need a separate port.
- **ZPL labels** for thermal printers (Pošta offers 100 × 150 mm ZPL; only PDF is implemented).
- **Customs forms (CN23).** Parcels abroad are sent with the basic international block only; confirm the parcel type and requirements with Pošta before the first one.
- **Several parcels per order in the Payload panel.** The core can send a multi-parcel submission (`createShipment(cfg, [a, b, c])`, which is how a VEČ KOS series is made); the panel creates one parcel per order.
- **Tracking events.** It builds the public tracking link; it does not poll delivery status.
