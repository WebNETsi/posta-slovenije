/**
 * Label PDFs in the formats a packing table uses.
 *
 *   a5  one label per A5 page (half of A4, common sticker sheets) — default
 *   a6  Pošta's own size (292 × 413 pt)
 *   a4  four A6 labels on an A4 sheet (Pošta's PaperSize "A4")
 *
 * The REST service has no A5 (Pošta, 2026-11-10): A5 is the A6 label laid onto
 * an A5 page here, scaled proportionally (never stretched) with a small margin —
 * which Pošta confirmed is fine as long as the barcodes stay sharp. The page stays
 * vector, so they do. (Pošta also offers ZPL 100 × 150 mm for thermal printers;
 * not implemented.)
 */
type LabelFormat = 'a5' | 'a6' | 'a4';
declare const LABEL_FORMATS: LabelFormat[];
/** `v` if it is a known format, else `fallback`. */
declare const labelFormat: (v: unknown, fallback?: LabelFormat) => LabelFormat;
/** Lay every page of `pdf` onto its own A5 page, scaled to fit inside `marginMm`. */
declare function toA5(pdf: Buffer | Uint8Array, marginMm?: number): Promise<Buffer>;
/** Labels for one or more parcel numbers of the same submission (guid). `format` defaults to `cfg.labelFormat`. */
declare function labelPdf(cfg: PostaConfig, guid: string, numbers: string[], format?: LabelFormat): Promise<Buffer>;

declare const TEST_API_URL = "https://tstePortal.posta.si/Services/eSpremnica.Provider/WebApi/api/";
declare const PRODUCTION_API_URL = "https://ePortal.posta.si/Services/eSpremnica.Provider/WebApi/api/";
/**
 * Everything the client needs. Build it with `createConfig()` (explicit values)
 * or `configFromEnv()` (POSTA_* variables); the functions never read
 * `process.env` themselves.
 */
type PostaConfig = {
    baseUrl: string;
    user: string;
    pass: string;
    auth: {
        KomitentId: number;
        PogodbaId: number;
        PodruznicaId: number;
        PostaId: string;
    };
    /** true = Pošta's test server (tstePortal). */
    test: boolean;
    /** Service code for cash on delivery: ODKBN (paid to `codIban`, no UPN form) or ODK. */
    codCode: string;
    /** The sender's IBAN that ODKBN is paid out to. */
    codIban: string;
    /** Parcel type id for parcels abroad (not part of the MojPaket contract list — confirm with Pošta). */
    intlParcelType: number;
    /** Default label format. */
    labelFormat: LabelFormat;
    /** Margin around the label on an A5 page, in mm. */
    a5MarginMm: number;
    /** Timeout of a single HTTP call, in ms. */
    timeoutMs: number;
    /** Replace the global fetch (tests, proxies). */
    fetch?: typeof fetch;
};
type PostaOptions = {
    user: string;
    pass: string;
    komitentId: number;
    pogodbaId: number;
    podruznicaId?: number;
    /** PostaId in the Authentication block. Default '7773' — use the value from Pošta's instructions for your contract. */
    postaId?: string;
    /** 'test' (default) or 'production'. */
    env?: 'test' | 'production';
    /** Override the service URL (otherwise chosen by `env`). */
    apiUrl?: string;
    codCode?: string;
    codIban?: string;
    intlParcelType?: number;
    labelFormat?: LabelFormat;
    a5MarginMm?: number;
    timeoutMs?: number;
    fetch?: typeof fetch;
};
declare function createConfig(o: PostaOptions): PostaConfig;
type Env = Record<string, string | undefined>;
/**
 * Config from POSTA_* environment variables (see .env.example). Returns null
 * when the four required ones (POSTA_USER, POSTA_PASS, POSTA_KOMITENT_ID,
 * POSTA_POGODBA_ID) are not all set, so callers can show "not configured".
 */
declare function configFromEnv(env?: Env): PostaConfig | null;

