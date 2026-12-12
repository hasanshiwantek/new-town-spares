// Link target for a path built from API data (slug, id, order number).
// A missing value gives "#" instead of "/brand/undefined" or "/null".
export function pathHref(prefix: string, value: unknown): string {
  if (value === null || value === undefined) return "#";
  const part = String(value).trim();
  return part ? `${prefix}${part}` : "#";
}
