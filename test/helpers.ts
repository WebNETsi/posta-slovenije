import { gzipSync } from 'node:zlib'
import { createConfig, type PostaConfig } from '../src'

export type Call = { route: string; body: any; headers: Record<string, string> }

/** A fake eSpremnica service: `handler` gets the route + parsed body and returns ProviderResponse.Value (or throws {code,value}). */
export function fakePosta(handler: (route: string, body: any) => unknown, extra: Partial<Parameters<typeof createConfig>[0]> = {}) {
  const calls: Call[] = []
  const fetchImpl = (async (url: any, init: any) => {
    const route = String(url).split('/api/')[1]
    const body = JSON.parse(init.body)
    calls.push({ route, body, headers: init.headers })
    let payload: any
    try {
      payload = { Code: 200, Value: await handler(route, body) }
    } catch (e: any) {
      payload = { Code: e.code ?? 500, Value: e.value ?? '' }
    }
    return new Response(JSON.stringify(payload), { status: 200 })
  }) as unknown as typeof fetch
  const cfg: PostaConfig = createConfig({
    user: 'u',
    pass: 'p',
    komitentId: 111,
    pogodbaId: 222,
    codIban: 'SI56000000000000000',
    fetch: fetchImpl,
    ...extra,
  })
  return { cfg, calls }
}

/** The compressed answer format: base64( 4-byte length + gzip( UTF-16LE JSON ) ). */
export function compressed(value: unknown): string {
  const json = Buffer.from(JSON.stringify(value), 'utf16le')
  const len = Buffer.alloc(4)
  len.writeUInt32LE(json.length)
  return Buffer.concat([len, gzipSync(json)]).toString('base64')
}

export const okStatus = (numbers: string[], processNumber = 9001) => ({
  ResultCode: 3,
  ProcessNumber: processNumber,
  Errors: [],
  ParcelsNumbers: numbers.map((n, i) => ({ RecordNumber: i + 1, ParcelNumber: n })),
})
