/** `stockLevelDisplay` of web/inventory/settings (the API sends the label) */
export enum StockLevelDisplay {
  SHOW = "Show stock levels",
  SHOW_WHEN_LOW = "Only show stock levels when stock is low",
  // Curly apostrophe (U+2019), as the API sends it
  DONT_SHOW = "Don’t show stock levels",
}

/** The live store's domains: the only ones search engines may index */
export const LIVE_HOSTS = ["newtownspares.com", "www.newtownspares.com"];

export enum DateTimeFormat {
  /** Example: 1st Jan 2024 @ 2:30 PM */
  ORDINAL_DATE_TIME = "Do MMM YYYY [@] h:mm A",

  /** Example: Sep 25, 2026, 12:00 AM */
  SHORT_DATE_TIME = "MMM DD, YYYY, h:mm A",

  /** Example: 01 Jan 2024 14:30:00 */
  DATE_TIME_SECONDS = "DD MMM YYYY HH:mm:ss",

  /** Example: 1st Jan 2024 */
  ORDINAL_DATE = "Do MMM YYYY",

  /** Example: Jan 01, 2024 */
  SHORT_DATE = "MMM DD, YYYY",

  /** Example: Jan 1, 2024 */
  MEDIUM_DATE = "MMM D, YYYY",

  /** Example: 2024-01-01 */
  ISO_DATE = "YYYY-MM-DD",

  /** ISO 8601 with the local offset. Example: 2024-01-01T14:30:00+05:00 */
  ISO_DATE_TIME = "YYYY-MM-DDTHH:mm:ssZ",

  /** Example: 2:30 PM */
  TIME_12H = "h:mm A",

  /** Example: 14:30 */
  TIME_24H = "HH:mm",
}
