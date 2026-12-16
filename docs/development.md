# Development

```bash
npm install --legacy-peer-deps   # or pnpm install
npm run typecheck                # src, tests and examples
npm test                         # vitest
npm run build                    # tsup → dist/
npm run check                    # all three
```

## Layout

```
src/
  index.ts          core entry
  config.ts         PostaConfig, createConfig, configFromEnv
  client.ts         raw eSpremnica calls
  shipment.ts       eOddajaData builder, validation, parcel types and services
  labels.ts         A5 / A6 / A4 label PDFs
  workflow.ts       createShipment, refreshShipment, cancelShipment
  email.ts          buildTrackingEmail — the brandable tracking e-mail
  errors.ts         PostaError
  payload/
    index.ts        plugin entry          → @webnet/posta-slovenije/payload
    plugin.ts       postaPlugin
    endpoints.ts    the endpoints
    fields.ts       field definitions, hasField
    messages.ts     staff-facing strings (sl / en)
    types.ts        plugin options
    client.tsx      PostaPanel            → @webnet/posta-slovenije/payload/client
  cli/index.ts      posta-slovenije check | test
test/
  core.test.ts      client against a fake service, builder, labels
  email.test.ts     the tracking e-mail: languages, branding, escaping
  payload.test.ts   plugin config and endpoints against an in-memory Payload
  panel.test.tsx    the panel in jsdom
  fixtures/golden.json   output of the ORIGINAL in-house builder — the parity test compares against it
examples/           usage, type-checked with the rest
```

## Tests never call Pošta

Every test runs against a fake service (`test/helpers.ts`). To check against the real test server, use the CLI with test credentials: `node dist/cli.js check` and `node dist/cli.js test`.

`fixtures/golden.json` was produced by the original in-house `shipment.ts` this package replaced. If a change to `buildRecord` or `validateShipment` breaks the parity test, the wire format or the staff messages changed — make sure that is intended, and regenerate the file only then.

## Why `dist/` is committed

Projects install this straight from git. pnpm does not run build scripts of dependencies by default, so the built files have to be in the repo. **Run `npm run build` and commit `dist/` together with the source change.** `npm run release:check` fails when `dist/` is out of date.

## Releasing

1. Update `CHANGELOG.md` and the version in `package.json`.
2. `npm run check`
3. Commit (source + `dist/`), then tag: `git tag v1.1.1 && git push --follow-tags`.
4. In each project: `pnpm add "git+https://github.com/WebNETsi/posta-slovenije.git#v1.1.1"`.

Projects pin a tag, so nothing changes under them until they bump it. Use semver: a change to a function signature, an endpoint's response or a field name is a major version.

## Adding a parcel type or service

Both live in `src/shipment.ts` (`PARCEL_TYPES`, `OPTIONAL_SERVICES`). A service needs its code, a Slovenian and an English label, and the parcel type ids it is allowed on. The panel picks them up from the `GET /:id/posta` response; nothing else needs changing.