/** Response codes of ProviderResponse.Code. */
declare const CODE_TEXT: Record<number, string>;
/** Anything Pošta's service (or the connection to it) answered that is not a success. `code` is ProviderResponse.Code or the HTTP status. */
declare class PostaError extends Error {
    code?: number;
    constructor(message: string, code?: number);
}

/**
 * Pošta Slovenije eSpremnica.Provider WebApi (REST), "Navodila za uporabo
 * spletnega servisa REST" v1.4 (2024).
 *
 * One shipment = R_GetGuid → C_PostData → R_GetStatus (poll until processed;
 * that hands back the sprejemna / tracking number) → R_GetDocument (the A6
 * paketna spremnica as a base64 PDF). D_PostDeleteParcel storno-s a parcel.
 * R_GetDocument with a date ("2026-11-10") returns the "popis oddanih pošiljk"
 * for that day.
 *
 * The same Basic-auth pair works on test and production; the komitent/pogodba
 * ids differ — production ones are issued after Pošta approves the test
 * submissions.
 */
/**
 * The service answers either plain JSON (with `Accept-Encoding: identity`) or
 * base64( 4-byte length + gzip( UTF-16LE JSON ) ) — the C# sample decodes with
 * Encoding.Unicode. Both are handled, and UTF-8 too in case that changes.
 */
declare function decodeBody(raw: string): any;
/** Field names come back PascalCase in the docs, camelCase in some samples. */
declare const pick: (o: any, name: string) => any;
/** One raw call to the service. Returns ProviderResponse.Value, throws PostaError on anything but Code 200. */
declare function call(cfg: PostaConfig, route: string, body: Record<string, unknown>): Promise<any>;
/** A fresh submission token. Every submission (C_PostData) needs its own. */
declare function getGuid(cfg: PostaConfig): Promise<string>;
/** Data is the eOddajaData list serialised as a JSON string (DataType 4), as in Pošta's own example. */
declare function postData(cfg: PostaConfig, guid: string, records: unknown[]): Promise<any>;
type ProcessStatus = {
    /** 0 InTransmission, 1 Transmited, 2 InProgress, 3 OK, 4 errors, 5 invalid input, 6 no data, 7 CN23 errors. */
    resultCode: number;
    /** Number of the popis oddanih pošiljk. */
    processNumber?: number;
    errors: {
        row?: number;
        sl?: string;
        en?: string;
    }[];
    parcels: {
        recordNumber: number;
        parcelNumber: string;
        comment?: string;
    }[];
};
/** Result codes that mean "Pošta has not finished processing yet". */
declare const PENDING_CODES: number[];
declare function getStatus(cfg: PostaConfig, guid: string): Promise<ProcessStatus>;
/** Poll R_GetStatus (first after ~3 s, as the docs ask) until the data is processed or `maxMs` passes. */
declare function waitForStatus(cfg: PostaConfig, guid: string, maxMs?: number, timing?: {
    firstMs?: number;
    everyMs?: number;
}): Promise<ProcessStatus>;
/**
 * A PDF from R_GetDocument: one or more parcel numbers joined by ";" (labels),
 * "" (the popis for the guid) or "YYYY-MM-DD" (the day's popis). `a4` puts up
 * to four A6 labels on one A4 sheet.
 */
declare function getDocument(cfg: PostaConfig, guid: string, data: string, opts?: {
    a4?: boolean;
    paperSize?: string | null;
}): Promise<Buffer>;
/** Storno of a parcel's e-data (D_PostDeleteParcel). Allowed only after it was submitted successfully. */
declare function deleteParcel(cfg: PostaConfig, guid: string, parcelNumber: string): Promise<any>;
/**
 * Popis oddanih pošiljk. Pošta ties the popis to a submission: pass the GUID of
 * one of that day's submissions (a fresh GUID answers 560 NoData); with a date
 * the popis lists the whole day.
 *
 * The REST guide shows Data "" (whole submission) or a date; the test server
 * answered Data "" with 412 InvalidArguments (2026-11-10), so the documented
 * variants are tried in turn and the first PDF wins.
 */
