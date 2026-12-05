import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { env, useSupabaseDatabase } from "../config/env";
import { supabaseAdmin } from "../services/supabase";

/**
 * Tableau unique des 16 matières d'Inge1 anglophone (Inge1 EN) utilisées pour l'auto-initialisation
 * et le script de seed `server/en/prisma/seed.ts`.
 */
export const INGE1_EN_DEFAULT_SUBJECTS = [
  {
    id: "en-subj-comm101",
    nom: "Communication Skills",
    code: "COMM101",
    semestre: "Semestre_1" as const,
    description: "Written and oral communication techniques, executive summaries, and professional engineering presentations.",
  },
  {
    id: "en-subj-math101",
    nom: "Linear Algebra",
    code: "MATH101",
    semestre: "Semestre_1" as const,
    description: "Vector spaces, matrices, linear transformations, determinants, eigenvalues, and systems of linear equations.",
  },
  {
    id: "en-subj-math102",
    nom: "Mathematical Analysis 1",
    code: "MATH102",
    semestre: "Semestre_1" as const,
    description: "Numerical sequences, differentiation, Taylor expansions, integral calculus, and real function analysis.",
  },
  {
    id: "en-subj-phys101",
    nom: "Electrokinetics",
    code: "PHYS101",
    semestre: "Semestre_1" as const,
    description: "Electrical circuits, Kirchhoff's laws, network theorems, transient and sinusoidal AC steady-state regimes.",
  },
  {
    id: "en-subj-lang101",
    nom: "Technical English 1",
    code: "LANG101",
    semestre: "Semestre_1" as const,
    description: "Scientific and technical English I, grammar, reading comprehension, and core engineering terminology.",
  },
  {
    id: "en-subj-phys102",
    nom: "Physical Measurements & Metrology",
    code: "PHYS102",
    semestre: "Semestre_1" as const,
    description: "Uncertainty calculations, metrology, laboratory instrumentation, and experimental physics practicals.",
  },
  {
    id: "en-subj-phys103",
    nom: "Classical Mechanics",
    code: "PHYS103",
    semestre: "Semestre_1" as const,
    description: "Particle and rigid-body mechanics, kinematics, dynamics, work, energy conservation, and statics.",
  },
  {
    id: "en-subj-mtrk101",
    nom: "Mechatronics",
    code: "MTRK101",
    semestre: "Semestre_1" as const,
    description: "Integrated mechatronic systems, sensors, actuators, pre-actuators, and industrial automation fundamentals.",
  },
  {
    id: "en-subj-hum201",
    nom: "Engineering Ethics & Human Reflection",
    code: "HUM201",
    semestre: "Semestre_2" as const,
    description: "Engineering ethics, critical thinking, corporate social responsibility, and personal leadership development.",
  },
  {
    id: "en-subj-math201",
    nom: "Euclidean & Analytic Geometry",
    code: "MATH201",
    semestre: "Semestre_2" as const,
    description: "Euclidean geometry in 3D space, cross products, parametric curves, and differential geometry of surfaces.",
  },
  {
    id: "en-subj-math202",
    nom: "Mathematical Analysis 2",
    code: "MATH202",
    semestre: "Semestre_2" as const,
    description: "Infinite series, Fourier series, multivariable integrals, and ordinary differential equations.",
  },
  {
    id: "en-subj-phys201",
    nom: "Electrostatics & Magnetostatics",
    code: "PHYS201",
    semestre: "Semestre_2" as const,
    description: "Electrostatic fields and potentials, Gauss's law, magnetic fields, Ampère's law, and electromagnetic induction.",
  },
  {
    id: "en-subj-lang202",
    nom: "Technical English 2",
    code: "LANG202",
    semestre: "Semestre_2" as const,
    description: "Scientific and technical English II, public speaking, technical presentations, and engineering report writing.",
  },
  {
    id: "en-subj-chim201",
    nom: "General Chemistry",
    code: "CHIM201",
    semestre: "Semestre_2" as const,
    description: "Atomic structure, chemical bonding, chemical thermodynamics, equilibria, and reaction kinetics.",
  },
  {
    id: "en-subj-info201",
    nom: "Algorithmics & Data Structures",
    code: "INFO201",
    semestre: "Semestre_2" as const,
    description: "Design of algorithms, fundamental data structures, sorting, searching, recursion, and complexity analysis.",
  },
  {
    id: "en-subj-info202",
    nom: "Digital Tools & Software Foundations (IDFOT)",
    code: "INFO202",
    semestre: "Semestre_2" as const,
    description: "Introduction to software development workflows, technological tools, and digital engineering environments.",
  },
];

