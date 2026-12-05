import path from "path";
import fs from "fs";

export function getSuperAdminMasterKey(): string {
  const value = readSuperAdminMasterKey();
  if (!value) {
    throw new Error(
      "SUPERADMIN_MASTER_KEY_EN is not configured. Define this variable in .env before using the Inge1 EN SuperAdmin bootstrap."
    );
  }
  return value;
}

export function tryGetSuperAdminMasterKey(): string | null {
  return readSuperAdminMasterKey();
}

function readSuperAdminMasterKey(): string | null {
  const fromEnv = process.env.SUPERADMIN_MASTER_KEY_EN?.trim();
  if (fromEnv) return fromEnv;

  try {
    const configPath = path.join(process.cwd(), "superadmin.config.json");
    if (fs.existsSync(configPath)) {
      const data = fs.readFileSync(configPath, "utf-8");
      const parsed = JSON.parse(data);
      if (parsed.superadminMasterKeyEn) {
        return String(parsed.superadminMasterKeyEn).trim();
      }
    }
  } catch (err) {
    console.error("[EN] Error reading superadmin.config.json:", err);
  }

  return null;
}