declare function getPopis(cfg: PostaConfig, guid: string, date?: string): Promise<Buffer>;

/**
 * What a shipment looks like to Pošta (eOddajaData, "Navodila za pripravo
 * podatkovne strukture JSON", 12/2025) and the choices an admin form offers.
 *
 * Parcel types and services follow "Seznam pošiljk in storitev MINI-MIDI-MAXI"
 * from a MojPaket contract. International parcels are not on that list: the
 * type id comes from `config.intlParcelType` (default 107 Paket – mednarodni)
 * — confirm it with Pošta before the first parcel abroad.
 */
declare const PARCEL_TYPES: {
    readonly 138: {
        readonly label: "MojPaket Mini";
        readonly maxGrams: 500;
    };
    readonly 133: {
        readonly label: "MojPaket Midi";
        readonly maxGrams: 31500;
    };
    readonly 135: {
        readonly label: "MojPaket Maxi";
        readonly maxGrams: 1000000;
    };
};
declare const DEFAULT_INTL_PARCEL_TYPE = 107;
type ServiceDef = {
    code: string;
    sl: string;
    en: string;
    types: number[];
};
/** Services a form can offer, with the parcel types they are allowed on. COD and value are handled apart. */
declare const OPTIONAL_SERVICES: ServiceDef[];
/** Delivery-time services exclude each other (table 5, *). */
declare const EXCLUSIVE_TIME: string[];
declare const countryId: (alpha2?: string | null) => string;
/** Countries (ISO alpha-2) the builder knows Pošta's id for. */
declare const SUPPORTED_COUNTRIES: string[];
/** Smallest MojPaket that takes the weight; `intlType` for anything outside Slovenia. */
declare function suggestParcelType(grams: number, country?: string | null, intlType?: number): number;
type Addressee = {
    name: string;
    /** Second name line — usually the company. */
    name2?: string;
    street: string;
    postalCode: string;
    /** Name of the post office / town. */
    post: string;
    /** ISO 3166 alpha-2. */
    country: string;
    phone: string;
    email?: string;
};
type ShipmentInput = {
    parcelType: number;
    weightGrams: number;
    /** Cash on delivery — sent as ODKBN (paid to the IBAN without a UPN) unless `codCode` says ODK. */
    codAmount?: number | null;
    /** Označena vrednost (V). */
    declaredValue?: number | null;
    services: string[];
    addressee: Addressee;
    /** Shown on Pošta tracking (comment2) — the order number. */
    reference: string;
    /** International (non-SI) data. */
    invoice?: string;
};
type MessageLocale = 'sl' | 'en';
/** Problems that Pošta would reject anyway — checked before calling it, in plain Slovenian (or English). */
declare function validateShipment(s: ShipmentInput, locale?: MessageLocale): string[];
/** Phone as Pošta's samples write it: digits, a leading + kept for numbers abroad, 386 → 0 at home. */
declare function normalisePhone(raw: string, country: string): string;
type RecordOptions = Partial<Pick<PostaConfig, 'codCode' | 'codIban'>> & {
    /** Position of the record within a submission (1-based). */
    recordNumber?: number;
};
/**
 * One eOddajaData record for a single parcel. Pass the config (or just
 * `{ codCode, codIban }`) so cash on delivery knows where to be paid out.
 */
declare function buildRecord(s: ShipmentInput, opts?: RecordOptions): Record<string, any>;
/**
 * Public tracking link, in the form Pošta confirmed (2026-11-11): the customer
 * sees the status without a security code. Only the number changes.
 */
declare function trackingUrl(parcelNumber: string, _locale?: string): string;

/**
 * "Your parcel is on its way" — the tracking e-mail, framework-free.
 *
 * `buildTrackingEmail()` returns subject + HTML + plain text. The look comes
 * from an `EmailBrand` (logo, colours, font, footer); the words come from
 * built-in texts in six languages, each of which can be overridden.
 * Send the result with whatever mailer the project uses.
 */
