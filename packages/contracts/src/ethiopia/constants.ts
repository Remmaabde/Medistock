export const SUPPORTED_LOCALES = ['en', 'am'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const CALENDAR_MODES = ['GREGORIAN', 'ETHIOPIAN', 'DUAL'] as const;
export type CalendarMode = (typeof CALENDAR_MODES)[number];

export const DEFAULT_TIMEZONE = 'Africa/Addis_Ababa';
export const DEFAULT_CURRENCY = 'ETB';

export const PAYMENT_METHODS = [
  'CASH',
  'TELEBIRR',
  'CBE_BIRR',
  'BANK_TRANSFER',
  'CARD',
  'CREDIT',
  'CBHI',
  'CORPORATE_CREDIT',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PRESCRIPTION_CLASSES = [
  'OTC',
  'PRESCRIPTION_ONLY',
  'CONTROLLED_NARCOTIC',
  'PSYCHOTROPIC',
] as const;
export type PrescriptionClass = (typeof PRESCRIPTION_CLASSES)[number];

export const SCHEDULE_CLASSES = ['NONE', 'NARCOTIC', 'PSYCHOTROPIC'] as const;
export type ScheduleClass = (typeof SCHEDULE_CLASSES)[number];
