import { describe, expect, it } from 'vitest'
import { buildTrackingEmail, TRACKING_EMAIL_LOCALES, TRACKING_EMAIL_TEXTS, trackingEmailLocale } from '../src'

const brand = {
  name: 'Trgovina Test',
  logoUrl: 'https://shop.example/logo.png',
  url: 'https://shop.example',
  supportEmail: 'info@shop.example',
  colors: { primary: '#e30613', onPrimary: '#ffffff' },
  footer: ['Test d.o.o.', 'Testna ulica 1, 1000 Ljubljana'],
}

describe('buildTrackingEmail', () => {
  it('builds subject, HTML and text in Slovenian with the brand applied', () => {
    const m = buildTrackingEmail({ brand, trackingNumber: 'CE000000007SI', orderNumber: 1024, codAmount: 59.9 })
    expect(m.locale).toBe('sl')
    expect(m.subject).toBe('Naročilo #1024 je odposlano — številka za sledenje')
    expect(m.html).toContain('<html lang="sl">')
    expect(m.html).toContain('src="https://shop.example/logo.png"')
    expect(m.html).toContain('background:#e30613')
    expect(m.html).toContain('href="https://moja.posta.si/tracking?trackingNumber=CE000000007SI"')
    expect(m.html).toContain('CE000000007SI')
    expect(m.html).toContain('Ob prevzemu poravnate 59,90')
    expect(m.html).toContain('pišite na info@shop.example')
    expect(m.html).toContain('Test d.o.o.<br>Testna ulica 1, 1000 Ljubljana')
    expect(m.text).toContain('Številka za sledenje: CE000000007SI')
    expect(m.text).toContain('Pošiljko spremljate tukaj: https://moja.posta.si/tracking?trackingNumber=CE000000007SI')
    expect(m.text).not.toContain('<')
  })

  it('has every text in all six languages', () => {
    const keys = Object.keys(TRACKING_EMAIL_TEXTS.sl).sort()
    for (const l of TRACKING_EMAIL_LOCALES) {
      expect(Object.keys(TRACKING_EMAIL_TEXTS[l]).sort()).toEqual(keys)
      const m = buildTrackingEmail({ brand, trackingNumber: 'X1', orderNumber: 5, locale: l })
      expect(m.locale).toBe(l)
      expect(m.subject).toContain('#5')
      expect(m.html).not.toMatch(/\{(order|tracking|amount|email|brand)\}/)
    }
  })

  it('resolves regional codes and falls back for unknown languages', () => {
    expect(trackingEmailLocale('de-AT')).toBe('de')
    expect(trackingEmailLocale('fr')).toBe('en')
    expect(trackingEmailLocale(undefined)).toBe('sl')
    expect(buildTrackingEmail({ brand, trackingNumber: 'X', locale: 'it', fallbackLocale: 'sl' }).locale).toBe('sl')
  })

  it('lets texts be overridden per language, and a new language be added', () => {
    const m = buildTrackingEmail({ brand, trackingNumber: 'X1', orderNumber: 9, texts: { sl: { heading: 'Paket {brand} je na poti', button: 'Kje je paket?' } } })
    expect(m.html).toContain('Paket Trgovina Test je na poti')
    expect(m.html).toContain('Kje je paket?')
    expect(m.html).toContain('Pozdravljeni,')
    const it = buildTrackingEmail({ brand, trackingNumber: 'X1', locale: 'it', texts: { it: { ...TRACKING_EMAIL_TEXTS.en, heading: 'Il tuo pacco è in viaggio' } } })
    expect(it.locale).toBe('it')
    expect(it.html).toContain('Il tuo pacco è in viaggio')
  })

  it('leaves out what it has no data for', () => {
    const m = buildTrackingEmail({ brand: { name: 'Mini' }, trackingNumber: 'X1', locale: 'en' })
    expect(m.subject).toBe('Order has shipped — tracking number')
    expect(m.html).not.toContain('<img')
    expect(m.html).toContain('>Mini</span>')
    expect(m.html).not.toContain('Questions?')
    expect(m.html).not.toContain('on delivery')
    expect(m.html).not.toContain('>Order<')
  })

  it('escapes values and refuses unsafe links and CSS', () => {
    const m = buildTrackingEmail({
      brand: { name: '<b>Shop</b>', logoUrl: 'javascript:alert(1)', url: 'data:text/html,x', colors: { primary: 'red;background:url(x)' }, fontFamily: 'Inter"><script>' },
      trackingNumber: 'X"1<',
      trackingUrl: 'javascript:alert(1)',
      orderNumber: '<7>',
    })
    expect(m.html).not.toContain('<b>Shop</b>')
    expect(m.html).toContain('&lt;b&gt;Shop&lt;/b&gt;')
    expect(m.html).not.toContain('javascript:')
    expect(m.html).not.toContain('data:text')
    expect(m.html).not.toContain('<script>')
    expect(m.html).not.toContain('url(x)')
    expect(m.html).toContain('background:#111827')
    expect(m.html).toContain('trackingNumber=X%221%3C')
  })

  it('needs a tracking number and a brand name', () => {
    expect(() => buildTrackingEmail({ brand, trackingNumber: '' })).toThrow(/trackingNumber/)
    expect(() => buildTrackingEmail({ brand: {} as any, trackingNumber: 'X' })).toThrow(/brand/)
  })
})
