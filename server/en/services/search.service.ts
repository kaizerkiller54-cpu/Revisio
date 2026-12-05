import { isMockDatabase } from "../config/env";
import { prisma } from "../prisma/client";
import { statutFromDb, semestreFromDb } from "../utils/mappers";

export interface DocSearchParams {
  search?: string;
  matiere?: string;
  semestre?: string;
  typeEpreuve?: string;
  anneeAcademique?: string;
  statut?: string;
  page?: number;
  pageSize?: number;
}

interface SearchRow {
  id: string;
  titre: string;
  matiereNom: string;
  matiereId: string;
  semestre: "Semestre_1" | "Semestre_2";
  typeEpreuve: "CC" | "SN" | "SR" | "TD" | "TP" | "Cours";
  anneeAcademique: string;
  fichierUrl: string;
  fichierNom: string;
  statut: "En_attente" | "Publie" | "Refuse";
  datePublication: Date | null;
  telechargementsCount: number;
  createdAt: Date;
  contributionId: string | null;
}

export interface SearchedDocument {
  id: string;
  titre: string;
  matiere: string;
  matiereId: string;
  semestre: "Semestre 1" | "Semestre 2";
  typeEpreuve: string;
  anneeAcademique: string;
  fichierUrl: string;
  fichierNom: string;
  statut: string;
  datePublication?: string;
  dateAjout: string;
  telechargementsCount: number;
  contributionId?: string;
}

export interface SearchResult {
  data: SearchedDocument[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SearchSuggestion {
  id: string;
  titre: string;
  matiere: string;
  typeEpreuve: string;
  semestre: string;
  anneeAcademique: string;
  fichierUrl: string;
  score: number;
}

let ftsReady = false;
let ftsChecked = false;

const stripAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function buildTsQuery(search: string): string | null {
  const tokens = stripAccents(search.toLowerCase())
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0)
    .map((t) => `${t}:*`);
  if (tokens.length === 0) return null;
  return tokens.join(" & ");
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function ensureSearchIndexes(): Promise<void> {
  if (ftsChecked) return;
  ftsChecked = true;
  if (isMockDatabase) {
    ftsReady = false;
    return;
  }
  try {
    await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS unaccent;`);
    await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION public.unaccent_text(text)
      RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
      AS $fn$ SELECT public.unaccent('public.unaccent', $1) $fn$;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "en_documents_titre_fts_idx"
      ON "en"."documents" USING GIN (to_tsvector('simple', public.unaccent_text("titre")));
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "en_matieres_nom_fts_idx"
      ON "en"."matieres" USING GIN (to_tsvector('simple', public.unaccent_text("nom")));
    `);
    ftsReady = true;
  } catch {
    ftsReady = false;
  }
}

function mapRow(row: SearchRow) {
  return {
    id: row.id,
    titre: row.titre,
    matiere: row.matiereNom,
    matiereId: row.matiereId,
    semestre: semestreFromDb(row.semestre),
    typeEpreuve: row.typeEpreuve,
    anneeAcademique: row.anneeAcademique,
    fichierUrl: "",
    fichierNom: row.fichierNom,
    statut: statutFromDb(row.statut),
    datePublication: row.datePublication ? row.datePublication.toISOString() : undefined,
    dateAjout: row.createdAt.toISOString(),
    telechargementsCount: row.telechargementsCount,
    contributionId: row.contributionId ?? undefined,
  };
}

export async function searchDocuments(params: DocSearchParams = {}): Promise<SearchResult> {
  const statutDb =
    params.statut === undefined || params.statut === "Publié" || params.statut === "Published"
      ? "Publie"
      : params.statut === "Refusé" || params.statut === "Rejected"
        ? "Refuse"
        : params.statut === "En attente" || params.statut === "Pending"
          ? "En_attente"
          : "Publie";

  const page = params.page && params.page > 0 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize > 0 ? Math.min(params.pageSize, 50) : 12;
  const offset = (page - 1) * pageSize;

  const search = (params.search ?? "").trim();
  const hasSearch = search.length > 0;
  const tsQuery = hasSearch && ftsReady ? buildTsQuery(search) : null;
  if (hasSearch && ftsReady && tsQuery === null) {
    return { data: [], total: 0, page, pageSize };
  }
  const likeTerm = hasSearch ? `%${escapeLike(search.toLowerCase())}%` : null;

  const where: string[] = [`d."statut" = $1`, `d."visible" = TRUE`];
  const values: unknown[] = [statutDb];
  let idx = 2;
  let searchParam = 0;

  if (params.matiere && params.matiere !== "Toutes" && params.matiere !== "All") {
    where.push(`m."nom" = $${idx}`);
    values.push(params.matiere);
    idx++;
  }
  if (params.semestre && params.semestre !== "Tous" && params.semestre !== "All") {
    where.push(`d."semestre" = $${idx}`);
    values.push(params.semestre === "Semestre 2" || params.semestre === "Semester 2" ? "Semestre_2" : "Semestre_1");
    idx++;
  }
  if (params.typeEpreuve && params.typeEpreuve !== "Tous" && params.typeEpreuve !== "All") {
    where.push(`d."typeEpreuve" = $${idx}`);
    values.push(params.typeEpreuve);
    idx++;
  }
  if (params.anneeAcademique && params.anneeAcademique !== "Toutes" && params.anneeAcademique !== "All") {
    where.push(`d."anneeAcademique" = $${idx}`);
    values.push(params.anneeAcademique);
    idx++;
  }

  if (hasSearch && ftsReady) {
    searchParam = idx;
    where.push(`(
      to_tsvector('simple', public.unaccent_text(d."titre")) @@ to_tsquery('simple', $${searchParam})
      OR to_tsvector('simple', public.unaccent_text(m."nom")) @@ to_tsquery('simple', $${searchParam})
      OR to_tsvector('simple', public.unaccent_text(d."anneeAcademique")) @@ to_tsquery('simple', $${searchParam})
    )`);
    values.push(tsQuery);
    idx++;
  } else if (hasSearch) {
    searchParam = idx;
    where.push(`(
      LOWER(d."titre") LIKE $${searchParam}
      OR LOWER(m."nom") LIKE $${searchParam}
      OR LOWER(d."anneeAcademique") LIKE $${searchParam}
    )`);
    values.push(likeTerm);
    idx++;
  }

  const whereSql = where.join("\n  AND ");

  const select = `
    SELECT
      d."id", d."titre", d."matiereId", d."semestre", d."typeEpreuve",
      d."anneeAcademique", d."fichierUrl", d."fichierNom", d."statut",
      d."datePublication", d."telechargementsCount", d."createdAt", d."contributionId",
      m."nom" AS "matiereNom"
    FROM "en"."documents" d
    JOIN "en"."matieres" m ON m."id" = d."matiereId"
    WHERE ${whereSql}
  `;

  const orderBy =
    hasSearch && ftsReady
      ? `ORDER BY
          ts_rank_cd(to_tsvector('simple', public.unaccent_text(d."titre")), to_tsquery('simple', $${searchParam}))
            + ts_rank_cd(to_tsvector('simple', public.unaccent_text(m."nom")), to_tsquery('simple', $${searchParam}))
          DESC, d."createdAt" DESC`
      : `ORDER BY d."createdAt" DESC`;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRawUnsafe<SearchRow[]>(
      `${select} ${orderBy} LIMIT $${idx} OFFSET $${idx + 1}`,
      ...values,
      pageSize,
      offset
    ),
    prisma.$queryRawUnsafe<{ total: number }[]>(
      `SELECT COUNT(*)::int AS total FROM "en"."documents" d JOIN "en"."matieres" m ON m."id" = d."matiereId" WHERE ${whereSql}`,
      ...values
    ),
  ]);

  return {
    data: rows.map(mapRow),
    total: countRows[0]?.total ?? 0,
    page,
    pageSize,
  };
}

