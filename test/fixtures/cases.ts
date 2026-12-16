/** Shipments used by the parity test (golden.json was produced by the original in-house code, 2026-12-16). */
const A = (name: string, street: string, postalCode: string, post: string, phone: string, email: string, name2 = '', country = 'SI') => ({
  name, name2, street, postalCode, post, country, phone, email,
})

export const cases = [
  { label: 'Mini', input: { parcelType: 138, weightGrams: 320, services: [], reference: 'Narocilo T1', addressee: A('Janez Novak', 'Prešernova ulica 12', '4000', 'Kranj', '041111222', 'janez.novak@example.com') } },
  { label: 'Mini + ODKBN + D+1', input: { parcelType: 138, weightGrams: 450, codAmount: 24.9, services: ['D+1'], reference: 'Narocilo T2', addressee: A('Maja Kovač', 'Gosposka ulica 5', '2000', 'Maribor', '+386 31 222 333', 'maja.kovac@example.com') } },
  { label: 'Midi + V + ODKBN', input: { parcelType: 133, weightGrams: 3200.4, codAmount: 129.9, declaredValue: 129.9, services: [], reference: 'Narocilo T3', addressee: A('Peter Horvat', 'Cankarjeva cesta 8', '5000', 'Nova Gorica', '040333444', 'peter.horvat@example.com') } },
  { label: 'Midi + DO10.URE + DOB', input: { parcelType: 133, weightGrams: 4800, services: ['DO10.URE', 'DOB'], reference: 'Narocilo T4', addressee: A('Luka Mlakar', 'Slovenska cesta 40', '1000', 'Ljubljana', '041555666', '') } },
  { label: 'Maxi + DOB + V + ODKBN, company', input: { parcelType: 135, weightGrams: 58000, codAmount: 489.005, declaredValue: 489, services: ['DOB'], reference: 'Narocilo T5', addressee: A('Ivan Testić', 'Celovška cesta 150', '1000', 'Ljubljana', '041888999', 'servis@example.com', 'Avtoservis Testić s.p.') } },
  { label: 'International HR', input: { parcelType: 107, weightGrams: 2100, services: [], reference: 'Narocilo T6', invoice: '1006', addressee: A('Ivana Horvat', 'Ilica 10', '10000', 'Zagreb', '+385 91 1234 567', 'ivana@example.com', '', 'HR') } },
  { label: 'Invalid: too heavy Mini, no phone, two time services', input: { parcelType: 138, weightGrams: 900, services: ['D+1', 'DO10.URE'], reference: 'Narocilo T7', addressee: A('Brez Telefona', 'Ulica 1', '100', 'Ljubljana', '', '') } },
  { label: 'Invalid: MojPaket abroad with COD', input: { parcelType: 133, weightGrams: 1000, codAmount: 10, services: [], reference: 'Narocilo T8', addressee: A('Hans Muster', 'Hauptstrasse 1', '9020', 'Klagenfurt', '+43 660 1234567', '', '', 'AT') } },
  { label: 'Invalid: unknown country, long name', input: { parcelType: 107, weightGrams: 0, services: [], reference: 'Narocilo T9', addressee: A('X'.repeat(80), 'Y'.repeat(70), 'AB1', 'London', '+44 20 1234', '', '', 'GB') } },
]