type EmailBrand = {
    /** Shop name — shown when there is no logo, in the footer and as the logo's alt text. */
    name: string;
    /** Absolute URL of the logo (PNG/JPG; many mail clients do not show SVG). */
    logoUrl?: string;
    /** Logo width in px. Default 160. */
    logoWidth?: number;
    /** Shop address the logo and the footer name link to. */
    url?: string;
    /** Shown in "Questions? …". Without it that line is left out. */
    supportEmail?: string;
    colors?: {
        /** Button, badge and tracking-number accent. Default #111827. */
        primary?: string;
        /** Text on the button and badge. Default #ffffff. */
        onPrimary?: string;
        /** Body text. Default #1f2937. */
        text?: string;
        /** Labels and the footer. Default #6b7280. */
        muted?: string;
        /** Page background. Default #f3f4f6. */
        background?: string;
        /** The card. Default #ffffff. */
        card?: string;
        /** Lines. Default #e5e7eb. */
        border?: string;
        /** Background of the header strip that holds the logo. Default: same as the card. */
        header?: string;
        /** Colour of the shop name in the header when there is no logo. Default: same as text. */
        onHeader?: string;
    };
    /** CSS font stack. Default: system sans-serif. */
    fontFamily?: string;
    /** Corner radius of the card and button in px. Default 8. */
    radius?: number;
    /** Extra footer lines (company name, address, …). Plain text; one entry per line. */
    footer?: string | string[];
};
declare const TRACKING_EMAIL_LOCALES: readonly ["sl", "en", "de", "hr", "sr", "mk"];
type TrackingEmailLocale = (typeof TRACKING_EMAIL_LOCALES)[number];
/**
 * Every piece of text in the e-mail. Placeholders: {order} order number,
 * {tracking} tracking number, {amount} cash-on-delivery amount, {email} support
 * address, {brand} shop name.
 */
type TrackingEmailTexts = {
    subject: string;
    /** Inbox preview line. */
    preheader: string;
    badge: string;
    heading: string;
    hello: string;
    intro: string;
    orderLabel: string;
    trackingLabel: string;
    carrierLabel: string;
    carrier: string;
    button: string;
    /** Lead-in for the link in the plain-text version. */
    plainLink: string;
    /** Shown only when there is a cash-on-delivery amount. */
    cod: string;
    /** Shown only when the brand has a supportEmail. */
    questions: string;
};
declare const TRACKING_EMAIL_TEXTS: Record<TrackingEmailLocale, TrackingEmailTexts>;
/** Per-language overrides: `{ sl: { heading: '…' }, de: { … } }`. A new language key needs every text. */
type TrackingEmailTextOverrides = {
    [locale: string]: Partial<TrackingEmailTexts>;
};
type TrackingEmailInput = {
    brand: EmailBrand;
    trackingNumber: string;
    /** Default: the public Pošta tracking link for the number. */
    trackingUrl?: string;
    /** Shown as "Order #…". Left out when not given. */
    orderNumber?: string | number;
    /** Language code; anything unknown falls back to `fallbackLocale`. Default 'sl'. */
    locale?: string;
    /** Default 'en'. */
    fallbackLocale?: TrackingEmailLocale;
    /** Cash on delivery the customer still has to pay; adds one line. */
    codAmount?: number;
    /** Default 'EUR'. */
    currency?: string;
    texts?: TrackingEmailTextOverrides;
};
type TrackingEmail = {
    subject: string;
    html: string;
    text: string;
    locale: string;
};
/** Which built-in (or overridden) language a locale string resolves to. */
declare function trackingEmailLocale(locale: string | undefined, texts?: TrackingEmailTextOverrides, fallback?: TrackingEmailLocale): string;
declare function buildTrackingEmail(input: TrackingEmailInput): TrackingEmail;

