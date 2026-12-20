import { LocaleText, UiText } from "@/components/UiText";
import { releaseMonths } from "@/lib/release-date";

export function ReleaseDateText({ year, month }: { year: number | null; month?: number | null }) {
  if (year === null) return <UiText text="Release year unverified" />;
  const label = month ? releaseMonths[month - 1]?.label : undefined;
  if (!label) return <>{year}</>;
  return <LocaleText en={`${label} ${year}`} ja={`${year}\u5e74${month}\u6708`} />;
}
