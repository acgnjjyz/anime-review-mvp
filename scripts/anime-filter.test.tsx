import React from "react";
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { AnimeFilter } from "../src/components/AnimeFilter";
import { ReleaseDateText } from "../src/components/ReleaseDateText";
import { catalogIndexQuery, PAGE_SIZE } from "../src/lib/catalog";
import { compareReleaseDates, releaseDateFilter, releaseYears } from "../src/lib/release-date";

test("sidebar filter retains the full GET form and search anchors", () => {
  const page = load(renderToStaticMarkup(<AnimeFilter genres={["Action", "Drama"]} years={[2026, 2024]} />));
  assert.equal(page("form").attr("action"), "/anime");
  assert.equal(page("form").attr("method") ?? "get", "get");
  assert.equal(page("form").attr("id"), "anime-search");
  assert.equal(page("#genres button").attr("aria-label"), "ジャンル");
  assert.equal(page("h2").text(), "アニメを詳しく絞り込む");
  assert.deepEqual(page("input[name]").map((_, e) => page(e).attr("name")).get(), [
    "q", "genre", "country", "season", "year", "month", "type", "status", "language", "rating", "sort",
  ]);
  assert.equal(page("input[name=sort]").attr("value"), "newest");
  assert.equal(page("a").length, 0);
});

test("wide catalog filters preserve active query, genre, year, sort and tag", () => {
  const page = load(renderToStaticMarkup(<AnimeFilter
    genres={["Action", "Drama"]}
    headingLevel="h1"
    layout="wide"
    values={{ q: "作品名", genre: "Drama", year: "2024", month: "11", sort: "score", tag: "Healing" }}
    years={[2026, 2024]}
  />));
  for (const [name, value] of Object.entries({ q: "作品名", genre: "Drama", year: "2024", month: "11", sort: "score", tag: "Healing" })) {
    assert.equal(page(`input[name=${name}]`).attr("value"), value);
  }
  assert.equal(page("h1").text(), "アニメを詳しく絞り込む");
  assert.equal(page(".xl\\:grid-cols-6").length, 1);
  assert.equal(page("a").attr("href"), "/anime");
  assert.match(page("a").text(), /絞り込みを解除/);
  assert.match(page("#genres button").text(), /ドラマ/);
  assert.equal(page("button[aria-label='公開月']").text(), "11月");
});

test("wide home filter keeps the same fields in a responsive horizontal layout", () => {
  const page = load(renderToStaticMarkup(<AnimeFilter genres={["Action"]} layout="wide" years={[2026]} />));
  assert.equal(page(".xl\\:grid-cols-6").length, 1);
  assert.equal(page("input[name]").length, 11);
  assert.equal(page("input[name=sort]").attr("value"), "newest");
  assert.equal(page("form").attr("action"), "/anime");
});

test("release date filters are exact and tolerate invalid or repeated URL parameters", () => {
  assert.deepEqual(releaseDateFilter("2026", "04"), { releaseYear: 2026, releaseMonth: 4 });
  assert.deepEqual(releaseDateFilter("", "12"), { releaseMonth: 12 });
  assert.deepEqual(releaseDateFilter("2020", ""), { releaseYear: 2020 });
  assert.deepEqual(releaseDateFilter(["2020", "2026"], "13"), {});
  assert.deepEqual(releaseDateFilter("0000", "2.5"), {});
});

test("catalog selection keeps searches bound and orders the page before loading card details", () => {
  const filters = { query: "アニメ's", tag: "青春", genre: "Action", releaseYear: 2026, releaseMonth: 4 };
  for (const sort of ["newest", "oldest", "score", "reviews"] as const) {
    const { text, values } = catalogIndexQuery(filters, sort, 3);
    assert.match(text, /WHERE a\."isPublished"/);
    assert.match(text, /title COLLATE "ja-x-icu"/);
    assert.match(text, /ORDER BY "releaseYear" (ASC|DESC) NULLS LAST|ORDER BY (reviews|average) DESC/);
    assert.ok(!text.includes(filters.query));
    for (const value of ["%アニメ's%", "青春", "Action", 2026, 4]) assert.ok(values.includes(value));
    assert.deepEqual(values.slice(-4), [PAGE_SIZE, 2, PAGE_SIZE, PAGE_SIZE]);
  }
});

test("release date sorting and labels never assign an unknown date to a year or month", () => {
  const earlier = { releaseYear: 2026, releaseMonth: 4 };
  const later = { releaseYear: 2026, releaseMonth: 9 };
  const monthUnknown = { releaseYear: 2026, releaseMonth: null };
  const yearUnknown = { releaseYear: null, releaseMonth: null };
  const rows = [yearUnknown, later, monthUnknown, earlier];
  assert.deepEqual(releaseYears(rows), [2026]);
  assert.deepEqual([...rows].sort((a, b) => compareReleaseDates(a, b, "asc")), [earlier, later, monthUnknown, yearUnknown]);
  assert.deepEqual([...rows].sort((a, b) => compareReleaseDates(a, b, "desc")), [later, earlier, monthUnknown, yearUnknown]);
  assert.equal(renderToStaticMarkup(<ReleaseDateText year={2026} month={4} />), "2026年4月");
  assert.equal(renderToStaticMarkup(<ReleaseDateText year={null} />), "公開年未確認");
});
