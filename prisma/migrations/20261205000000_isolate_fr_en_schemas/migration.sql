-- =============================================================================
-- MIGRATION : Isolation complète des schémas PostgreSQL "fr" et "en"
-- Objectif :
--   1. Créer les schémas "fr" et "en"
--   2. Déplacer tout le contenu existant de "public" vers "fr" SANS PERTE DE DONNÉES
--   3. Créer la table "favoris" dans "fr"
--   4. Créer les types et les 9 tables isolées dans le schéma "en"
--   5. Aucune clé étrangère ni jointure entre "fr" et "en"
-- =============================================================================

BEGIN;

-- 1. Création des deux schémas isolés
CREATE SCHEMA IF NOT EXISTS "fr";
CREATE SCHEMA IF NOT EXISTS "en";

-- 2. Déplacement sans perte des types Enum existants de public vers fr (s'ils existent dans public)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'Role') THEN
    ALTER TYPE public."Role" SET SCHEMA "fr";
  ELSIF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'fr' AND t.typname = 'Role') THEN
    CREATE TYPE "fr"."Role" AS ENUM ('Etudiant', 'Administrateur', 'SuperAdministrateur');
  END IF;

  IF EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'TypeEpreuve') THEN
    ALTER TYPE public."TypeEpreuve" SET SCHEMA "fr";
  ELSIF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'fr' AND t.typname = 'TypeEpreuve') THEN
    CREATE TYPE "fr"."TypeEpreuve" AS ENUM ('CC', 'SN', 'SR', 'TD', 'TP', 'Cours');
  END IF;

  IF EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'Semestre') THEN
    ALTER TYPE public."Semestre" SET SCHEMA "fr";
  ELSIF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'fr' AND t.typname = 'Semestre') THEN
    CREATE TYPE "fr"."Semestre" AS ENUM ('Semestre_1', 'Semestre_2');
  END IF;

  IF EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'Statut') THEN
    ALTER TYPE public."Statut" SET SCHEMA "fr";
  ELSIF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'fr' AND t.typname = 'Statut') THEN
    CREATE TYPE "fr"."Statut" AS ENUM ('En_attente', 'Publie', 'Refuse');
  END IF;

  IF EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'NotificationType') THEN
    ALTER TYPE public."NotificationType" SET SCHEMA "fr";
  ELSIF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'fr' AND t.typname = 'NotificationType') THEN
    CREATE TYPE "fr"."NotificationType" AS ENUM ('info', 'success', 'warning', 'error');
  END IF;
END $$;

-- 3. Déplacement atomique des tables existantes de "public" vers "fr" sans perte de données
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'matieres',
    'documents',
    'contributions',
    'user_activities',
    'user_notifications',
    'notification_receipts',
    'audit_logs',
    'favoris'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) AND NOT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'fr' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I SET SCHEMA "fr";', tbl);
    END IF;
  END LOOP;
END $$;

