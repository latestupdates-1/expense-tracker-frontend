/**
 * Currency and country/region reference data for the onboarding and settings
 * selectors.
 *
 * Currency codes come from the runtime's `Intl.supportedValuesOf("currency")`
 * — the same source the backend validates against — so every option the user
 * can pick is accepted by the API. Names and symbols are resolved through
 * `Intl.DisplayNames` / `Intl.NumberFormat` with small, explicit overrides
 * where the narrow symbol differs from local convention.
 */

export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
  /**
   * Representative FlagCDN flag code (ISO 3166-1 alpha-2, or `EU` for the
   * euro), or null for shared/supranational currencies without a single flag.
   */
  flagCode: string | null;
}

export interface RegionOption {
  code: string;
  name: string;
}

const CURRENCY_SYMBOL_OVERRIDES: Record<string, string> = {
  RWF: "FRw",
  KES: "KSh",
};

/**
 * Best-effort flag for each currency, used as a small visual hint in the
 * currency picker. Shared currencies without one national flag (XAF, XOF, XCD,
 * XDR, XSU) intentionally have no entry and fall back to a neutral globe icon.
 */
const CURRENCY_FLAG_CODES: Record<string, string> = {
  AED: "AE", AFN: "AF", ALL: "AL", AMD: "AM", ANG: "CW", AOA: "AO", ARS: "AR",
  AUD: "AU", AWG: "AW", AZN: "AZ", BAM: "BA", BBD: "BB", BDT: "BD", BGN: "BG",
  BHD: "BH", BIF: "BI", BMD: "BM", BND: "BN", BOB: "BO", BRL: "BR", BSD: "BS",
  BTN: "BT", BWP: "BW", BYN: "BY", BZD: "BZ", CAD: "CA", CDF: "CD", CHF: "CH",
  CLP: "CL", CNY: "CN", COP: "CO", CRC: "CR", CUC: "CU", CUP: "CU", CVE: "CV",
  CZK: "CZ", DJF: "DJ", DKK: "DK", DOP: "DO", DZD: "DZ", EGP: "EG", ERN: "ER",
  ETB: "ET", EUR: "EU", FJD: "FJ", FKP: "FK", GBP: "GB", GEL: "GE", GHS: "GH",
  GIP: "GI", GMD: "GM", GNF: "GN", GTQ: "GT", GYD: "GY", HKD: "HK", HNL: "HN",
  HRK: "HR", HTG: "HT", HUF: "HU", IDR: "ID", ILS: "IL", INR: "IN", IQD: "IQ",
  IRR: "IR", ISK: "IS", JMD: "JM", JOD: "JO", JPY: "JP", KES: "KE", KGS: "KG",
  KHR: "KH", KMF: "KM", KPW: "KP", KRW: "KR", KWD: "KW", KYD: "KY", KZT: "KZ",
  LAK: "LA", LBP: "LB", LKR: "LK", LRD: "LR", LSL: "LS", LYD: "LY", MAD: "MA",
  MDL: "MD", MGA: "MG", MKD: "MK", MMK: "MM", MNT: "MN", MOP: "MO", MRU: "MR",
  MUR: "MU", MVR: "MV", MWK: "MW", MXN: "MX", MYR: "MY", MZN: "MZ", NAD: "NA",
  NGN: "NG", NIO: "NI", NOK: "NO", NPR: "NP", NZD: "NZ", OMR: "OM", PAB: "PA",
  PEN: "PE", PGK: "PG", PHP: "PH", PKR: "PK", PLN: "PL", PYG: "PY", QAR: "QA",
  RON: "RO", RSD: "RS", RUB: "RU", RWF: "RW", SAR: "SA", SBD: "SB", SCR: "SC",
  SDG: "SD", SEK: "SE", SGD: "SG", SHP: "SH", SLE: "SL", SLL: "SL", SOS: "SO",
  SRD: "SR", SSP: "SS", STN: "ST", SVC: "SV", SYP: "SY", SZL: "SZ", THB: "TH",
  TJS: "TJ", TMT: "TM", TND: "TN", TOP: "TO", TRY: "TR", TTD: "TT", TWD: "TW",
  TZS: "TZ", UAH: "UA", UGX: "UG", USD: "US", UYU: "UY", UZS: "UZ", VES: "VE",
  VND: "VN", VUV: "VU", WST: "WS", XCG: "CW", XPF: "PF", YER: "YE", ZAR: "ZA",
  ZMW: "ZM", ZWG: "ZW", ZWL: "ZW",
};

/** Fallback list used only when `Intl.supportedValuesOf` is unavailable. */
const FALLBACK_CURRENCY_CODES = [
  "AED", "AUD", "BRL", "CAD", "CHF", "CNY", "EGP", "EUR", "GBP", "GHS", "INR",
  "JPY", "KES", "KRW", "MXN", "NGN", "RWF", "SAR", "TZS", "UGX", "USD", "ZAR",
];

