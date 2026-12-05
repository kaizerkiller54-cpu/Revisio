-- =============================================================================
-- Index Full-Text Search & Trigrammes pour les deux schémas isolés "fr" et "en"
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION public.unaccent_text(text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $fn$
  SELECT public.unaccent('public.unaccent', $1)
$fn$;

-- -----------------------------------------------------------------------------
-- 1. Index GIN Full-Text & Trigrammes pour le schéma "fr" (Inge1 FR)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS "fr_documents_titre_fts_idx"
  ON "fr"."documents" USING GIN (to_tsvector('simple', public.unaccent_text("titre")));

CREATE INDEX IF NOT EXISTS "fr_documents_annee_fts_idx"
  ON "fr"."documents" USING GIN (to_tsvector('simple', public.unaccent_text("anneeAcademique")));

CREATE INDEX IF NOT EXISTS "fr_matieres_nom_fts_idx"
  ON "fr"."matieres" USING GIN (to_tsvector('simple', public.unaccent_text("nom")));

CREATE INDEX IF NOT EXISTS "fr_documents_titre_trgm_idx"
  ON "fr"."documents" USING GIN (public.unaccent_text("titre") gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "fr_matieres_nom_trgm_idx"
  ON "fr"."matieres" USING GIN (public.unaccent_text("nom") gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- 2. Index GIN Full-Text & Trigrammes pour le schéma "en" (Inge1 EN)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS "en_documents_titre_fts_idx"
  ON "en"."documents" USING GIN (to_tsvector('simple', public.unaccent_text("titre")));

CREATE INDEX IF NOT EXISTS "en_documents_annee_fts_idx"
  ON "en"."documents" USING GIN (to_tsvector('simple', public.unaccent_text("anneeAcademique")));

CREATE INDEX IF NOT EXISTS "en_matieres_nom_fts_idx"
  ON "en"."matieres" USING GIN (to_tsvector('simple', public.unaccent_text("nom")));

CREATE INDEX IF NOT EXISTS "en_documents_titre_trgm_idx"
  ON "en"."documents" USING GIN (public.unaccent_text("titre") gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "en_matieres_nom_trgm_idx"
  ON "en"."matieres" USING GIN (public.unaccent_text("nom") gin_trgm_ops);
