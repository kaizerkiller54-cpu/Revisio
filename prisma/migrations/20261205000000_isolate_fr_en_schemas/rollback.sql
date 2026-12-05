-- =============================================================================
-- PROCÉDURE DE ROLLBACK : Retour de "fr" vers "public" et suppression de "en"
-- Attention : Ce script restaure l'intégralité des tables et données du schéma
-- "fr" dans le schéma "public" et supprime le schéma "en".
-- =============================================================================

BEGIN;

-- 1. Suppression du schéma "en"
DROP SCHEMA IF EXISTS "en" CASCADE;

-- 2. Remise en place des tables de "fr" vers "public"
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'favoris',
    'audit_logs',
    'notification_receipts',
    'user_notifications',
    'user_activities',
    'documents',
    'contributions',
    'matieres',
    'users'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'fr' AND table_name = tbl
    ) AND NOT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE "fr".%I SET SCHEMA public;', tbl);
    END IF;
  END LOOP;
END $$;

-- 3. Remise en place des types Enum de "fr" vers "public"
DO $$
DECLARE
  typ text;
BEGIN
  FOREACH typ IN ARRAY ARRAY['Role', 'TypeEpreuve', 'Semestre', 'Statut', 'NotificationType']
  LOOP
    IF EXISTS (
      SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'fr' AND t.typname = typ
    ) AND NOT EXISTS (
      SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public' AND t.typname = typ
    ) THEN
      EXECUTE format('ALTER TYPE "fr".%I SET SCHEMA public;', typ);
    END IF;
  END LOOP;
END $$;

-- 4. Suppression du schéma "fr" désormais vide
DROP SCHEMA IF EXISTS "fr" CASCADE;

COMMIT;
