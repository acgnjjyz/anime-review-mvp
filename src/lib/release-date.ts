export const MIN_RELEASE_YEAR = 1900;
export const MAX_RELEASE_YEAR = 2100;

export type ReleaseDate = {
  releaseYear: number | null;
  releaseMonth: number | null;
};

export const releaseMonths = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
].map((label, index) => ({ label, value: String(index + 1) }));

export function parseReleaseYear(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}$/.test(value.trim())) return null;
  const year = Number(value);
  return year >= MIN_RELEASE_YEAR && year <= MAX_RELEASE_YEAR ? year : null;
}

export function parseReleaseMonth(value: unknown) {
  if (typeof value !== "string" || !/^(0?[1-9]|1[0-2])$/.test(value.trim())) return null;
  return Number(value);
}

export function releaseDateFilter(year: unknown, month: unknown) {
  const releaseYear = parseReleaseYear(year);
  const releaseMonth = parseReleaseMonth(month);
  return {
    ...(releaseYear !== null && { releaseYear }),
    ...(releaseMonth !== null && { releaseMonth }),
  };
}

export function releaseYears(rows: Pick<ReleaseDate, "releaseYear">[]) {
  return [...new Set(rows.map(row => row.releaseYear).filter((year): year is number => year !== null))]
    .sort((a, b) => b - a);
}

export function compareReleaseDates(a: ReleaseDate, b: ReleaseDate, direction: "asc" | "desc") {
  const sign = direction === "asc" ? 1 : -1;
  const compare = (left: number | null, right: number | null) => {
    if (left === right) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return sign * (left - right);
  };
  return compare(a.releaseYear, b.releaseYear) || compare(a.releaseMonth, b.releaseMonth);
}