const MODEL_TO_TABLE: Record<string, string> = {
  user: "users",
  matiere: "matieres",
  document: "documents",
  contribution: "contributions",
  userActivity: "user_activities",
  userNotification: "user_notifications",
  notificationReceipt: "notification_receipts",
  auditLog: "audit_logs",
  favori: "favoris",
};

const DATE_FIELDS = new Set([
  "createdAt",
  "updatedAt",
  "datePublication",
  "dateEnvoi",
  "timestamp",
  "date",
  "readAt",
  "deletedAt",
]);

function normalizeRow(model: string, row: any): any {
  if (!row || typeof row !== "object") return row;
  const out: any = { ...row };
  for (const [k, v] of Object.entries(out)) {
    if (DATE_FIELDS.has(k) && typeof v === "string") {
      out[k] = new Date(v);
    }
  }
  if (model === "document" && out.visible === undefined) {
    out.visible = true;
  }
  return out;
}

function assertNoCrossSchemaSql(sql: string) {
  if (/\b"?fr"?\s*\./i.test(sql)) {
    throw new Error("SECURITY_VIOLATION: The EN Prisma client is strictly forbidden from querying the FR schema.");
  }
}

interface EnDatabaseSnapshot {
  users: any[];
  matieres: any[];
  documents: any[];
  contributions: any[];
  user_activities: any[];
  user_notifications: any[];
  notification_receipts: any[];
  audit_logs: any[];
  favoris: any[];
}

const EN_STORE_FILE = path.join(process.cwd(), ".data", "en_schema_db.json");
const EN_REMOTE_STORAGE_PATH = "en/.system/en_schema_db.json";
const STORAGE_BUCKET = "documents";

function createDefaultEnSnapshot(): EnDatabaseSnapshot {
  return {
    users: [],
    matieres: INGE1_EN_DEFAULT_SUBJECTS.map((m) => ({ ...m })),
    documents: [],
    contributions: [],
    user_activities: [],
    user_notifications: [],
    notification_receipts: [],
    audit_logs: [],
    favoris: [],
  };
}

function loadLocalEnSnapshot(): EnDatabaseSnapshot {
  try {
    if (fs.existsSync(EN_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(EN_STORE_FILE, "utf8")) as Partial<EnDatabaseSnapshot>;
      const matieres =
        Array.isArray(parsed.matieres) && parsed.matieres.length > 0
          ? parsed.matieres
          : INGE1_EN_DEFAULT_SUBJECTS.map((m) => ({ ...m }));
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        matieres,
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        contributions: Array.isArray(parsed.contributions) ? parsed.contributions : [],
        user_activities: Array.isArray(parsed.user_activities) ? parsed.user_activities : [],
        user_notifications: Array.isArray(parsed.user_notifications) ? parsed.user_notifications : [],
        notification_receipts: Array.isArray(parsed.notification_receipts) ? parsed.notification_receipts : [],
        audit_logs: Array.isArray(parsed.audit_logs) ? parsed.audit_logs : [],
        favoris: Array.isArray(parsed.favoris) ? parsed.favoris : [],
      };
    }
  } catch {
    // ignore and create fresh snapshot
  }
  const initial = createDefaultEnSnapshot();
  saveLocalEnSnapshot(initial);
  return initial;
}

