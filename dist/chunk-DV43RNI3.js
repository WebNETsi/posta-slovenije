// src/config.ts
var TEST_API_URL = "https://tstePortal.posta.si/Services/eSpremnica.Provider/WebApi/api/";
var PRODUCTION_API_URL = "https://ePortal.posta.si/Services/eSpremnica.Provider/WebApi/api/";
var isLabelFormat = (v) => v === "a5" || v === "a6" || v === "a4";
function createConfig(o) {
  if (!o.user || !o.pass) throw new Error("posta-slovenije: user and pass are required.");
  if (!Number(o.komitentId) || !Number(o.pogodbaId)) throw new Error("posta-slovenije: komitentId and pogodbaId are required.");
  const test = (o.env ?? "test") !== "production";
  const baseUrl = o.apiUrl || (test ? TEST_API_URL : PRODUCTION_API_URL);
  const margin = Number(o.a5MarginMm);
  return {
    baseUrl: baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`,
    user: o.user,
    pass: o.pass,
    test,
    auth: {
      KomitentId: Number(o.komitentId),
      PogodbaId: Number(o.pogodbaId),
      PodruznicaId: Number(o.podruznicaId) || 0,
      PostaId: String(o.postaId || "7773")
    },
    codCode: (o.codCode || "ODKBN").toUpperCase(),
    codIban: o.codIban || "",
    intlParcelType: Number(o.intlParcelType) || 107,
    labelFormat: isLabelFormat(o.labelFormat) ? o.labelFormat : "a5",
    a5MarginMm: o.a5MarginMm == null || Number.isNaN(margin) ? 3 : margin,
    timeoutMs: Number(o.timeoutMs) || 3e4,
    fetch: o.fetch
  };
}
function configFromEnv(env = process.env) {
  const user = env.POSTA_USER;
  const pass = env.POSTA_PASS;
  const komitentId = Number(env.POSTA_KOMITENT_ID);
  const pogodbaId = Number(env.POSTA_POGODBA_ID);
  if (!user || !pass || !komitentId || !pogodbaId) return null;
  return createConfig({
    user,
    pass,
    komitentId,
    pogodbaId,
    podruznicaId: Number(env.POSTA_PODRUZNICA_ID) || 0,
    postaId: env.POSTA_POSTA_ID,
    env: (env.POSTA_ENV || "test") === "production" ? "production" : "test",
    apiUrl: env.POSTA_API_URL,
    codCode: env.POSTA_COD_CODE,
    codIban: env.POSTA_COD_IBAN,
    intlParcelType: Number(env.POSTA_INTL_PARCEL_TYPE) || void 0,
    labelFormat: env.POSTA_LABEL_FORMAT,
    a5MarginMm: env.POSTA_A5_MARGIN_MM == null || env.POSTA_A5_MARGIN_MM === "" ? void 0 : Number(env.POSTA_A5_MARGIN_MM),
    timeoutMs: Number(env.POSTA_TIMEOUT_MS) || void 0
  });
}

// src/errors.ts
var CODE_TEXT = {
  400: "BadRequest",
  401: "Unauthorized",
  403: "Forbidden",
  408: "TimeOut",
  412: "InvalidArguments",
  500: "InternalServerError",
  501: "NotImplemented",
  550: "ValidationError",
  560: "NoData",
  600: "TryAgain"
};
var PostaError = class extends Error {
  code;
  constructor(message, code) {
    super(message);
    this.name = "PostaError";
    this.code = code;
  }
};

// src/client.ts
import { gunzipSync } from "zlib";
function decodeBody(raw) {
  const text = raw.trim();
  if (text.startsWith("{") || text.startsWith("[")) return JSON.parse(text);
  let inner = text;
  if (inner.startsWith('"')) inner = JSON.parse(inner);
  const buf = Buffer.from(inner, "base64");
  const out = gunzipSync(buf.subarray(4));
  const utf16 = out.length > 1 && out[1] === 0;
  return JSON.parse((utf16 ? out.toString("utf16le") : out.toString("utf8")).replace(/^﻿/, ""));
}
var pick = (o, name) => o == null ? void 0 : o[name] ?? o[name.charAt(0).toLowerCase() + name.slice(1)];
async function call(cfg, route, body) {
  const doFetch = cfg.fetch ?? fetch;
  let res;
  try {
    res = await doFetch(cfg.baseUrl + route, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept-Encoding": "identity",
        Authorization: `Basic ${Buffer.from(`${cfg.user}:${cfg.pass}`).toString("base64")}`
      },
      body: JSON.stringify({ Authentication: cfg.auth, Route: null, ...body }),
      signal: AbortSignal.timeout(cfg.timeoutMs || 3e4)
    });
  } catch (err) {
    const cause = err?.cause;
    const why = [err?.message ?? String(err), cause?.code || cause?.message].filter(Boolean).join(": ");
    throw new PostaError(`Po\u0161ta ${route}: povezava ni uspela (${why})`);
  }
  const raw = await res.text();
  if (!res.ok && !raw) throw new PostaError(`Po\u0161ta ${route}: HTTP ${res.status}`, res.status);
  let json;
  try {
    json = decodeBody(raw);
  } catch {
    throw new PostaError(`Po\u0161ta ${route}: nerazumljiv odgovor (HTTP ${res.status}) ${raw.slice(0, 200)}`, res.status);
  }
  const code = Number(pick(json, "Code"));
  const value = pick(json, "Value");
  if (code !== 200) {
    const msg = typeof value === "string" && value ? value : CODE_TEXT[code] || "napaka";
    throw new PostaError(`Po\u0161ta ${route}: ${code} ${msg}`, code);
  }
  return value;
}
async function getGuid(cfg) {
  const v = await call(cfg, "eOddaja/R_GetGuid", { Data: "", DataType: 4 });
  if (!v) throw new PostaError("Po\u0161ta ni vrnila \u017Eetona (GUID).");
  return String(v);
}
async function postData(cfg, guid, records) {
  return call(cfg, "eOddaja/C_PostData", { Guid: guid, Data: JSON.stringify(records), DataType: 4 });
}
var PENDING_CODES = [0, 1, 2, 8];
async function getStatus(cfg, guid) {
  let v = await call(cfg, "eOddaja/R_GetStatus", { Guid: guid, DataType: 4 });
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
    }
  }
  const errors = pick(v, "Errors") ?? [];
  const parcels = pick(v, "ParcelsNumbers") ?? [];
  return {
    resultCode: Number(pick(v, "ResultCode")),
    processNumber: pick(v, "ProcessNumber"),
    errors: errors.map((e) => ({ row: pick(e, "RowNumber"), sl: pick(e, "Description"), en: pick(e, "DescriptionEN") })),
    parcels: parcels.map((p) => ({
      recordNumber: Number(pick(p, "RecordNumber")),
      parcelNumber: String(pick(p, "ParcelNumber") ?? ""),
      comment: pick(p, "Comment")
    }))
  };
}
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForStatus(cfg, guid, maxMs = 3e4, timing = {}) {
  const started = Date.now();
  let last = { resultCode: 0, errors: [], parcels: [] };
  await sleep(timing.firstMs ?? 3e3);
  while (Date.now() - started < maxMs) {
    try {
      last = await getStatus(cfg, guid);
      if (!PENDING_CODES.includes(last.resultCode)) return last;
    } catch (err) {
      if (!(err instanceof PostaError && err.code === 600)) throw err;
    }
    await sleep(timing.everyMs ?? 4e3);
  }
  return last;
}
async function getDocument(cfg, guid, data, opts = {}) {
  const v = await call(cfg, "eOddaja/R_GetDocument", {
    Guid: guid,
    Data: data,
    DataType: 4,
    PaperSize: opts.paperSize !== void 0 ? opts.paperSize : opts.a4 ? "A4" : null
  });
  const b64 = typeof v === "string" ? v : Array.isArray(v) ? Buffer.from(v).toString("base64") : "";
  if (!b64) throw new PostaError("Po\u0161ta ni vrnila dokumenta (prazen odgovor).", 560);
  const pdf = Buffer.from(b64, "base64");
  if (pdf.subarray(0, 4).toString() !== "%PDF") throw new PostaError("Po\u0161ta je vrnila dokument, ki ni PDF.");
  return pdf;
}
async function deleteParcel(cfg, guid, parcelNumber) {
  return call(cfg, "eOddaja/D_PostDeleteParcel", { Guid: guid, Data: parcelNumber, DataType: 4 });
}
async function getPopis(cfg, guid, date) {
  const day = date || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const tries = [
    { data: "", paperSize: "A4" },
    { data: day, paperSize: null },
    { data: day, paperSize: "A4" },
    { data: null, paperSize: null },
    { data: "", paperSize: null }
  ];
  const errors = [];
  for (const t of tries) {
    try {
      return await getDocument(cfg, guid, t.data, { paperSize: t.paperSize });
    } catch (err) {
      errors.push(`Data=${JSON.stringify(t.data)} PaperSize=${t.paperSize ?? "null"}: ${err.message}`);
    }
  }
  throw new PostaError(`Popisa ni bilo mogo\u010De dobiti. ${errors.join(" | ")}`);
}

// src/shipment.ts
var PARCEL_TYPES = {
  138: { label: "MojPaket Mini", maxGrams: 500 },
  133: { label: "MojPaket Midi", maxGrams: 31500 },
  135: { label: "MojPaket Maxi", maxGrams: 1e6 }
};
var DEFAULT_INTL_PARCEL_TYPE = 107;
var OPTIONAL_SERVICES = [
  { code: "D+1", sl: "Garancija dostave naslednji dan", en: "Guaranteed next-day delivery", types: [138, 133] },
  { code: "DOB", sl: "Dobavnica (vrne se potrjena)", en: "Delivery note (returned signed)", types: [133, 135] },
  { code: "DO10.URE", sl: "Dostava do 10. ure (samo za po\u0161te s seznama posta.si)", en: "Delivery by 10:00 (only post offices on the posta.si list)", types: [133] },
  { code: "PO16.URI", sl: "Dostava po 16. uri", en: "Delivery after 16:00", types: [133] },
  { code: "D.18-20.U", sl: "Dostava med 18. in 20. uro (Ljubljana)", en: "Delivery 18:00\u201320:00 (Ljubljana)", types: [133] },
  { code: "RMA", sl: "Ro\u010Dna manipulacija", en: "Manual handling", types: [133] },
  { code: "AR", sl: "Povratnica", en: "Advice of delivery", types: [133] }
];
var EXCLUSIVE_TIME = ["D+1", "DO10.URE", "PO16.URI", "D.18-20.U", "D+0"];
var COUNTRY_IDS = {
  SI: "705",
  AT: "040",
  BE: "056",
  BG: "100",
  CY: "196",
  CZ: "203",
  DK: "208",
  EE: "233",
  FI: "246",
  FR: "250",
  GR: "300",
  HR: "191",
  IE: "372",
  IT: "380",
  LT: "440",
  LU: "442",
  LV: "428",
  MT: "470",
  NL: "528",
  DE: "276",
  PL: "616",
  PT: "620",
  RO: "642",
  SE: "752",
  SK: "703",
  ES: "724",
  HU: "348"
};
var countryId = (alpha2) => COUNTRY_IDS[String(alpha2 || "SI").toUpperCase()] ?? null;
var SUPPORTED_COUNTRIES = Object.keys(COUNTRY_IDS);
function suggestParcelType(grams, country, intlType = DEFAULT_INTL_PARCEL_TYPE) {
  if (String(country || "SI").toUpperCase() !== "SI") return intlType || DEFAULT_INTL_PARCEL_TYPE;
  if (grams <= 500) return 138;
  if (grams <= 31500) return 133;
  return 135;
}
var money = (n) => Math.round(n * 100) / 100;
var MESSAGES = {
  weight: { sl: () => "Vpi\u0161ite maso paketa (v gramih).", en: () => "Enter the parcel weight (in grams)." },
  tooHeavy: {
    sl: (v) => `${v.label} sprejme najve\u010D ${Number(v.max).toLocaleString("sl-SI")} g.`,
    en: (v) => `${v.label} takes at most ${Number(v.max).toLocaleString("en-GB")} g.`
  },
  domesticOnly: {
    sl: () => "MojPaket je samo za Slovenijo \u2014 za tujino izberite mednarodni paket.",
    en: () => "MojPaket is for Slovenia only \u2014 choose the international parcel for abroad."
  },
  needMojPaket: { sl: () => "Za Slovenijo izberite MojPaket Mini, Midi ali Maxi.", en: () => "For Slovenia choose MojPaket Mini, Midi or Maxi." },
  country: { sl: (v) => `Dr\u017Eava ${v.country} ni v \u0161ifrantu.`, en: (v) => `Country ${v.country} is not in the code list.` },
  name: { sl: () => "Manjka ime naslovnika.", en: () => "The addressee name is missing." },
  street: { sl: () => "Manjka naslov naslovnika.", en: () => "The addressee street is missing." },
  postalCode: { sl: () => "Manjka po\u0161tna \u0161tevilka.", en: () => "The postal code is missing." },
  post: { sl: () => "Manjka naziv po\u0161te.", en: () => "The post office / town name is missing." },
  phone: {
    sl: () => "Manjka telefon naslovnika (Po\u0161ta ga potrebuje za obvestila in dostavo).",
    en: () => "The addressee phone is missing (Po\u0161ta needs it for notifications and delivery)."
  },
  postalCodeSi: { sl: () => "Slovenska po\u0161tna \u0161tevilka ima 4 \u0161tevke.", en: () => "A Slovenian postal code has 4 digits." },
  codDomestic: {
    sl: () => "Odkupnina je nastavljena samo za po\u0161iljke v Sloveniji.",
    en: () => "Cash on delivery is set up for parcels within Slovenia only."
  },
  codNegative: { sl: () => "Znesek odkupnine ne more biti negativen.", en: () => "The cash-on-delivery amount cannot be negative." },
  oneTime: { sl: () => "Izberite najve\u010D eno storitev za \u010Das dostave.", en: () => "Choose at most one delivery-time service." },
  serviceType: { sl: (v) => `Storitev ${v.code} ni na voljo za ${v.label}.`, en: (v) => `Service ${v.code} is not available for ${v.label}.` }
};
function validateShipment(s, locale = "sl") {
  const e = [];
  const say = (key, v = {}) => e.push(MESSAGES[key][locale === "en" ? "en" : "sl"](v));
  const country = String(s.addressee.country || "SI");
  const domestic = country.toUpperCase() === "SI";
  const type = PARCEL_TYPES[s.parcelType];
  if (!s.weightGrams || s.weightGrams <= 0) say("weight");
  if (type && s.weightGrams > type.maxGrams) say("tooHeavy", { label: type.label, max: type.maxGrams });
  if (!domestic && type) say("domesticOnly");
  if (domestic && !type) say("needMojPaket");
  if (!countryId(country)) say("country", { country });
  if (!s.addressee.name?.trim()) say("name");
  if (!s.addressee.street?.trim()) say("street");
  if (!s.addressee.postalCode?.trim()) say("postalCode");
  if (!s.addressee.post?.trim()) say("post");
  if (!s.addressee.phone?.trim()) say("phone");
  if (domestic && !/^\d{4}$/.test(String(s.addressee.postalCode ?? "").trim())) say("postalCodeSi");
  if (s.codAmount && !domestic) say("codDomestic");
  if (s.codAmount && s.codAmount < 0) say("codNegative");
  if (s.services.filter((c) => EXCLUSIVE_TIME.includes(c)).length > 1) say("oneTime");
  for (const c of s.services) {
    const def = OPTIONAL_SERVICES.find((x) => x.code === c);
    if (def && type && !def.types.includes(s.parcelType)) say("serviceType", { code: c, label: type.label });
  }
  return e;
}
function normalisePhone(raw, country) {
  let p = String(raw || "").replace(/[^\d+]/g, "");
  if (String(country || "SI").toUpperCase() === "SI") p = p.replace(/^(\+|00)386/, "0");
  return p;
}
function buildRecord(s, opts = {}) {
  const domestic = s.addressee.country.toUpperCase() === "SI";
  const services = s.services.map((code) => ({ code, amount: 0 }));
  const codCode = (opts.codCode || "ODKBN").toUpperCase();
  const cod = s.codAmount && s.codAmount > 0 ? money(s.codAmount) : 0;
  if (s.declaredValue && s.declaredValue > 0) services.push({ code: "V", amount: money(s.declaredValue) });
  if (cod) services.push({ code: codCode, amount: cod });
  return {
    recordNumber: opts.recordNumber ?? 1,
    parcelType: s.parcelType,
    parcels: [
      {
        additionalServices: services.length ? services : null,
        parcelNumber: "",
        weight: Math.round(s.weightGrams),
        volume: 0,
        cn23: null,
        international: domestic ? null : {
          nonDeliveryInstruction: 1,
          categoryType: 5,
          invoice: s.invoice || s.reference,
          importerPhone: s.addressee.phone || null,
          importerEmail: s.addressee.email || null
        }
      }
    ],
    commonServices: null,
    addressee: {
      addresseeName1: s.addressee.name.trim().slice(0, 60),
      addresseeName2: (s.addressee.name2 || "").trim().slice(0, 60),
      addresseeAddress: s.addressee.street.trim().slice(0, 60),
      addresseePostId: s.addressee.postalCode.trim(),
      addresseePost: s.addressee.post.trim(),
      addresseeCountryId: countryId(s.addressee.country),
      addresseePhone: normalisePhone(s.addressee.phone, s.addressee.country),
      addresseeEmail: s.addressee.email || ""
    },
    upn: cod && codCode === "ODKBN" ? {
      UPNtype: 99,
      UPNpurpose1: null,
      UPNpurpose2: null,
      UPNmodel: null,
      UPNreference: s.reference,
      UPNiban: opts.codIban || ""
    } : null,
    comment1: "",
    comment2: s.reference
  };
}
function trackingUrl(parcelNumber, _locale = "sl") {
  return `https://moja.posta.si/tracking?trackingNumber=${encodeURIComponent(parcelNumber)}`;
}

// src/email.ts
var TRACKING_EMAIL_LOCALES = ["sl", "en", "de", "hr", "sr", "mk"];
var TRACKING_EMAIL_TEXTS = {
  sl: {
    subject: "Naro\u010Dilo #{order} je odposlano \u2014 \u0161tevilka za sledenje",
    preheader: "\u0160tevilka za sledenje: {tracking}",
    badge: "Odposlano",
    heading: "Va\u0161 paket je na poti",
    hello: "Pozdravljeni,",
    intro: "Paket smo predali Po\u0161ti Slovenije. Pot po\u0161iljke lahko spremljate s spodnjo \u0161tevilko za sledenje.",
    orderLabel: "Naro\u010Dilo",
    trackingLabel: "\u0160tevilka za sledenje",
    carrierLabel: "Prevoznik",
    carrier: "Po\u0161ta Slovenije",
    button: "Sledi po\u0161iljki",
    plainLink: "Po\u0161iljko spremljate tukaj",
    cod: "Ob prevzemu poravnate {amount} (pla\u010Dilo po povzetju).",
    questions: "Vpra\u0161anja? Odgovorite na to sporo\u010Dilo ali pi\u0161ite na {email}."
  },
  en: {
    subject: "Order #{order} has shipped \u2014 tracking number",
    preheader: "Tracking number: {tracking}",
    badge: "Shipped",
    heading: "Your parcel is on its way",
    hello: "Hello,",
    intro: "We have handed your parcel to Po\u0161ta Slovenije. You can follow it with the tracking number below.",
    orderLabel: "Order",
    trackingLabel: "Tracking number",
    carrierLabel: "Carrier",
    carrier: "Po\u0161ta Slovenije",
    button: "Track parcel",
    plainLink: "Track your parcel here",
    cod: "Please pay {amount} on delivery (cash on delivery).",
    questions: "Questions? Reply to this email or write to {email}."
  },
  de: {
    subject: "Bestellung #{order} wurde versandt \u2014 Sendungsnummer",
    preheader: "Sendungsnummer: {tracking}",
    badge: "Versandt",
    heading: "Ihr Paket ist unterwegs",
    hello: "Guten Tag,",
    intro: "Wir haben Ihr Paket an Po\u0161ta Slovenije \xFCbergeben. Mit der Sendungsnummer unten k\xF6nnen Sie es verfolgen.",
    orderLabel: "Bestellung",
    trackingLabel: "Sendungsnummer",
    carrierLabel: "Versanddienst",
    carrier: "Po\u0161ta Slovenije",
    button: "Sendung verfolgen",
    plainLink: "Sendung hier verfolgen",
    cod: "Bei Zustellung zahlen Sie {amount} (Nachnahme).",
    questions: "Fragen? Antworten Sie auf diese E-Mail oder schreiben Sie an {email}."
  },
  hr: {
    subject: "Narud\u017Eba #{order} je poslana \u2014 broj za pra\u0107enje",
    preheader: "Broj za pra\u0107enje: {tracking}",
    badge: "Poslano",
    heading: "Va\u0161 paket je na putu",
    hello: "Po\u0161tovani,",
    intro: "Paket smo predali Po\u0161ti Slovenije. Po\u0161iljku mo\u017Eete pratiti pomo\u0107u broja za pra\u0107enje u nastavku.",
    orderLabel: "Narud\u017Eba",
    trackingLabel: "Broj za pra\u0107enje",
    carrierLabel: "Prijevoznik",
    carrier: "Po\u0161ta Slovenije",
    button: "Prati po\u0161iljku",
    plainLink: "Po\u0161iljku pratite ovdje",
    cod: "Pri preuzimanju pla\u0107ate {amount} (pla\u0107anje pouze\u0107em).",
    questions: "Pitanja? Odgovorite na ovu poruku ili pi\u0161ite na {email}."
  },
  sr: {
    subject: "Porud\u017Ebina #{order} je poslata \u2014 broj za pra\u0107enje",
    preheader: "Broj za pra\u0107enje: {tracking}",
    badge: "Poslato",
    heading: "Va\u0161 paket je na putu",
    hello: "Po\u0161tovani,",
    intro: "Paket smo predali Po\u0161ti Slovenije. Po\u0161iljku mo\u017Eete pratiti pomo\u0107u broja za pra\u0107enje u nastavku.",
    orderLabel: "Porud\u017Ebina",
    trackingLabel: "Broj za pra\u0107enje",
    carrierLabel: "Prevoznik",
    carrier: "Po\u0161ta Slovenije",
    button: "Prati po\u0161iljku",
    plainLink: "Po\u0161iljku pratite ovde",
    cod: "Prilikom preuzimanja pla\u0107ate {amount} (pla\u0107anje pouze\u0107em).",
    questions: "Pitanja? Odgovorite na ovu poruku ili pi\u0161ite na {email}."
  },
  mk: {
    subject: "\u041D\u0430\u0440\u0430\u0447\u043A\u0430\u0442\u0430 #{order} \u0435 \u0438\u0441\u043F\u0440\u0430\u0442\u0435\u043D\u0430 \u2014 \u0431\u0440\u043E\u0458 \u0437\u0430 \u0441\u043B\u0435\u0434\u0435\u045A\u0435",
    preheader: "\u0411\u0440\u043E\u0458 \u0437\u0430 \u0441\u043B\u0435\u0434\u0435\u045A\u0435: {tracking}",
    badge: "\u0418\u0441\u043F\u0440\u0430\u0442\u0435\u043D\u043E",
    heading: "\u0412\u0430\u0448\u0430\u0442\u0430 \u043F\u0440\u0430\u0442\u043A\u0430 \u0435 \u043D\u0430 \u043F\u0430\u0442",
    hello: "\u041F\u043E\u0447\u0438\u0442\u0443\u0432\u0430\u043D\u0438,",
    intro: "\u041F\u0430\u043A\u0435\u0442\u043E\u0442 \u0433\u043E \u043F\u0440\u0435\u0434\u0430\u0434\u043E\u0432\u043C\u0435 \u043D\u0430 Po\u0161ta Slovenije. \u041F\u0440\u0430\u0442\u043A\u0430\u0442\u0430 \u043C\u043E\u0436\u0435\u0442\u0435 \u0434\u0430 \u0458\u0430 \u0441\u043B\u0435\u0434\u0438\u0442\u0435 \u0441\u043E \u0431\u0440\u043E\u0458\u043E\u0442 \u0437\u0430 \u0441\u043B\u0435\u0434\u0435\u045A\u0435 \u043F\u043E\u0434\u043E\u043B\u0443.",
    orderLabel: "\u041D\u0430\u0440\u0430\u0447\u043A\u0430",
    trackingLabel: "\u0411\u0440\u043E\u0458 \u0437\u0430 \u0441\u043B\u0435\u0434\u0435\u045A\u0435",
    carrierLabel: "\u041F\u0440\u0435\u0432\u043E\u0437\u043D\u0438\u043A",
    carrier: "Po\u0161ta Slovenije",
    button: "\u0421\u043B\u0435\u0434\u0438 \u043F\u0440\u0430\u0442\u043A\u0430",
    plainLink: "\u0421\u043B\u0435\u0434\u0435\u0442\u0435 \u0458\u0430 \u043F\u0440\u0430\u0442\u043A\u0430\u0442\u0430 \u043E\u0432\u0434\u0435",
    cod: "\u041F\u0440\u0438 \u043F\u0440\u0435\u0437\u0435\u043C\u0430\u045A\u0435 \u043F\u043B\u0430\u045C\u0430\u0442\u0435 {amount} (\u043F\u043B\u0430\u045C\u0430\u045A\u0435 \u043F\u0440\u0438 \u0434\u043E\u0441\u0442\u0430\u0432\u0430).",
    questions: "\u041F\u0440\u0430\u0448\u0430\u045A\u0430? \u041E\u0434\u0433\u043E\u0432\u043E\u0440\u0435\u0442\u0435 \u043D\u0430 \u043E\u0432\u0430\u0430 \u043F\u043E\u0440\u0430\u043A\u0430 \u0438\u043B\u0438 \u043F\u0438\u0448\u0435\u0442\u0435 \u043D\u0430 {email}."
  }
};
var esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
var safeUrl = (v) => v && /^(https?:\/\/|mailto:)/i.test(v.trim()) ? v.trim() : "";
var css = (v, fallback) => v && !/[;{}<>"]/.test(v) ? v : fallback;
var INTL = { sl: "sl-SI", en: "en-GB", de: "de-DE", hr: "hr-HR", sr: "sr-Latn-RS", mk: "mk-MK" };
function trackingEmailLocale(locale, texts, fallback = "en") {
  const want = String(locale || "sl").toLowerCase();
  const short = want.split(/[-_]/)[0];
  const known = (l) => l in TRACKING_EMAIL_TEXTS || (texts ? l in texts : false);
  return known(want) ? want : known(short) ? short : fallback;
}
function buildTrackingEmail(input) {
  const number = String(input.trackingNumber || "").trim();
  if (!number) throw new Error("buildTrackingEmail: trackingNumber is required.");
  const brand = input.brand;
  if (!brand?.name) throw new Error("buildTrackingEmail: brand.name is required.");
  const fallback = input.fallbackLocale ?? "en";
  const locale = trackingEmailLocale(input.locale, input.texts, fallback);
  const base = TRACKING_EMAIL_TEXTS[locale] ?? TRACKING_EMAIL_TEXTS[fallback];
  const t = { ...base, ...input.texts?.[locale] ?? {} };
  const link = safeUrl(input.trackingUrl) || `https://moja.posta.si/tracking?trackingNumber=${encodeURIComponent(number)}`;
  const cod = Number(input.codAmount) > 0 ? Number(input.codAmount) : 0;
  const amount = cod ? new Intl.NumberFormat(INTL[locale] ?? INTL[fallback], { style: "currency", currency: input.currency || "EUR" }).format(cod) : "";
  const order = input.orderNumber == null || input.orderNumber === "" ? "" : String(input.orderNumber);
  const vars = { order, tracking: number, amount, email: brand.supportEmail ?? "", brand: brand.name };
  const fill = (s) => s.replace(/\{(\w+)\}/g, (m, k) => k in vars ? vars[k] : m).replace(/\s*#(?=\s)/g, order ? "$&" : "").replace(/\s{2,}/g, " ").trim();
  const c = brand.colors ?? {};
  const primary = css(c.primary, "#111827");
  const onPrimary = css(c.onPrimary, "#ffffff");
  const text = css(c.text, "#1f2937");
  const muted = css(c.muted, "#6b7280");
  const bg = css(c.background, "#f3f4f6");
  const card = css(c.card, "#ffffff");
  const border = css(c.border, "#e5e7eb");
  const header = css(c.header, card);
  const onHeader = css(c.onHeader, text);
  const font = css(brand.fontFamily, "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif").replace(/"/g, "'");
  const radius = Number.isFinite(Number(brand.radius)) && brand.radius != null ? Math.max(0, Number(brand.radius)) : 8;
  const logo = safeUrl(brand.logoUrl);
  const site = safeUrl(brand.url);
  const logoWidth = Math.min(480, Math.max(40, Number(brand.logoWidth) || 160));
  const footerLines = (Array.isArray(brand.footer) ? brand.footer : brand.footer ? String(brand.footer).split("\n") : []).filter(Boolean);
  const subject = fill(t.subject);
  const notes = [cod ? fill(t.cod) : "", brand.supportEmail ? fill(t.questions) : ""].filter(Boolean);
  const rows = [
    ...order ? [[t.orderLabel, `#${order}`, false]] : [],
    [t.trackingLabel, number, true],
    [t.carrierLabel, t.carrier, false]
  ];
  const brandMark = logo ? `<img src="${esc(logo)}" width="${logoWidth}" alt="${esc(brand.name)}" style="display:block;border:0;outline:none;max-width:100%;height:auto;margin:0 auto">` : `<span style="font-size:20px;font-weight:700;color:${onHeader}">${esc(brand.name)}</span>`;
  const html = `<!doctype html>
<html lang="${esc(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${bg};font-family:${font};color:${text};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(fill(t.preheader))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${card};border:1px solid ${border};border-radius:${radius}px;overflow:hidden">
<tr><td align="center" style="padding:24px 28px;background:${header};border-bottom:1px solid ${border}">${site ? `<a href="${esc(site)}" style="text-decoration:none">${brandMark}</a>` : brandMark}</td></tr>
<tr><td style="padding:28px 28px 8px;font-family:${font}">
<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${primary};color:${onPrimary};font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase">${esc(t.badge)}</span>
<h1 style="margin:16px 0 12px;font-size:24px;line-height:1.25;color:${text}">${esc(fill(t.heading))}</h1>
<p style="margin:0 0 8px;font-size:15px;line-height:1.6">${esc(fill(t.hello))}</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.6">${esc(fill(t.intro))}</p>
</td></tr>
<tr><td style="padding:0 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${border};border-radius:${Math.min(radius, 8)}px">
${rows.map(
    ([label, value, strong], i) => `<tr><td style="padding:12px 16px;font-size:13px;color:${muted};font-family:${font}${i ? `;border-top:1px solid ${border}` : ""}">${esc(label)}</td><td align="right" style="padding:12px 16px;font-family:${font};font-size:${strong ? 17 : 15}px;font-weight:${strong ? 700 : 600};color:${strong ? primary : text}${i ? `;border-top:1px solid ${border}` : ""}">${esc(value)}</td></tr>`
  ).join("\n")}
</table>
</td></tr>
<tr><td align="center" style="padding:24px 28px 8px">
<a href="${esc(link)}" style="display:inline-block;padding:14px 28px;border-radius:${radius}px;background:${primary};color:${onPrimary};font-family:${font};font-size:16px;font-weight:700;text-decoration:none">${esc(t.button)}</a>
</td></tr>
<tr><td style="padding:12px 28px 28px;font-family:${font}">
${notes.map((n) => `<p style="margin:8px 0 0;font-size:14px;line-height:1.6;color:${text}">${esc(n)}</p>`).join("\n")}
</td></tr>
<tr><td align="center" style="padding:18px 28px;border-top:1px solid ${border};font-family:${font};font-size:12px;line-height:1.6;color:${muted}">
${site ? `<a href="${esc(site)}" style="color:${muted};text-decoration:underline">${esc(brand.name)}</a>` : esc(brand.name)}${footerLines.map((l) => `<br>${esc(l)}`).join("")}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const plain = [
    fill(t.hello),
    "",
    fill(t.intro),
    "",
    ...order ? [`${t.orderLabel}: #${order}`] : [],
    `${t.trackingLabel}: ${number}`,
    `${t.plainLink}: ${link}`,
    ...notes.length ? ["", ...notes] : [],
    "",
    brand.name,
    ...footerLines
  ].join("\n");
  return { subject, html, text: plain, locale };
}

// src/labels.ts
import { PDFDocument } from "pdf-lib";
var LABEL_FORMATS = ["a5", "a6", "a4"];
var labelFormat = (v, fallback = "a5") => v === "a6" || v === "a4" || v === "a5" ? v : fallback;
var A5 = [419.53, 595.28];
async function toA5(pdf, marginMm = 3) {
  const src = await PDFDocument.load(pdf);
  const out = await PDFDocument.create();
  const pages = await Promise.all(
    src.getPages().map((p) => {
      const { width, height } = p.getSize();
      const a4 = Math.min(width, height) > 560 && Math.max(width, height) > 800;
      return a4 ? out.embedPage(p, { left: 0, bottom: height / 2, right: width / 2, top: height }) : out.embedPage(p);
    })
  );
  const m = Math.max(0, Number(marginMm) || 0) * 72 / 25.4;
  for (const ep of pages) {
    const page = out.addPage(A5);
    const s = Math.min((A5[0] - 2 * m) / ep.width, (A5[1] - 2 * m) / ep.height);
    const w = ep.width * s;
    const h = ep.height * s;
    page.drawPage(ep, { x: (A5[0] - w) / 2, y: (A5[1] - h) / 2, width: w, height: h });
  }
  return Buffer.from(await out.save());
}
async function labelPdf(cfg, guid, numbers, format) {
  const f = labelFormat(format, cfg.labelFormat || "a5");
  const data = numbers.join(";");
  if (f === "a4") return getDocument(cfg, guid, data, { paperSize: "A4" });
  if (f === "a6") return getDocument(cfg, guid, data, { paperSize: null });
  return toA5(await getDocument(cfg, guid, data, { paperSize: null }), cfg.a5MarginMm ?? 3);
}

// src/workflow.ts
var PostaValidationError = class extends PostaError {
  problems;
  constructor(problems) {
    super(problems.join(" "));
    this.name = "PostaValidationError";
    this.problems = problems;
  }
};
function statusError(st, locale = "sl") {
  const en = locale === "en";
  const lines = st.errors.map((e) => en ? e.en || e.sl : e.sl || e.en).filter(Boolean);
  const lead = st.resultCode === 7 ? en ? "Errors in the customs data (CN23). " : "Napake v carinskih podatkih (CN23). " : st.resultCode === 5 ? en ? "Po\u0161ta refused the data. " : "Po\u0161ta je zavrnila podatke. " : "";
  return lead + (lines.join(" \xB7 ") || (en ? `Processing status ${st.resultCode}.` : `Status obdelave ${st.resultCode}.`));
}
function interpretStatus(guid, st, locale = "sl") {
  const base = { guid, status: st, processNumber: st.processNumber };
  if (st.resultCode === 3 && st.parcels[0]?.parcelNumber) {
    const parcels = st.parcels.filter((p) => p.parcelNumber).map((p) => ({ recordNumber: p.recordNumber, trackingNumber: p.parcelNumber, trackingUrl: trackingUrl(p.parcelNumber) }));
    return { ...base, state: "ok", parcels, trackingNumber: parcels[0].trackingNumber, trackingUrl: parcels[0].trackingUrl };
  }
  if (PENDING_CODES.includes(st.resultCode)) return { ...base, state: "processing", parcels: [] };
  return { ...base, state: "error", parcels: [], error: statusError(st, locale) };
}
async function createShipment(cfg, input, opts = {}) {
  const inputs = Array.isArray(input) ? input : [input];
  if (!inputs.length) throw new PostaValidationError(["No shipments given."]);
  if (!opts.skipValidation) {
    const problems = inputs.flatMap(
      (s, i) => validateShipment(s, opts.locale).map((p) => inputs.length > 1 ? `#${i + 1}: ${p}` : p)
    );
    if (problems.length) throw new PostaValidationError(problems);
  }
  const guid = await getGuid(cfg);
  await postData(
    cfg,
    guid,
    inputs.map((s, i) => buildRecord(s, { codCode: cfg.codCode, codIban: cfg.codIban, recordNumber: i + 1 }))
  );
  await opts.onSubmitted?.(guid);
  const st = await waitForStatus(cfg, guid, opts.waitMs ?? 25e3);
  return interpretStatus(guid, st, opts.locale);
}
async function refreshShipment(cfg, guid, opts = {}) {
  return interpretStatus(guid, await waitForStatus(cfg, guid, opts.waitMs ?? 1e4), opts.locale);
}
async function cancelShipment(cfg, guid, trackingNumber) {
  await deleteParcel(cfg, guid, trackingNumber);
}

export {
  TEST_API_URL,
  PRODUCTION_API_URL,
  createConfig,
  configFromEnv,
  CODE_TEXT,
  PostaError,
  decodeBody,
  pick,
  call,
  getGuid,
  postData,
  PENDING_CODES,
  getStatus,
  waitForStatus,
  getDocument,
  deleteParcel,
  getPopis,
  PARCEL_TYPES,
  DEFAULT_INTL_PARCEL_TYPE,
  OPTIONAL_SERVICES,
  EXCLUSIVE_TIME,
  countryId,
  SUPPORTED_COUNTRIES,
  suggestParcelType,
  validateShipment,
  normalisePhone,
  buildRecord,
  trackingUrl,
  TRACKING_EMAIL_LOCALES,
  TRACKING_EMAIL_TEXTS,
  trackingEmailLocale,
  buildTrackingEmail,
  LABEL_FORMATS,
  labelFormat,
  toA5,
  labelPdf,
  PostaValidationError,
  statusError,
  interpretStatus,
  createShipment,
  refreshShipment,
  cancelShipment
};
