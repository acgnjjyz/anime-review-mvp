import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { ReleaseDate } from "@/lib/release-date";

export const PAGE_SIZE = 12;
export type AnimeSort = "score" | "reviews" | "newest" | "oldest";
type CatalogFilters = Partial<ReleaseDate> & { query: string; genre: string; tag: string };

export async function getCatalogOptions() {
  const [options] = await prisma.$queryRaw<{ genres: string[]; years: number[] }[]>`
    SELECT
      ARRAY(SELECT DISTINCT unnest(genres) FROM "Anime" WHERE "isPublished") AS genres,
      ARRAY(SELECT DISTINCT "releaseYear" FROM "Anime"
            WHERE "isPublished" AND "releaseYear" IS NOT NULL ORDER BY 1 DESC) AS years
  `;
  options.genres.sort((a, b) => a.localeCompare(b, "ja"));
  return options;
}

export async function getTagRanking() {
  const tags = await prisma.animeTag.findMany({
    select: { id: true, name: true, _count: { select: { votes: true } } },
    orderBy: { votes: { _count: "desc" } },
    take: 12,
  });
  return tags.map(({ id, name, _count }) => ({ id, name, count: _count.votes }));
}

type CatalogIndex = {
  total: number;
  pageIds: string[];
  topIds: string[];
  reviewedIds: string[];
  recentIds: string[];
  reviewIds: string[];
};

export function catalogIndexQuery(filters: CatalogFilters, sort: AnimeSort, page: number) {
  const { query, genre, tag, releaseYear, releaseMonth } = filters;
  const conditions = [Prisma.sql`a."isPublished"`];
  if (releaseYear) conditions.push(Prisma.sql`a."releaseYear" = ${releaseYear}`);
  if (releaseMonth) conditions.push(Prisma.sql`a."releaseMonth" = ${releaseMonth}`);
  if (genre) conditions.push(Prisma.sql`a.genres @> ARRAY[${genre}]::text[]`);
  if (tag) conditions.push(Prisma.sql`EXISTS (
    SELECT 1 FROM "AnimeTagVote" v JOIN "AnimeTag" t ON t.id = v."tagId"
    WHERE v."animeId" = a.id AND t.name = ${tag}
  )`);
  if (query) {
    const match = `%${query}%`;
    conditions.push(Prisma.sql`(
      a.title ILIKE ${match} OR a."titleEn" ILIKE ${match}
      OR a.synopsis ILIKE ${match} OR a.studio ILIKE ${match}
      OR EXISTS (SELECT 1 FROM "Review" r WHERE r."animeId" = a.id
                 AND (r.title ILIKE ${match} OR r.body ILIKE ${match}))
      OR EXISTS (SELECT 1 FROM "AnimeTagVote" v JOIN "AnimeTag" t ON t.id = v."tagId"
                 WHERE v."animeId" = a.id AND t.name ILIKE ${match})
    )`);
  }

  const newest = Prisma.sql`"releaseYear" DESC NULLS LAST, "releaseMonth" DESC NULLS LAST`;
  const order = {
    newest,
    oldest: Prisma.sql`"releaseYear" ASC NULLS LAST, "releaseMonth" ASC NULLS LAST`,
    score: Prisma.sql`average DESC NULLS LAST, ${newest}`,
    reviews: Prisma.sql`reviews DESC, ${newest}`,
  }[sort];

  // Rank the same filtered set for the grid and sidebar. Only visible IDs leave the database.
  return Prisma.sql`
    WITH matches AS (
      SELECT a.id, a.title COLLATE "ja-x-icu" AS title, a."releaseYear", a."releaseMonth",
             a."createdAt", ratings.average, coalesce(counts.reviews, 0) AS reviews
      FROM "Anime" a
      LEFT JOIN (SELECT "animeId", avg(score) AS average FROM "Rating" GROUP BY "animeId") ratings
        ON ratings."animeId" = a.id
      LEFT JOIN (SELECT "animeId", count(*) AS reviews FROM "Review" GROUP BY "animeId") counts
        ON counts."animeId" = a.id
      WHERE ${Prisma.join(conditions, " AND ")}
    )
    SELECT total,
      ARRAY(SELECT id FROM matches ORDER BY ${order}, title, id LIMIT ${PAGE_SIZE}
            OFFSET least(${page - 1}, greatest(total - 1, 0) / ${PAGE_SIZE}) * ${PAGE_SIZE}) AS "pageIds",
      ARRAY(SELECT id FROM matches WHERE average IS NOT NULL ORDER BY average DESC, title, id LIMIT 5) AS "topIds",
      ARRAY(SELECT id FROM matches WHERE reviews > 0 ORDER BY reviews DESC, ${newest}, title, id LIMIT 5) AS "reviewedIds",
      ARRAY(SELECT id FROM matches ORDER BY "createdAt" DESC, title, id LIMIT 5) AS "recentIds",
      ARRAY(SELECT r.id FROM "Review" r JOIN matches m ON m.id = r."animeId"
            ORDER BY r."updatedAt" DESC, r.id LIMIT 4) AS "reviewIds"
    FROM (SELECT count(*)::int AS total FROM matches) stats
  `;
}

export async function getCatalogPage(filters: CatalogFilters, sort: AnimeSort, page: number) {
  const [index] = await prisma.$queryRaw<CatalogIndex[]>(catalogIndexQuery(filters, sort, page));
  const ids = [...new Set([...index.pageIds, ...index.topIds, ...index.reviewedIds, ...index.recentIds])];
  const [anime, recentReviews] = await Promise.all([
    prisma.anime.findMany({
      where: { id: { in: ids }, isPublished: true },
      include: { reviews: { select: { score: true } }, ratings: { select: { score: true } } },
    }),
    prisma.review.findMany({
      where: { id: { in: index.reviewIds }, anime: { isPublished: true } },
      select: {
        id: true, title: true, score: true,
        anime: { select: { slug: true, title: true, coverImage: true } },
        user: { select: { name: true } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    }),
  ]);
  const byId = new Map(anime.map(item => [item.id, item]));
  const inOrder = (keys: string[]) => keys.map(id => byId.get(id)).filter(item => item !== undefined);
  return {
    totalCount: index.total,
    paginatedAnimeList: inOrder(index.pageIds),
    sideRanking: inOrder(index.topIds),
    sideMostReviewed: inOrder(index.reviewedIds),
    sideRecentlyAdded: inOrder(index.recentIds),
    recentReviews,
  };
}