type ShipmentParcel = {
    recordNumber: number;
    trackingNumber: string;
    trackingUrl: string;
};
type ShipmentResult = {
    /** Submission token — keep it: labels, storno and the popis all need it. */
    guid: string;
    /**
     * ok          processed, `parcels` hold the tracking numbers
     * processing  Pošta has not finished yet — call `refreshShipment(cfg, guid)` later
     * error       Pošta refused the data, see `error`
     */
    state: 'ok' | 'processing' | 'error';
    parcels: ShipmentParcel[];
    /** First parcel's number — the one you want for a single-parcel shipment. */
    trackingNumber?: string;
    trackingUrl?: string;
    /** Number of the popis oddanih pošiljk. */
    processNumber?: number;
    error?: string;
    status: ProcessStatus;
};
declare class PostaValidationError extends PostaError {
    problems: string[];
    constructor(problems: string[]);
}
/** Human-readable reason for a ProcessStatus that is neither OK nor pending. */
declare function statusError(st: ProcessStatus, locale?: MessageLocale): string;
/** Turn a ProcessStatus into a ShipmentResult. */
declare function interpretStatus(guid: string, st: ProcessStatus, locale?: MessageLocale): ShipmentResult;
type CreateOptions = {
    /** How long to wait for Pošta to process the data before returning `processing`. Default 25 s. */
    waitMs?: number;
    /** Skip the local checks (Pošta still validates). */
    skipValidation?: boolean;
    locale?: MessageLocale;
    /** Called right after C_PostData succeeded, before polling — the moment to persist the guid. */
    onSubmitted?: (guid: string) => void | Promise<void>;
};
/**
 * The whole flow in one call: validate → R_GetGuid → C_PostData → poll R_GetStatus.
 *
 * Pass one shipment, or several to send them in ONE submission (that is how a
 * VEČ KOS series is made: 2+ Midi/Maxi parcels with an identical addressee).
 * Throws PostaValidationError for local problems and PostaError when the
 * service cannot be reached or refuses the call; a refusal of the *data* comes
 * back as `state: 'error'`.
 */
declare function createShipment(cfg: PostaConfig, input: ShipmentInput | ShipmentInput[], opts?: CreateOptions): Promise<ShipmentResult>;
/** Ask again about a submission that was still `processing`. */
declare function refreshShipment(cfg: PostaConfig, guid: string, opts?: {
    waitMs?: number;
    locale?: MessageLocale;
}): Promise<ShipmentResult>;
/** Storno of one parcel. After it the label is void; create a new shipment if needed. */
declare function cancelShipment(cfg: PostaConfig, guid: string, trackingNumber: string): Promise<void>;

export { type Addressee, CODE_TEXT, type CreateOptions, DEFAULT_INTL_PARCEL_TYPE, EXCLUSIVE_TIME, type EmailBrand, LABEL_FORMATS, type LabelFormat, type MessageLocale, OPTIONAL_SERVICES, PARCEL_TYPES, PENDING_CODES, PRODUCTION_API_URL, type PostaConfig, PostaError, type PostaOptions, PostaValidationError, type ProcessStatus, type RecordOptions, SUPPORTED_COUNTRIES, type ServiceDef, type ShipmentInput, type ShipmentParcel, type ShipmentResult, TEST_API_URL, TRACKING_EMAIL_LOCALES, TRACKING_EMAIL_TEXTS, type TrackingEmail, type TrackingEmailInput, type TrackingEmailLocale, type TrackingEmailTextOverrides, type TrackingEmailTexts, buildRecord, buildTrackingEmail, call, cancelShipment, configFromEnv, countryId, createConfig, createShipment, decodeBody, deleteParcel, getDocument, getGuid, getPopis, getStatus, interpretStatus, labelFormat, labelPdf, normalisePhone, pick, postData, refreshShipment, statusError, suggestParcelType, toA5, trackingEmailLocale, trackingUrl, validateShipment, waitForStatus };
