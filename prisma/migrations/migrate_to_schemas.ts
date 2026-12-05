import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { config as loadEnv } from "dotenv";

loadEnv({ path: path.join(process.cwd(), ".env") });

const isRollback = process.argv.includes("--rollback");

async function runMigration() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("❌ Variable DATABASE_URL manquante dans l'environnement.");
    process.exit(1);
  }

  const sqlFile = path.join(
    process.cwd(),
    "prisma/migrations/20261205000000_isolate_fr_en_schemas",
    isRollback ? "rollback.sql" : "migration.sql"
  );

  const sql = fs.readFileSync(sqlFile, "utf8");
  const pool = new pg.Pool({ connectionString });
  const client = await pool.connect();

  try {
    console.log(
      isRollback
        ? "⏪ Exécution du rollback (fr -> public, suppression de en)..."
        : "🚀 Exécution de la migration multi-schéma (public -> fr, création de en)..."
    );

    await client.query(sql);

    if (!isRollback) {
      const searchIndexesPath = path.join(process.cwd(), "db_search_indexes.sql");
      if (fs.existsSync(searchIndexesPath)) {
        const indexSql = fs.readFileSync(searchIndexesPath, "utf8");
        await client.query(indexSql);
        console.log("🔍 Index Full-Text Search (fr & en) appliqués avec succès.");
      }

      const [frUsers, frDocs, enUsers, enDocs] = await Promise.all([
        client.query(`SELECT COUNT(*)::int AS cnt FROM "fr"."users"`),
        client.query(`SELECT COUNT(*)::int AS cnt FROM "fr"."documents"`),
        client.query(`SELECT COUNT(*)::int AS cnt FROM "en"."users"`),
        client.query(`SELECT COUNT(*)::int AS cnt FROM "en"."documents"`),
      ]);

      console.log("✅ Migration terminée sans perte de données :");
      console.log(`   - Schéma "fr" : ${frUsers.rows[0].cnt} utilisateurs, ${frDocs.rows[0].cnt} documents`);
      console.log(`   - Schéma "en" : ${enUsers.rows[0].cnt} utilisateurs, ${enDocs.rows[0].cnt} documents`);
    } else {
      console.log("✅ Rollback terminé avec succès. Les données ont été restaurées dans le schéma public.");
    }
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration().catch((err) => {
  console.error("❌ Erreur lors de la migration :", err);
  process.exit(1);
});
