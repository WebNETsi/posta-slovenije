export { createConfig, configFromEnv, TEST_API_URL, PRODUCTION_API_URL, type PostaConfig, type PostaOptions } from './config'
export { PostaError, CODE_TEXT } from './errors'
export {
  call,
  decodeBody,
  deleteParcel,
  getDocument,
  getGuid,
  getPopis,
  getStatus,
  PENDING_CODES,
  pick,
  postData,
  waitForStatus,
  type ProcessStatus,
} from './client'
export {
  buildRecord,
  countryId,
  DEFAULT_INTL_PARCEL_TYPE,
  EXCLUSIVE_TIME,
  normalisePhone,
  OPTIONAL_SERVICES,
  PARCEL_TYPES,
  suggestParcelType,
  SUPPORTED_COUNTRIES,
  trackingUrl,
  validateShipment,
  type Addressee,
  type MessageLocale,
  type RecordOptions,
  type ServiceDef,
  type ShipmentInput,
} from './shipment'
export {
  buildTrackingEmail,
  TRACKING_EMAIL_LOCALES,
  TRACKING_EMAIL_TEXTS,
  trackingEmailLocale,
  type EmailBrand,
  type TrackingEmail,
  type TrackingEmailInput,
  type TrackingEmailLocale,
  type TrackingEmailTextOverrides,
  type TrackingEmailTexts,
} from './email'
export { LABEL_FORMATS, labelFormat, labelPdf, toA5, type LabelFormat } from './labels'
export {
  cancelShipment,
  createShipment,
  interpretStatus,
  PostaValidationError,
  refreshShipment,
  statusError,
  type CreateOptions,
  type ShipmentParcel,
  type ShipmentResult,
} from './workflow'
