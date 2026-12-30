export const COMPARE_PATH = "/compare";

// e.g. /compare?ids=95437,168045
export const compareUrl = (ids: number[]) =>
  ids.length ? `${COMPARE_PATH}?ids=${ids.join(",")}` : COMPARE_PATH;

// Product ids from the URL, in order, without repeats or anything not an id
export const readCompareIds = (value: string | null): number[] => [
  ...new Set(
    (value ?? "")
      .split(",")
      .map(Number)
      .filter((id) => Number.isSafeInteger(id) && id > 0),
  ),
];