-- 4. Création des tables dans "fr" si elles n'existaient pas encore (dont "fr"."favoris")
CREATE TABLE IF NOT EXISTS "fr"."users" (
  "id" TEXT NOT NULL,
  "nom" TEXT NOT NULL,
  "prenom" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "telephone" TEXT,
  "role" "fr"."Role" NOT NULL DEFAULT 'Etudiant',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fr_users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "fr_users_email_key" ON "fr"."users"("email");
CREATE INDEX IF NOT EXISTS "fr_users_email_idx" ON "fr"."users"("email");

CREATE TABLE IF NOT EXISTS "fr"."matieres" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "nom" TEXT NOT NULL,
  "semestre" "fr"."Semestre" NOT NULL,
  "description" TEXT,
  CONSTRAINT "fr_matieres_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "fr_matieres_code_key" ON "fr"."matieres"("code");

CREATE TABLE IF NOT EXISTS "fr"."contributions" (
  "id" TEXT NOT NULL,
  "utilisateurId" TEXT NOT NULL,
  "utilisateurNom" TEXT NOT NULL,
  "utilisateurEmail" TEXT NOT NULL,
  "anneeAcademique" TEXT NOT NULL,
  "matiere" TEXT NOT NULL,
  "semestre" "fr"."Semestre" NOT NULL,
  "typeEpreuve" "fr"."TypeEpreuve" NOT NULL,
  "titre" TEXT,
  "commentaire" TEXT,
  "fichierUrl" TEXT NOT NULL,
  "fichierNom" TEXT NOT NULL,
  "statut" "fr"."Statut" NOT NULL DEFAULT 'En_attente',
  "dateEnvoi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fr_contributions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fr_contributions_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "fr"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "fr_contributions_utilisateurId_statut_idx" ON "fr"."contributions"("utilisateurId", "statut");

CREATE TABLE IF NOT EXISTS "fr"."documents" (
  "id" TEXT NOT NULL,
  "titre" TEXT NOT NULL,
  "matiereId" TEXT NOT NULL,
  "semestre" "fr"."Semestre" NOT NULL,
  "typeEpreuve" "fr"."TypeEpreuve" NOT NULL,
  "anneeAcademique" TEXT NOT NULL,
  "fichierUrl" TEXT NOT NULL,
  "fichierNom" TEXT NOT NULL,
  "statut" "fr"."Statut" NOT NULL DEFAULT 'Publie',
  "visible" BOOLEAN NOT NULL DEFAULT true,
  "datePublication" TIMESTAMP(3),
  "telechargementsCount" INTEGER NOT NULL DEFAULT 0,
  "contributionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fr_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fr_documents_matiereId_fkey" FOREIGN KEY ("matiereId") REFERENCES "fr"."matieres"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "fr_documents_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "fr"."contributions"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "fr_documents_contributionId_key" ON "fr"."documents"("contributionId");
CREATE INDEX IF NOT EXISTS "fr_documents_matiereId_typeEpreuve_semestre_idx" ON "fr"."documents"("matiereId", "typeEpreuve", "semestre");
CREATE INDEX IF NOT EXISTS "fr_documents_statut_anneeAcademique_idx" ON "fr"."documents"("statut", "anneeAcademique");
CREATE INDEX IF NOT EXISTS "fr_documents_visible_anneeAcademique_idx" ON "fr"."documents"("visible", "anneeAcademique");
CREATE INDEX IF NOT EXISTS "fr_documents_semestre_typeEpreuve_statut_idx" ON "fr"."documents"("semestre", "typeEpreuve", "statut");
CREATE INDEX IF NOT EXISTS "fr_documents_titre_idx" ON "fr"."documents"("titre");

CREATE TABLE IF NOT EXISTS "fr"."user_activities" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "userNom" TEXT NOT NULL,
  "userEmail" TEXT NOT NULL,
  "userRole" "fr"."Role" NOT NULL,
  "actionType" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "targetId" TEXT,
  "targetTitle" TEXT,
  "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fr_user_activities_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "fr_user_activities_userId_timestamp_idx" ON "fr"."user_activities"("userId", "timestamp");

CREATE TABLE IF NOT EXISTS "fr"."user_notifications" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "titre" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "type" "fr"."NotificationType" NOT NULL DEFAULT 'info',
  "lue" BOOLEAN NOT NULL DEFAULT false,
  "linkTab" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fr_user_notifications_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "fr_user_notifications_userId_lue_idx" ON "fr"."user_notifications"("userId", "lue");

CREATE TABLE IF NOT EXISTS "fr"."notification_receipts" (
  "userId" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "readAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "fr_notification_receipts_pkey" PRIMARY KEY ("userId", "notificationId"),
  CONSTRAINT "fr_notification_receipts_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "fr"."user_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "fr_notification_receipts_notificationId_idx" ON "fr"."notification_receipts"("notificationId");

CREATE TABLE IF NOT EXISTS "fr"."audit_logs" (
  "id" TEXT NOT NULL,
  "adminId" TEXT NOT NULL,
  "adminNom" TEXT NOT NULL,
  "adminEmail" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "targetId" TEXT,
  "targetName" TEXT,
  "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fr_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "fr"."favoris" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fr_favoris_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fr_favoris_userId_fkey" FOREIGN KEY ("userId") REFERENCES "fr"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fr_favoris_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "fr"."documents"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "fr_favoris_userId_documentId_key" ON "fr"."favoris"("userId", "documentId");
CREATE INDEX IF NOT EXISTS "fr_favoris_userId_idx" ON "fr"."favoris"("userId");
CREATE INDEX IF NOT EXISTS "fr_favoris_documentId_idx" ON "fr"."favoris"("documentId");

-- =============================================================================
-- 5. CRÉATION DU SCHÉMA "en" (100% ISOLÉ, AUCUNE CLÉ ÉTRANGÈRE VERS "fr")
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'en' AND t.typname = 'Role') THEN
    CREATE TYPE "en"."Role" AS ENUM ('Etudiant', 'Administrateur', 'SuperAdministrateur');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'en' AND t.typname = 'TypeEpreuve') THEN
    CREATE TYPE "en"."TypeEpreuve" AS ENUM ('CC', 'SN', 'SR', 'TD', 'TP', 'Cours');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'en' AND t.typname = 'Semestre') THEN
    CREATE TYPE "en"."Semestre" AS ENUM ('Semestre_1', 'Semestre_2');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'en' AND t.typname = 'Statut') THEN
    CREATE TYPE "en"."Statut" AS ENUM ('En_attente', 'Publie', 'Refuse');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'en' AND t.typname = 'NotificationType') THEN
    CREATE TYPE "en"."NotificationType" AS ENUM ('info', 'success', 'warning', 'error');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "en"."users" (
  "id" TEXT NOT NULL,
  "nom" TEXT NOT NULL,
  "prenom" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "telephone" TEXT,
  "role" "en"."Role" NOT NULL DEFAULT 'Etudiant',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "en_users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "en_users_email_key" ON "en"."users"("email");
CREATE INDEX IF NOT EXISTS "en_users_email_idx" ON "en"."users"("email");

CREATE TABLE IF NOT EXISTS "en"."matieres" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "nom" TEXT NOT NULL,
  "semestre" "en"."Semestre" NOT NULL,
  "description" TEXT,
  CONSTRAINT "en_matieres_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "en_matieres_code_key" ON "en"."matieres"("code");

CREATE TABLE IF NOT EXISTS "en"."contributions" (
  "id" TEXT NOT NULL,
  "utilisateurId" TEXT NOT NULL,
  "utilisateurNom" TEXT NOT NULL,
  "utilisateurEmail" TEXT NOT NULL,
  "anneeAcademique" TEXT NOT NULL,
  "matiere" TEXT NOT NULL,
  "semestre" "en"."Semestre" NOT NULL,
  "typeEpreuve" "en"."TypeEpreuve" NOT NULL,
  "titre" TEXT,
  "commentaire" TEXT,
  "fichierUrl" TEXT NOT NULL,
  "fichierNom" TEXT NOT NULL,
  "statut" "en"."Statut" NOT NULL DEFAULT 'En_attente',
  "dateEnvoi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "en_contributions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "en_contributions_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "en"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "en_contributions_utilisateurId_statut_idx" ON "en"."contributions"("utilisateurId", "statut");

CREATE TABLE IF NOT EXISTS "en"."documents" (
  "id" TEXT NOT NULL,
  "titre" TEXT NOT NULL,
  "matiereId" TEXT NOT NULL,
  "semestre" "en"."Semestre" NOT NULL,
  "typeEpreuve" "en"."TypeEpreuve" NOT NULL,
  "anneeAcademique" TEXT NOT NULL,
  "fichierUrl" TEXT NOT NULL,
  "fichierNom" TEXT NOT NULL,
  "statut" "en"."Statut" NOT NULL DEFAULT 'Publie',
  "visible" BOOLEAN NOT NULL DEFAULT true,
  "datePublication" TIMESTAMP(3),
  "telechargementsCount" INTEGER NOT NULL DEFAULT 0,
  "contributionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "en_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "en_documents_matiereId_fkey" FOREIGN KEY ("matiereId") REFERENCES "en"."matieres"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "en_documents_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "en"."contributions"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "en_documents_contributionId_key" ON "en"."documents"("contributionId");
CREATE INDEX IF NOT EXISTS "en_documents_matiereId_typeEpreuve_semestre_idx" ON "en"."documents"("matiereId", "typeEpreuve", "semestre");
CREATE INDEX IF NOT EXISTS "en_documents_statut_anneeAcademique_idx" ON "en"."documents"("statut", "anneeAcademique");
CREATE INDEX IF NOT EXISTS "en_documents_visible_anneeAcademique_idx" ON "en"."documents"("visible", "anneeAcademique");
CREATE INDEX IF NOT EXISTS "en_documents_semestre_typeEpreuve_statut_idx" ON "en"."documents"("semestre", "typeEpreuve", "statut");
CREATE INDEX IF NOT EXISTS "en_documents_titre_idx" ON "en"."documents"("titre");

CREATE TABLE IF NOT EXISTS "en"."user_activities" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "userNom" TEXT NOT NULL,
  "userEmail" TEXT NOT NULL,
  "userRole" "en"."Role" NOT NULL,
  "actionType" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "targetId" TEXT,
  "targetTitle" TEXT,
  "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "en_user_activities_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "en_user_activities_userId_timestamp_idx" ON "en"."user_activities"("userId", "timestamp");

CREATE TABLE IF NOT EXISTS "en"."user_notifications" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "titre" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "type" "en"."NotificationType" NOT NULL DEFAULT 'info',
  "lue" BOOLEAN NOT NULL DEFAULT false,
  "linkTab" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "en_user_notifications_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "en_user_notifications_userId_lue_idx" ON "en"."user_notifications"("userId", "lue");

CREATE TABLE IF NOT EXISTS "en"."notification_receipts" (
  "userId" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "readAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "en_notification_receipts_pkey" PRIMARY KEY ("userId", "notificationId"),
  CONSTRAINT "en_notification_receipts_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "en"."user_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "en_notification_receipts_notificationId_idx" ON "en"."notification_receipts"("notificationId");

CREATE TABLE IF NOT EXISTS "en"."audit_logs" (
  "id" TEXT NOT NULL,
  "adminId" TEXT NOT NULL,
  "adminNom" TEXT NOT NULL,
  "adminEmail" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "targetId" TEXT,
  "targetName" TEXT,
  "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "en_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "en"."favoris" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "en_favoris_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "en_favoris_userId_fkey" FOREIGN KEY ("userId") REFERENCES "en"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "en_favoris_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "en"."documents"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "en_favoris_userId_documentId_key" ON "en"."favoris"("userId", "documentId");
CREATE INDEX IF NOT EXISTS "en_favoris_userId_idx" ON "en"."favoris"("userId");
CREATE INDEX IF NOT EXISTS "en_favoris_documentId_idx" ON "en"."favoris"("documentId");

COMMIT;