function saveLocalEnSnapshot(snapshot: EnDatabaseSnapshot): void {
  try {
    const dir = path.dirname(EN_STORE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(EN_STORE_FILE, JSON.stringify(snapshot, null, 2), "utf8");
  } catch {
    // ignore on read-only serverless fs
  }
}

function createIsolatedEnPrisma(): PrismaClient {
  let snapshot: EnDatabaseSnapshot = loadLocalEnSnapshot();
  let remoteLoaded = false;
  let useEnPostgrestSchema: boolean | null = null;

  async function ensureInitialized(): Promise<void> {
    if (useEnPostgrestSchema === null) {
      try {
        const probe = await (supabaseAdmin as any).schema("en").from("matieres").select("*").limit(1);
        useEnPostgrestSchema = !probe.error;
        if (useEnPostgrestSchema && (!probe.data || probe.data.length === 0)) {
          await (supabaseAdmin as any).schema("en").from("matieres").upsert(INGE1_EN_DEFAULT_SUBJECTS);
        }
      } catch {
        useEnPostgrestSchema = false;
      }
    }

    if (!useEnPostgrestSchema && !remoteLoaded) {
      remoteLoaded = true;
      try {
        const { data, error } = await supabaseAdmin.storage.from(STORAGE_BUCKET).download(EN_REMOTE_STORAGE_PATH);
        if (!error && data) {
          const text = await data.text();
          const remote = JSON.parse(text) as Partial<EnDatabaseSnapshot>;
          if (remote && typeof remote === "object") {
            // Merge local changes with remote snapshot safely
            const mergeById = (localArr: any[], remoteArr: any[] = [], key = "id") => {
              const map = new Map<string, any>();
              for (const item of remoteArr) {
                const k = key === "composite_receipt" ? `${item.userId}:${item.notificationId}` : item[key];
                if (k) map.set(k, item);
              }
              for (const item of localArr) {
                const k = key === "composite_receipt" ? `${item.userId}:${item.notificationId}` : item[key];
                if (k) map.set(k, item);
              }
              return Array.from(map.values());
            };
            snapshot = {
              users: mergeById(snapshot.users, remote.users),
              matieres:
                Array.isArray(remote.matieres) && remote.matieres.length > 0
                  ? mergeById(snapshot.matieres, remote.matieres)
                  : snapshot.matieres,
              documents: mergeById(snapshot.documents, remote.documents),
              contributions: mergeById(snapshot.contributions, remote.contributions),
              user_activities: mergeById(snapshot.user_activities, remote.user_activities),
              user_notifications: mergeById(snapshot.user_notifications, remote.user_notifications),
              notification_receipts: mergeById(
                snapshot.notification_receipts,
                remote.notification_receipts,
                "composite_receipt"
              ),
              audit_logs: mergeById(snapshot.audit_logs, remote.audit_logs),
              favoris: mergeById(snapshot.favoris, remote.favoris),
            };
            saveLocalEnSnapshot(snapshot);
          }
        }
      } catch {
        // ignore if remote object does not exist yet
      }
    }
  }

  async function persistSnapshot(): Promise<void> {
    saveLocalEnSnapshot(snapshot);
    if (!useEnPostgrestSchema) {
      try {
        const buffer = Buffer.from(JSON.stringify(snapshot), "utf8");
        await supabaseAdmin.storage.from(STORAGE_BUCKET).upload(EN_REMOTE_STORAGE_PATH, buffer, {
          contentType: "application/json",
          upsert: true,
        });
      } catch {
        // ignore storage errors in offline/local tests
      }
    }
  }

  async function fetchTable(model: string): Promise<any[]> {
    await ensureInitialized();
    const table = MODEL_TO_TABLE[model] as keyof EnDatabaseSnapshot;
    if (!table) return [];

    if (useEnPostgrestSchema) {
      const { data, error } = await (supabaseAdmin as any).schema("en").from(table).select("*");
      if (!error && Array.isArray(data)) {
        return data.map((r) => normalizeRow(model, r));
      }
    }

    const rows = snapshot[table] ?? [];
    return rows.map((r) => normalizeRow(model, r));
  }

  const toComparableValue = (v: any): number | string => {
    if (v instanceof Date) return v.getTime();
    if (typeof v === "string") {
      const parsed = Date.parse(v);
      if (!Number.isNaN(parsed) && /^\d{4}-\d{2}-\d{2}/.test(v)) return parsed;
    }
    return v;
  };

  const matchesCondition = (val: any, cond: any, item: any, key: string, matieresMap: Map<string, any>): boolean => {
    if (cond === undefined) return true;
    if (cond === null || typeof cond !== "object" || cond instanceof Date) {
      if (cond instanceof Date && val instanceof Date) return val.getTime() === cond.getTime();
      if (key === "email" && typeof val === "string" && typeof cond === "string") {
        return val.trim().toLowerCase() === cond.trim().toLowerCase();
      }
      return val === cond;
    }
    if ("equals" in cond) {
      if (cond.mode === "insensitive" && typeof val === "string" && typeof cond.equals === "string") {
        return val.toLowerCase() === cond.equals.toLowerCase();
      }
      return val === cond.equals;
    }
    if ("contains" in cond) {
      if (typeof val !== "string") return false;
      const target = String(cond.contains);
      return cond.mode === "insensitive"
        ? val.toLowerCase().includes(target.toLowerCase())
        : val.includes(target);
    }
    if ("in" in cond && Array.isArray(cond.in)) {
      const inMatch = cond.in.includes(val);
      if ("not" in cond) return inMatch && val !== cond.not;
      return inMatch;
    }
    if ("gte" in cond || "gt" in cond || "lte" in cond || "lt" in cond) {
      if (val === null || val === undefined) return false;
      const actual = toComparableValue(val);
      if ("gte" in cond && cond.gte !== undefined && actual < toComparableValue(cond.gte)) return false;
      if ("gt" in cond && cond.gt !== undefined && actual <= toComparableValue(cond.gt)) return false;
      if ("lte" in cond && cond.lte !== undefined && actual > toComparableValue(cond.lte)) return false;
      if ("lt" in cond && cond.lt !== undefined && actual >= toComparableValue(cond.lt)) return false;
      return true;
    }
    if ("not" in cond) {
      return val !== cond.not;
    }
    if (key === "matiere") {
      const m = matieresMap.get(item.matiereId);
      if (!m) return false;
      return matchesWhere(m, cond, matieresMap);
    }
    return true;
  };

  const matchesWhere = (item: any, where: any, matieresMap: Map<string, any>): boolean => {
    if (!where) return true;
    for (const [key, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (key === "OR" && Array.isArray(cond)) {
        if (!cond.some((sub) => matchesWhere(item, sub, matieresMap))) return false;
        continue;
      }
      if (key === "AND" && Array.isArray(cond)) {
        if (!cond.every((sub) => matchesWhere(item, sub, matieresMap))) return false;
        continue;
      }
      if (key === "userId_notificationId" && typeof cond === "object" && cond !== null) {
        const c = cond as { userId: string; notificationId: string };
        if (item.userId !== c.userId || item.notificationId !== c.notificationId) return false;
        continue;
      }
      if (key === "userId_documentId" && typeof cond === "object" && cond !== null) {
        const c = cond as { userId: string; documentId: string };
        if (item.userId !== c.userId || item.documentId !== c.documentId) return false;
        continue;
      }
      if (!matchesCondition(item[key], cond, item, key, matieresMap)) return false;
    }
    return true;
  };

  const sortRows = (rows: any[], orderBy?: any): any[] => {
    if (!orderBy) return rows;
    const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
    return [...rows].sort((a, b) => {
      for (const ord of orders) {
        const [field, dir] = Object.entries(ord)[0] as [string, "asc" | "desc"];
        const va = a[field] instanceof Date ? a[field].getTime() : a[field];
        const vb = b[field] instanceof Date ? b[field].getTime() : b[field];
        if (va === vb) continue;
        const cmp = va > vb ? 1 : -1;
        return dir === "desc" ? -cmp : cmp;
      }
      return 0;
    });
  };

  async function resolveRelations(model: string, rows: any[], include?: any): Promise<any[]> {
    if (!rows.length) return rows;
    if (model === "document") {
      const matieres = await fetchTable("matiere");
      const matMap = new Map(matieres.map((m) => [m.id, m]));
      return rows.map((r) => ({
        ...r,
        matiere: matMap.get(r.matiereId) ?? r.matiere,
      }));
    }
    if (model === "contribution" && include?.document) {
      const docs = await fetchTable("document");
      const docByContrib = new Map(docs.filter((d) => d.contributionId).map((d) => [d.contributionId, d]));
      return rows.map((r) => ({
        ...r,
        document: docByContrib.get(r.id) ?? null,
      }));
    }
    return rows;
  }

  async function getMatieresMap(model: string, where?: any): Promise<Map<string, any>> {
    if (model === "document" && where && (where.matiere || where.OR || where.AND)) {
      const matieres = await fetchTable("matiere");
      return new Map(matieres.map((m) => [m.id, m]));
    }
    return new Map();
  }

  const makeDelegate = (model: string) => {
    const table = MODEL_TO_TABLE[model] as keyof EnDatabaseSnapshot;
    return {
      findMany: async (args?: any) => {
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        let list = store.filter((item) => matchesWhere(item, args?.where, matMap));
        list = sortRows(list, args?.orderBy);
        if (typeof args?.skip === "number") list = list.slice(args.skip);
        if (typeof args?.take === "number") list = list.slice(0, args.take);
        return resolveRelations(model, list, args?.include);
      },
      findFirst: async (args?: any) => {
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        const list = sortRows(
          store.filter((item) => matchesWhere(item, args?.where, matMap)),
          args?.orderBy
        );
        if (!list[0]) return null;
        const [withRel] = await resolveRelations(model, [list[0]], args?.include);
        return withRel;
      },
      findUnique: async (args?: any) => {
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        const item = store.find((x) => matchesWhere(x, args?.where, matMap));
        if (!item) return null;
        const [withRel] = await resolveRelations(model, [item], args?.include);
        return withRel;
      },
      count: async (args?: any) => {
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        return store.filter((item) => matchesWhere(item, args?.where, matMap)).length;
      },
      groupBy: async (args?: any) => {
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        const filtered = store.filter((item) => matchesWhere(item, args?.where, matMap));
        const byField = Array.isArray(args?.by) ? args.by[0] : args?.by;
        const groups = new Map<any, number>();
        for (const item of filtered) {
          const key = item[byField];
          groups.set(key, (groups.get(key) ?? 0) + 1);
        }
        return Array.from(groups.entries()).map(([key, cnt]) => ({
          [byField]: key,
          _count: { _all: cnt },
        }));
      },
      create: async (args: any) => {
        await ensureInitialized();
        const ts = new Date();
        const record: any = {
          id: model === "notificationReceipt" ? undefined : args.data?.id ?? randomUUID(),
          ...args.data,
        };
        if (model === "user") {
          record.role = record.role ?? "Etudiant";
          record.telephone = record.telephone ?? null;
          record.createdAt = record.createdAt ?? ts;
          record.updatedAt = record.updatedAt ?? ts;
        } else if (model === "document") {
          record.statut = record.statut ?? "Publie";
          record.visible = record.visible ?? true;
          record.telechargementsCount = record.telechargementsCount ?? 0;
          record.createdAt = record.createdAt ?? ts;
          record.updatedAt = record.updatedAt ?? ts;
        } else if (model === "contribution") {
          record.statut = record.statut ?? "En_attente";
          record.dateEnvoi = record.dateEnvoi ?? ts;
        } else if (model === "userActivity") {
          record.timestamp = record.timestamp ?? ts;
        } else if (model === "userNotification") {
          record.type = record.type ?? "info";
          record.lue = record.lue ?? false;
          record.createdAt = record.createdAt ?? ts;
        } else if (model === "auditLog") {
          record.date = record.date ?? ts;
        } else if (model === "favori") {
          record.createdAt = record.createdAt ?? ts;
        }

        if (useEnPostgrestSchema) {
          const { data, error } = await (supabaseAdmin as any).schema("en").from(table).insert(record).select("*").single();
          if (error) throw new Error(`[EN] Error inserting into ${table}: ${error.message}`);
          const [res] = await resolveRelations(model, [normalizeRow(model, data ?? record)], args?.include);
          return res;
        }

        snapshot[table].push(record);
        await persistSnapshot();
        const [res] = await resolveRelations(model, [normalizeRow(model, record)], args?.include);
        return res;
      },
      update: async (args: any) => {
        await ensureInitialized();
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        const current = store.find((x) => matchesWhere(x, args?.where, matMap));
        if (!current) throw new Error(`[EN] ${model} not found.`);

        const updates: Record<string, any> = {};
        for (const [k, v] of Object.entries(args.data ?? {})) {
          if (v && typeof v === "object" && "increment" in (v as any)) {
            updates[k] = (Number(current[k]) || 0) + Number((v as any).increment);
          } else if (v !== undefined) {
            updates[k] = v;
          }
        }
        if ("updatedAt" in current) {
          updates.updatedAt = new Date();
        }

        const updatedRecord = { ...current, ...updates };
        if (useEnPostgrestSchema) {
          await (supabaseAdmin as any).schema("en").from(table).update(updates).eq("id", current.id);
        } else {
          snapshot[table] = snapshot[table].map((item) => (item.id === current.id ? updatedRecord : item));
          await persistSnapshot();
        }
        const [res] = await resolveRelations(model, [normalizeRow(model, updatedRecord)], args?.include);
        return res;
      },
      updateMany: async (args: any) => {
        await ensureInitialized();
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        const targets = store.filter((x) => matchesWhere(x, args?.where, matMap));
        if (!targets.length) return { count: 0 };

        const targetIds = new Set(targets.map((t) => t.id));
        if (useEnPostgrestSchema) {
          await (supabaseAdmin as any)
            .schema("en")
            .from(table)
            .update(args.data ?? {})
            .in("id", Array.from(targetIds));
        } else {
          snapshot[table] = snapshot[table].map((item) =>
            targetIds.has(item.id) ? { ...item, ...(args.data ?? {}) } : item
          );
          await persistSnapshot();
        }
        return { count: targets.length };
      },
      upsert: async (args: any) => {
        await ensureInitialized();
        const existing = await makeDelegate(model).findUnique({ where: args.where });
        if (existing) {
          if (model === "notificationReceipt") {
            snapshot.notification_receipts = snapshot.notification_receipts.map((r) =>
              r.userId === existing.userId && r.notificationId === existing.notificationId
                ? { ...r, ...args.update }
                : r
            );
            await persistSnapshot();
            return normalizeRow(model, { ...existing, ...args.update });
          }
          return makeDelegate(model).update({ where: args.where, data: args.update });
        }
        return makeDelegate(model).create({ data: args.create });
      },
      delete: async (args: any) => {
        await ensureInitialized();
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        const target = store.find((x) => matchesWhere(x, args?.where, matMap));
        if (!target) return null;

        if (useEnPostgrestSchema) {
          await (supabaseAdmin as any).schema("en").from(table).delete().eq("id", target.id);
        } else {
          snapshot[table] = snapshot[table].filter((item) => item.id !== target.id);
          await persistSnapshot();
        }
        return target;
      },
      deleteMany: async (args?: any) => {
        await ensureInitialized();
        const [store, matMap] = await Promise.all([
          fetchTable(model),
          getMatieresMap(model, args?.where),
        ]);
        const targets = store.filter((x) => matchesWhere(x, args?.where, matMap));
        if (!targets.length) return { count: 0 };

        if (useEnPostgrestSchema) {
          const ids = targets.map((t) => t.id).filter(Boolean);
          if (ids.length) {
            await (supabaseAdmin as any).schema("en").from(table).delete().in("id", ids);
          }
        } else {
          const targetSet = new Set(targets);
          snapshot[table] = snapshot[table].filter((item) => !targetSet.has(item));
          await persistSnapshot();
        }
        return { count: targets.length };
      },
    };
  };

  const stripAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  const client: any = {
    $space: "en",
    $schema: "en",
    user: makeDelegate("user"),
    matiere: makeDelegate("matiere"),
    document: makeDelegate("document"),
    contribution: makeDelegate("contribution"),
    userActivity: makeDelegate("userActivity"),
    userNotification: makeDelegate("userNotification"),
    notificationReceipt: makeDelegate("notificationReceipt"),
    auditLog: makeDelegate("auditLog"),
    favori: makeDelegate("favori"),
    $transaction: async (arg: any) => {
      if (typeof arg === "function") {
        return arg(client);
      }
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      return [];
    },
    $executeRawUnsafe: async (sql: string) => {
      assertNoCrossSchemaSql(sql);
      return 0;
    },
    $queryRaw: async () => [],
    $queryRawUnsafe: async (sql: string, ...values: any[]) => {
      assertNoCrossSchemaSql(sql);
      const isCount = /SELECT\s+COUNT/i.test(sql);
      const [documents, matieres] = await Promise.all([
        fetchTable("document"),
        fetchTable("matiere"),
      ]);
      const matMap = new Map(matieres.map((m) => [m.id, m]));

      let rows = documents.map((d) => {
        const m = matMap.get(d.matiereId);
        return {
          ...d,
          matiereNom: m?.nom ?? "",
          score: 1,
        };
      });

      const isSuggest = /LIMIT\s+\$2/i.test(sql) && values.length === 2 && typeof values[0] === "string" && typeof values[1] === "number";

      if (isSuggest) {
        const q = stripAccents(String(values[0]).replace(/^%|%$/g, "").toLowerCase());
        rows = rows.filter(
          (r) =>
            r.visible !== false &&
            r.statut === "Publie" &&
            (stripAccents(r.titre.toLowerCase()).includes(q) ||
              stripAccents(r.matiereNom.toLowerCase()).includes(q) ||
              stripAccents(r.anneeAcademique.toLowerCase()).includes(q))
        );
        rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return rows.slice(0, Number(values[1]));
      }

      const targetStatut = typeof values[0] === "string" ? values[0] : "Publie";
      rows = rows.filter((r) => r.visible !== false && r.statut === targetStatut);

      for (let i = 1; i < values.length; i++) {
        const val = values[i];
        if (typeof val === "string") {
          if (val.startsWith("%") && val.endsWith("%")) {
            const q = stripAccents(val.slice(1, -1).toLowerCase());
            rows = rows.filter(
              (r) =>
                stripAccents(r.titre.toLowerCase()).includes(q) ||
                stripAccents(r.matiereNom.toLowerCase()).includes(q) ||
                stripAccents(r.anneeAcademique.toLowerCase()).includes(q)
            );
          } else if (val === "Semestre_1" || val === "Semestre_2") {
            rows = rows.filter((r) => r.semestre === val);
          } else if (["CC", "SN", "SR", "TD", "TP", "Cours"].includes(val)) {
            rows = rows.filter((r) => r.typeEpreuve === val);
          } else if (/^\d{4}-\d{4}$/.test(val)) {
            rows = rows.filter((r) => r.anneeAcademique === val);
          } else if (matieres.some((m) => m.nom === val)) {
            rows = rows.filter((r) => r.matiereNom === val);
          }
        }
      }

      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

      if (isCount) {
        return [{ total: rows.length }];
      }

      const nums = values.filter((v) => typeof v === "number") as number[];
      if (nums.length >= 2) {
        const [limit, offset] = nums.slice(-2);
        return rows.slice(offset, offset + limit);
      } else if (nums.length === 1) {
        return rows.slice(0, nums[0]);
      }
      return rows;
    },
    $disconnect: async () => {},
  };

  return client as PrismaClient;
}

function initEnPrisma(): PrismaClient {
  if (useSupabaseDatabase) {
    console.log("🔗 [Inge1 EN] Isolated connection to EN schema (users, subjects, exams, favorites, and logs)...");
    return createIsolatedEnPrisma();
  }
  const adapter = new PrismaPg({ connectionString: env.databaseUrl }, { schema: "en" });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "production" ? ["warn", "error"] : ["warn"],
  });
}

export const prisma = initEnPrisma();
export const prismaEn = prisma;