function getSupportedCurrencyCodes(): string[] {
  try {
    if (typeof Intl.supportedValuesOf === "function") {
      const codes = Intl.supportedValuesOf("currency");
      if (codes.length > 0) return [...codes];
    }
  } catch {
    // Fall through to the curated fallback list.
  }
  return [...FALLBACK_CURRENCY_CODES];
}

function resolveCurrencySymbol(code: string): string {
  const override = CURRENCY_SYMBOL_OVERRIDES[code];
  if (override) return override;

  try {
    const parts = new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(0);
    const symbol = parts.find((part) => part.type === "currency")?.value;
    if (symbol) return symbol.replace(/[\s\u00a0\u202f]+/g, "");
  } catch {
    // Fall back to the code below.
  }
  return code;
}

let cachedCurrencies: CurrencyOption[] | null = null;

/** All supported ISO 4217 currencies, sorted alphabetically by name. */
export function getCurrencyOptions(): CurrencyOption[] {
  if (cachedCurrencies) return cachedCurrencies;

  let displayNames: Intl.DisplayNames | null = null;
  try {
    displayNames = new Intl.DisplayNames(["en"], { type: "currency" });
  } catch {
    displayNames = null;
  }

  const seen = new Set<string>();
  const options: CurrencyOption[] = [];
  for (const code of getSupportedCurrencyCodes()) {
    if (seen.has(code)) continue;
    seen.add(code);
    let name = code;
    try {
      name = displayNames?.of(code) ?? code;
    } catch {
      name = code;
    }
    options.push({
      code,
      name,
      symbol: resolveCurrencySymbol(code),
      flagCode: CURRENCY_FLAG_CODES[code] ?? null,
    });
  }

  options.sort(
    (a, b) => a.name.localeCompare(b.name, "en") || a.code.localeCompare(b.code),
  );
  cachedCurrencies = options;
  return options;
}

/** Short display label: `RWF — Rwandan Franc (FRw)`. */
export function formatCurrencyLabel(option: CurrencyOption): string {
  return `${option.code} — ${option.name} (${option.symbol})`;
}

/* -------------------------------------------------------------------------- */
/* Countries / regions (ISO 3166-1 alpha-2)                                    */
/* -------------------------------------------------------------------------- */

const REGION_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

const REGION_CODE_SET: ReadonlySet<string> = new Set(REGION_CODES);

let cachedRegions: RegionOption[] | null = null;

/** All ISO 3166-1 alpha-2 countries/regions, sorted alphabetically by name. */
export function getRegionOptions(): RegionOption[] {
  if (cachedRegions) return cachedRegions;

  let displayNames: Intl.DisplayNames | null = null;
  try {
    displayNames = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    displayNames = null;
  }

  const options: RegionOption[] = REGION_CODES.map((code) => {
    let name = code;
    try {
      name = displayNames?.of(code) ?? code;
    } catch {
      name = code;
    }
    return { code, name };
  });

  options.sort(
    (a, b) => a.name.localeCompare(b.name, "en") || a.code.localeCompare(b.code),
  );
  cachedRegions = options;
  return options;
}

export function getRegionName(code: string | null, regions?: RegionOption[]): string | null {
  if (!code) return null;
  if (regions) return regions.find((region) => region.code === code)?.name ?? code;
  return getRegionOptions().find((region) => region.code === code)?.name ?? code;
}

/* -------------------------------------------------------------------------- */
/* Locale-based suggestions (never forced; only used as initial hints)         */
/* -------------------------------------------------------------------------- */

