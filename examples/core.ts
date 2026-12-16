/** Example: the core client without Payload — a script, a cron job, another framework. */
import { writeFileSync } from 'node:fs'
import { cancelShipment, configFromEnv, createShipment, getPopis, labelPdf, refreshShipment } from '@webnet/posta-slovenije'

async function main() {
  const cfg = configFromEnv() // or createConfig({ user, pass, komitentId, pogodbaId, env: 'production', codIban })
  if (!cfg) throw new Error('POSTA_* variables are not set')

  let shipment = await createShipment(cfg, {
    parcelType: 133, // MojPaket Midi — or suggestParcelType(grams, country, cfg.intlParcelType)
    weightGrams: 2400,
    codAmount: 59.9, // 0 / omit for no cash on delivery
    services: ['D+1'],
    reference: 'Narocilo 1024',
    addressee: {
      name: 'Janez Novak',
      street: 'Prešernova ulica 12',
      postalCode: '4000',
      post: 'Kranj',
      country: 'SI',
      phone: '041 111 222',
      email: 'janez.novak@example.com',
    },
  })

  // Store shipment.guid with the order — labels, storno and the popis need it.
  if (shipment.state === 'processing') shipment = await refreshShipment(cfg, shipment.guid)
  if (shipment.state !== 'ok') throw new Error(shipment.error ?? 'Pošta is still processing — try refreshShipment() later.')

  console.log(shipment.trackingNumber, shipment.trackingUrl)
  writeFileSync('spremnica.pdf', await labelPdf(cfg, shipment.guid, [shipment.trackingNumber!], 'a5'))
  writeFileSync('popis.pdf', await getPopis(cfg, shipment.guid))

  // Changed your mind:
  await cancelShipment(cfg, shipment.guid, shipment.trackingNumber!)
}

void main()
