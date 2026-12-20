SET LOCAL lock_timeout = '5s';

ALTER TABLE public."Anime"
  ADD COLUMN "releaseMonth" integer,
  ALTER COLUMN "releaseYear" DROP NOT NULL,
  ADD CONSTRAINT "Anime_releaseMonth_check"
    CHECK ("releaseMonth" IS NULL OR ("releaseYear" IS NOT NULL AND "releaseMonth" BETWEEN 1 AND 12));

CREATE INDEX "Anime_releaseYear_releaseMonth_idx" ON public."Anime" ("releaseYear", "releaseMonth");