const REGION_CURRENCY: Record<string, string> = {
  AD: "EUR", AE: "AED", AF: "AFN", AG: "XCD", AI: "XCD", AL: "ALL", AM: "AMD",
  AO: "AOA", AR: "ARS", AS: "USD", AT: "EUR", AU: "AUD", AW: "AWG", AX: "EUR",
  AZ: "AZN", BA: "BAM", BB: "BBD", BD: "BDT", BE: "EUR", BF: "XOF", BG: "BGN",
  BH: "BHD", BI: "BIF", BJ: "XOF", BL: "EUR", BM: "BMD", BN: "BND", BO: "BOB",
  BQ: "USD", BR: "BRL", BS: "BSD", BT: "BTN", BV: "NOK", BW: "BWP", BY: "BYN",
  BZ: "BZD", CA: "CAD", CC: "AUD", CD: "CDF", CF: "XAF", CG: "XAF", CH: "CHF",
  CI: "XOF", CK: "NZD", CL: "CLP", CM: "XAF", CN: "CNY", CO: "COP", CR: "CRC",
  CU: "CUP", CV: "CVE", CW: "ANG", CX: "AUD", CY: "EUR", CZ: "CZK", DE: "EUR",
  DJ: "DJF", DK: "DKK", DM: "XCD", DO: "DOP", DZ: "DZD", EC: "USD", EE: "EUR",
  EG: "EGP", EH: "MAD", ER: "ERN", ES: "EUR", ET: "ETB", FI: "EUR", FJ: "FJD",
  FK: "FKP", FM: "USD", FO: "DKK", FR: "EUR", GA: "XAF", GB: "GBP", GD: "XCD",
  GE: "GEL", GF: "EUR", GG: "GBP", GH: "GHS", GI: "GIP", GL: "DKK", GM: "GMD",
  GN: "GNF", GP: "EUR", GQ: "XAF", GR: "EUR", GS: "GBP", GT: "GTQ", GU: "USD",
  GW: "XOF", GY: "GYD", HK: "HKD", HM: "AUD", HN: "HNL", HR: "EUR", HT: "HTG",
  HU: "HUF", ID: "IDR", IE: "EUR", IL: "ILS", IM: "GBP", IN: "INR", IO: "USD",
  IQ: "IQD", IR: "IRR", IS: "ISK", IT: "EUR", JE: "GBP", JM: "JMD", JO: "JOD",
  JP: "JPY", KE: "KES", KG: "KGS", KH: "KHR", KI: "AUD", KM: "KMF", KN: "XCD",
  KP: "KPW", KR: "KRW", KW: "KWD", KY: "KYD", KZ: "KZT", LA: "LAK", LB: "LBP",
  LC: "XCD", LI: "CHF", LK: "LKR", LR: "LRD", LS: "LSL", LT: "EUR", LU: "EUR",
  LV: "EUR", LY: "LYD", MA: "MAD", MC: "EUR", MD: "MDL", ME: "EUR", MF: "EUR",
  MG: "MGA", MH: "USD", MK: "MKD", ML: "XOF", MM: "MMK", MN: "MNT", MO: "MOP",
  MP: "USD", MQ: "EUR", MR: "MRU", MS: "XCD", MT: "EUR", MU: "MUR", MV: "MVR",
  MW: "MWK", MX: "MXN", MY: "MYR", MZ: "MZN", NA: "NAD", NC: "XPF", NE: "XOF",
  NF: "AUD", NG: "NGN", NI: "NIO", NL: "EUR", NO: "NOK", NP: "NPR", NR: "AUD",
  NU: "NZD", NZ: "NZD", OM: "OMR", PA: "PAB", PE: "PEN", PF: "XPF", PG: "PGK",
  PH: "PHP", PK: "PKR", PL: "PLN", PM: "EUR", PN: "NZD", PR: "USD", PS: "ILS",
  PT: "EUR", PW: "USD", PY: "PYG", QA: "QAR", RE: "EUR", RO: "RON", RS: "RSD",
  RU: "RUB", RW: "RWF", SA: "SAR", SB: "SBD", SC: "SCR", SD: "SDG", SE: "SEK",
  SG: "SGD", SH: "SHP", SI: "EUR", SJ: "NOK", SK: "EUR", SL: "SLE", SM: "EUR",
  SN: "XOF", SO: "SOS", SR: "SRD", SS: "SSP", ST: "STN", SV: "USD", SX: "ANG",
  SY: "SYP", SZ: "SZL", TC: "USD", TD: "XAF", TF: "EUR", TG: "XOF", TH: "THB",
  TJ: "TJS", TK: "NZD", TL: "USD", TM: "TMT", TN: "TND", TO: "TOP", TR: "TRY",
  TT: "TTD", TV: "AUD", TW: "TWD", TZ: "TZS", UA: "UAH", UG: "UGX", UM: "USD",
  US: "USD", UY: "UYU", UZ: "UZS", VA: "EUR", VC: "XCD", VE: "VES", VG: "USD",
  VI: "USD", VN: "VND", VU: "VUV", WF: "XPF", WS: "WST", YE: "YER", YT: "EUR",
  ZA: "ZAR", ZM: "ZMW", ZW: "ZWL",
};

let supportedCurrencySet: ReadonlySet<string> | null = null;

function isSupportedCurrency(code: string): boolean {
  if (!supportedCurrencySet) {
    supportedCurrencySet = new Set(getCurrencyOptions().map((option) => option.code));
  }
  return supportedCurrencySet.has(code);
}

/** First language tag from an `Accept-Language` header, e.g. `en-US`. */
export function parseAcceptLanguage(header: string | null | undefined): string | null {
  if (!header) return null;
  const first = header.split(",")[0]?.split(";")[0]?.trim();
  return first || null;
}

/** Likely region for a BCP 47 language tag (for example `en-KE` → `KE`). */
export function suggestRegionFromLanguageTag(tag: string | null | undefined): string | null {
  if (!tag) return null;
  try {
    const region = new Intl.Locale(tag).maximize().region;
    return region && REGION_CODE_SET.has(region) ? region : null;
  } catch {
    return null;
  }
}

/** Suggested ISO 4217 currency for a BCP 47 language tag, if one is known. */
export function suggestCurrencyFromLanguageTag(tag: string | null | undefined): string | null {
  const region = suggestRegionFromLanguageTag(tag);
  if (!region) return null;
  const currency = REGION_CURRENCY[region];
  return currency && isSupportedCurrency(currency) ? currency : null;
}
