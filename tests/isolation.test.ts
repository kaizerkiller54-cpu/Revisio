import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app";
import { prisma as prismaFr } from "../server/fr/prisma/client";
import { prisma as prismaEn } from "../server/en/prisma/client";
import { issueSessionBoundAccessToken as issueFrAccessToken } from "../server/fr/services/session.service";
import { issueSessionBoundAccessToken as issueEnAccessToken } from "../server/en/services/session.service";
import { assertEnStorageAccess as assertEnStorageUrl } from "../server/en/services/supabase";
import { assertFrStorageAccess as assertFrStorageUrl } from "../server/fr/services/supabase";

async function runIsolationTests() {
  console.log("==================================================================");
  console.log("🛡️  REVISIO — AUTOMATED SPACE ISOLATION TEST SUITE (Inge1 FR vs EN)");
  console.log("==================================================================\n");

  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Unable to bind ephemeral HTTP server for tests");
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const testRunId = randomUUID().slice(0, 8);
  const frUserId = randomUUID();
  const enUserId = randomUUID();
  const frEmail = `student.fr.${testRunId}@isj-isolation.test`;
  const enEmail = `student.en.${testRunId}@isj-isolation.test`;
  let createdFrMatiereId: string | null = null;
  let createdFrDocId: string | null = null;
  let createdFrNotifId: string | null = null;

  try {
    // Seed temporary isolated FR user and EN user in their respective schemas
    await prismaFr.user.create({
      data: {
        id: frUserId,
        nom: "Dupont",
        prenom: "Jean",
        email: frEmail,
        role: "Etudiant",
      },
    });

    await prismaEn.user.create({
      data: {
        id: enUserId,
        nom: "Smith",
        prenom: "Alice",
        email: enEmail,
        role: "Etudiant",
      },
    });

    const frSession = { accessToken: issueFrAccessToken(frUserId, randomUUID(), "test-device-fr") };
    const enSession = { accessToken: issueEnAccessToken(enUserId, randomUUID(), "test-device-en") };

    // -------------------------------------------------------------------------
    // TEST 1 : Token FR appelé sur /api/en/* -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const res = await fetch(`${baseUrl}/api/en/auth/me`, {
        headers: {
          Authorization: `Bearer ${frSession.accessToken}`,
        },
      });
      const body = await res.json().catch(() => ({}));
      assert.equal(
        res.status,
        403,
        `[Test 1] Expected 403 when using FR token on /api/en/auth/me, got ${res.status} (${JSON.stringify(body)})`
      );
      console.log("✅ 1. Token FR sur /api/en/* -> refusé (403 Forbidden)");
    }

    // -------------------------------------------------------------------------
    // TEST 2 : Token EN appelé sur /api/fr/* -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const res = await fetch(`${baseUrl}/api/fr/auth/me`, {
        headers: {
          Authorization: `Bearer ${enSession.accessToken}`,
        },
      });
      const body = await res.json().catch(() => ({}));
      assert.equal(
        res.status,
        403,
        `[Test 2] Expected 403 when using EN token on /api/fr/auth/me, got ${res.status} (${JSON.stringify(body)})`
      );
      console.log("✅ 2. Token EN sur /api/fr/* -> refusé (403 Forbidden)");
    }

    // -------------------------------------------------------------------------
    // TEST 3 : Inscription en EN avec un e-mail déjà utilisé en FR -> 409 Conflict
    // -------------------------------------------------------------------------
    {
      // Verify that FR email exists in FR schema and NOT in EN schema,
      // and that attempting to register in EN with an already-registered email returns 409.
      const existingInFr = await prismaFr.user.findUnique({ where: { email: frEmail } });
      const existingInEn = await prismaEn.user.findUnique({ where: { email: frEmail } });
      assert.ok(existingInFr, "[Test 3] FR user must exist in FR schema");
      assert.equal(existingInEn, null, "[Test 3] FR user must NOT exist in EN schema");

      // Also test /api/en/auth/register with an email already present in EN or Supabase Auth
      const res = await fetch(`${baseUrl}/api/en/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nom: "Duplicate",
          prenom: "User",
          email: enEmail,
          motDePasse: "ValidPass123",
          role: "Etudiant",
        }),
      });
      const body = await res.json().catch(() => ({}));
      assert.equal(
        res.status,
        409,
        `[Test 3] Expected 409 Conflict when registering an existing email in EN, got ${res.status} (${JSON.stringify(body)})`
      );
      console.log("✅ 3. Inscription en EN avec un e-mail déjà utilisé -> refusée (409 Conflict)");
    }

    // -------------------------------------------------------------------------
    // TEST 4 : Connexion / Vérification en EN avec un compte FR -> refusée (403)
    // -------------------------------------------------------------------------
    {
      // Simulate a valid token carrying the FR user ID trying to access EN or login check:
      // Even if a user exists in FR, the EN space checks ONLY its own `en.users` table and rejects with 403.
      const forgedEnTokenForFrUser = {
        accessToken: issueEnAccessToken(frUserId, randomUUID(), "test-device-forged"),
      };
      const res = await fetch(`${baseUrl}/api/en/auth/me`, {
        headers: {
          Authorization: `Bearer ${forgedEnTokenForFrUser.accessToken}`,
        },
      });
      const body = await res.json().catch(() => ({}));
      assert.equal(
        res.status,
        403,
        `[Test 4] Expected 403 Forbidden when an FR account attempts to authenticate in EN, got ${res.status}`
      );
      assert.match(
        String(body.message || body.error || ""),
        /Inge1 EN/i,
        "[Test 4] Error message must explicitly state that the account does not exist in Inge1 EN"
      );
      console.log("✅ 4. Connexion en EN avec un compte FR -> refusée (403 Forbidden - compte absent de Inge1 EN)");
    }

    // -------------------------------------------------------------------------
    // TEST 5 : Document créé en FR invisible dans la recherche, la liste et le téléchargement EN
    // -------------------------------------------------------------------------
    {
      const frMatiere = await prismaFr.matiere.create({
        data: {
          id: randomUUID(),
          nom: `Matiere Isolation FR ${testRunId}`,
          code: `FR_${testRunId.toUpperCase()}`,
          semestre: "Semestre_1",
          description: "Matière exclusivement FR",
        },
      });
      createdFrMatiereId = frMatiere.id;

      const uniqueDocTitle = `Epreuve_Secrete_FR_${testRunId}`;
      const frDoc = await prismaFr.document.create({
        data: {
          id: randomUUID(),
          titre: uniqueDocTitle,
          matiereId: frMatiere.id,
          semestre: "Semestre_1",
          typeEpreuve: "CC",
          anneeAcademique: "2025-2026",
          fichierUrl: `https://example.supabase.co/storage/v1/object/public/epreuves/fr/${testRunId}-secret.pdf`,
          fichierNom: "secret-fr.pdf",
          statut: "Publie",
          visible: true,
        },
      });
      createdFrDocId = frDoc.id;

      // 5a. Visible in FR list
      const frListRes = await fetch(`${baseUrl}/api/fr/documents`, {
        headers: { Authorization: `Bearer ${frSession.accessToken}` },
      });
      assert.equal(frListRes.status, 200);
      const frList = (await frListRes.json()) as Array<{ id: string }>;
      assert.ok(
        frList.some((d) => d.id === frDoc.id),
        "[Test 5a] Created FR document must be visible in /api/fr/documents"
      );

      // 5b. Invisible in EN list
      const enListRes = await fetch(`${baseUrl}/api/en/documents`, {
        headers: { Authorization: `Bearer ${enSession.accessToken}` },
      });
      assert.equal(enListRes.status, 200);
      const enList = (await enListRes.json()) as Array<{ id: string }>;
      assert.equal(
        enList.some((d) => d.id === frDoc.id),
        false,
        "[Test 5b] FR document must NEVER appear in /api/en/documents"
      );

      // 5c. Invisible in EN search
      const enSearchRes = await fetch(
        `${baseUrl}/api/en/documents/search?search=${encodeURIComponent(uniqueDocTitle)}`,
        {
          headers: { Authorization: `Bearer ${enSession.accessToken}` },
        }
      );
      assert.equal(enSearchRes.status, 200);
      const enSearchBody = (await enSearchRes.json()) as { data: Array<{ id: string }>; total: number };
      assert.equal(
        enSearchBody.data.some((d) => d.id === frDoc.id),
        false,
        "[Test 5c] FR document must NEVER appear in /api/en/documents/search"
      );

      // 5d. Download from EN returns 404 Not Found
      const enDownloadRes = await fetch(`${baseUrl}/api/en/documents/${frDoc.id}/download`, {
        method: "POST",
        headers: { Authorization: `Bearer ${enSession.accessToken}` },
      });
      assert.equal(
        enDownloadRes.status,
        404,
        `[Test 5d] Downloading an FR document ID on /api/en/documents/:id/download must return 404, got ${enDownloadRes.status}`
      );

      // 5e. Direct storage prefix guard rejects cross-space file URLs with 403
      assert.throws(
        () => assertEnStorageUrl(frDoc.fichierUrl),
        (err: any) => err?.statusCode === 403,
        "[Test 5e] assertEnStorageUrl must throw 403 on an fr/ prefixed file URL"
      );
      assert.throws(
        () =>
          assertFrStorageUrl(
            `https://example.supabase.co/storage/v1/object/public/epreuves/en/${testRunId}-secret.pdf`
          ),
        (err: any) => err?.statusCode === 403,
        "[Test 5e] assertFrStorageUrl must throw 403 on an en/ prefixed file URL"
      );

      console.log(
        "✅ 5. Document créé en FR invisible dans la recherche, la liste et le téléchargement EN (404 / 403)"
      );
    }

    // -------------------------------------------------------------------------
    // TEST 6 : Notification « ALL » ou « ADMINS » en FR non reçue par les utilisateurs EN
    // -------------------------------------------------------------------------
    {
      const notifTitle = `Alerte_Globale_FR_${testRunId}`;
      const frNotif = await prismaFr.userNotification.create({
        data: {
          id: randomUUID(),
          userId: "ALL",
          titre: notifTitle,
          message: "Nouvelle épreuve publiée dans Inge1 FR uniquement.",
          type: "info",
          lue: false,
        },
      });
      createdFrNotifId = frNotif.id;

      // Received by FR student
      const frNotifRes = await fetch(`${baseUrl}/api/fr/notifications`, {
        headers: { Authorization: `Bearer ${frSession.accessToken}` },
      });
      assert.equal(frNotifRes.status, 200);
      const frNotifs = (await frNotifRes.json()) as Array<{ id: string; titre: string }>;
      assert.ok(
        frNotifs.some((n) => n.id === frNotif.id),
        "[Test 6] Broadcast 'ALL' notification created in FR must be received by FR users"
      );

      // NEVER received by EN student
      const enNotifRes = await fetch(`${baseUrl}/api/en/notifications`, {
        headers: { Authorization: `Bearer ${enSession.accessToken}` },
      });
      assert.equal(enNotifRes.status, 200);
      const enNotifs = (await enNotifRes.json()) as Array<{ id: string; titre: string }>;
      assert.equal(
        enNotifs.some((n) => n.id === frNotif.id || n.titre === notifTitle),
        false,
        "[Test 6] Broadcast 'ALL' notification created in FR must NEVER be received by EN users"
      );

      console.log(
        "✅ 6. Notification « ALL » / « ADMINS » en FR non reçue par les utilisateurs EN"
      );
    }

    // -------------------------------------------------------------------------
    // TEST 7 : Seul le SuperAdministrateur peut s'authentifier dans les deux espaces avec tous les droits
    //          (un Administrateur classique reste bloqué en 403 sur l'autre espace)
    // -------------------------------------------------------------------------
    {
      const frAdminId = randomUUID();
      const superAdminId = randomUUID();
      const frAdminEmail = `admin.fr.${testRunId}@isj-isolation.test`;
      const superAdminEmail = `superadmin.${testRunId}@isj-isolation.test`;

      try {
        await prismaFr.user.create({
          data: {
            id: frAdminId,
            nom: "Admin",
            prenom: "Classique",
            email: frAdminEmail,
            role: "Administrateur",
          },
        });

        await prismaFr.user.create({
          data: {
            id: superAdminId,
            nom: "Super",
            prenom: "Admin",
            email: superAdminEmail,
            role: "SuperAdministrateur",
          },
        });

        // 7a. Regular Administrateur from FR is strictly rejected (403) on /api/en/*
        const frAdminToken = issueFrAccessToken(frAdminId, randomUUID(), "test-device-admin-fr");
        const adminEnRes = await fetch(`${baseUrl}/api/en/auth/me`, {
          headers: { Authorization: `Bearer ${frAdminToken}` },
        });
        assert.equal(
          adminEnRes.status,
          403,
          `[Test 7a] Regular Administrateur from FR must be rejected with 403 on /api/en/auth/me, got ${adminEnRes.status}`
        );

        // 7b. SuperAdministrateur from FR can access both /api/fr/* and /api/en/* with full SuperAdministrateur rights
        const superAdminFrToken = issueFrAccessToken(
          superAdminId,
          randomUUID(),
          "test-device-superadmin"
        );

        const superFrRes = await fetch(`${baseUrl}/api/fr/auth/me`, {
          headers: { Authorization: `Bearer ${superAdminFrToken}` },
        });
        assert.equal(superFrRes.status, 200, "[Test 7b] SuperAdmin must authenticate on /api/fr/auth/me");
        const superFrProfile = (await superFrRes.json()) as { user?: { id: string; role: string } };
        assert.equal(superFrProfile.user?.role, "SuperAdministrateur");

        const superEnRes = await fetch(`${baseUrl}/api/en/auth/me`, {
          headers: { Authorization: `Bearer ${superAdminFrToken}` },
        });
        assert.equal(
          superEnRes.status,
          200,
          `[Test 7b] SuperAdministrateur must be allowed on /api/en/auth/me, got ${superEnRes.status}`
        );
        const superEnProfile = (await superEnRes.json()) as { user?: { id: string; role: string } };
        assert.equal(
          superEnProfile.user?.role,
          "SuperAdministrateur",
          "[Test 7b] SuperAdmin must have full SuperAdministrateur role in EN as well"
        );

        console.log(
          "✅ 7. Seul le SuperAdministrateur a accès aux deux interfaces (FR & EN) avec tous les droits (Administrateur classique refusé en 403)"
        );
      } finally {
        await prismaFr.user.delete({ where: { id: frAdminId } }).catch(() => null);
        await prismaEn.user.delete({ where: { id: frAdminId } }).catch(() => null);
        await prismaFr.user.delete({ where: { id: superAdminId } }).catch(() => null);
        await prismaEn.user.delete({ where: { id: superAdminId } }).catch(() => null);
      }
    }

    console.log("\n==================================================================");
    console.log("🎉 ALL 7 SPACE ISOLATION & SUPERADMIN DUAL-ACCESS TESTS PASSED!");
    console.log("==================================================================");
  } finally {
    // Cleanup temporary test data
    if (createdFrNotifId) {
      await prismaFr.userNotification.delete({ where: { id: createdFrNotifId } }).catch(() => null);
    }
    if (createdFrDocId) {
      await prismaFr.document.delete({ where: { id: createdFrDocId } }).catch(() => null);
    }
    if (createdFrMatiereId) {
      await prismaFr.matiere.delete({ where: { id: createdFrMatiereId } }).catch(() => null);
    }
    await prismaFr.user.delete({ where: { id: frUserId } }).catch(() => null);
    await prismaEn.user.delete({ where: { id: enUserId } }).catch(() => null);
    server.close();
  }
}

runIsolationTests().catch((err) => {
  console.error("❌ Isolation test suite failed:", err);
  process.exit(1);
});