export async function suggestDocuments(q: string, limit = 6): Promise<SearchSuggestion[]> {
  const query = (q ?? "").trim();
  if (query.length < 2) return [];

  const likeTerm = `%${escapeLike(query.toLowerCase())}%`;

  const rows = await prisma.$queryRawUnsafe<SearchRow[]>(
    `
      SELECT
        d."id", d."titre", d."matiereId", d."semestre", d."typeEpreuve",
        d."anneeAcademique", d."fichierUrl", d."fichierNom", d."statut",
        d."datePublication", d."telechargementsCount", d."createdAt", d."contributionId",
        m."nom" AS "matiereNom"
      FROM "en"."documents" d
      JOIN "en"."matieres" m ON m."id" = d."matiereId"
      WHERE d."statut" = 'Publie'
        AND d."visible" = TRUE
        AND (
          LOWER(d."titre") LIKE $1
          OR LOWER(m."nom") LIKE $1
          OR LOWER(d."anneeAcademique") LIKE $1
        )
      ORDER BY d."createdAt" DESC
      LIMIT $2
    `,
    likeTerm,
    limit
  );
  return rows.map((r) => ({
    id: r.id,
    titre: r.titre,
    matiere: r.matiereNom,
    typeEpreuve: r.typeEpreuve,
    semestre: semestreFromDb(r.semestre),
    anneeAcademique: r.anneeAcademique,
    fichierUrl: "",
    score: 0,
  }));
}
