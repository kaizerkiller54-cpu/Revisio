import path from "path";
import fs from "fs";

export function getSuperAdminMasterKey(): string {
  const value = readSuperAdminMasterKey();
  if (!value) {
    throw new Error(
      "SUPERADMIN_MASTER_KEY_FR non configurée. Définissez cette variable dans .env avant d'utiliser le bootstrap SuperAdmin FR."
    );
  }
  return value;
}

export function tryGetSuperAdminMasterKey(): string | null {
  return readSuperAdminMasterKey();
}

function readSuperAdminMasterKey(): string | null {
  const fromEnv = (process.env.SUPERADMIN_MASTER_KEY_FR || process.env.SUPERADMIN_MASTER_KEY)?.trim();
  if (fromEnv) return fromEnv;

  try {
    const configPath = path.join(process.cwd(), "superadmin.config.json");
    if (fs.existsSync(configPath)) {
      const data = fs.readFileSync(configPath, "utf-8");
      const parsed = JSON.parse(data);
      if (parsed.superadminMasterKeyFr || parsed.superadminMasterKey) {
        return String(parsed.superadminMasterKeyFr || parsed.superadminMasterKey).trim();
      }
    }
  } catch (err) {
    console.error("[FR] Erreur lors de la lecture de superadmin.config.json:", err);
  }

  return null;
}
