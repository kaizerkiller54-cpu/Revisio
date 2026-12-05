import { randomBytes } from "crypto";
import { prisma } from "./client";
import { createSupabaseUser, findSupabaseUserByEmail, updateSupabasePassword } from "../services/auth.service";

export const INGE1_FR_SUBJECTS = [
  { nom: "Communication", code: "COMM101", semestre: "Semestre_1" as const, description: "Techniques de communication écrite et orale, synthèses et présentations professionnelles." },
  { nom: "Algèbre linéaire", code: "MATH101", semestre: "Semestre_1" as const, description: "Espaces vectoriels, matrices, applications linéaires, déterminants et systèmes d'équations." },
  { nom: "Analyse 1", code: "MATH102", semestre: "Semestre_1" as const, description: "Suites numériques, dérivation, développements limités, calcul d'intégrales et étude de fonctions." },
  { nom: "Électrocinétique", code: "PHYS101", semestre: "Semestre_1" as const, description: "Circuits électriques, lois de Kirchhoff, théorèmes généraux, régimes transitoires et sinusoïdaux." },
  { nom: "Anglais", code: "LANG101", semestre: "Semestre_1" as const, description: "Anglais scientifique et technique I, grammaire, compréhension et vocabulaire de l'ingénieur." },
  { nom: "Mesures Physiques", code: "PHYS102", semestre: "Semestre_1" as const, description: "Calculs d'incertitudes, métrologie, instruments de laboratoire et travaux pratiques de physique." },
  { nom: "Mécanique", code: "PHYS103", semestre: "Semestre_1" as const, description: "Mécanique du point matériel et du solide rigide, cinématique, dynamique, énergie et statique." },
  { nom: "Mécatronique", code: "MTRK101", semestre: "Semestre_1" as const, description: "Systèmes mécatroniques intégrés, capteurs, actionneurs, pré-actionneurs et automatismes." },
  { nom: "Réflexion humaine", code: "HUM201", semestre: "Semestre_2" as const, description: "Éthique de l'ingénieur, réflexion critique, responsabilité sociétale et développement personnel." },
  { nom: "Géométrie", code: "MATH201", semestre: "Semestre_2" as const, description: "Géométrie euclidienne dans l'espace, produit vectoriel, courbes et surfaces paramétrées." },
  { nom: "Analyse 2", code: "MATH202", semestre: "Semestre_2" as const, description: "Séries numériques, séries de Fourier, intégrales multiples et équations différentielles." },
  { nom: "Électrostatique/magnétostatique", code: "PHYS201", semestre: "Semestre_2" as const, description: "Champs et potentiels électrostatiques, théorème de Gauss, champ magnétique et induction." },
  { nom: "Anglais 2", code: "LANG202", semestre: "Semestre_2" as const, description: "Anglais technique II, prise de parole en public, présentations et rédaction de rapports." },
  { nom: "Chimie", code: "CHIM201", semestre: "Semestre_2" as const, description: "Structure atomique, liaisons chimiques, thermodynamique chimique et cinétique des réactions." },
  { nom: "Algorithmique", code: "INFO201", semestre: "Semestre_2" as const, description: "Conception d'algorithmes complexes, structures de données, tri, recherche et complexité." },
  { nom: "IDFOT", code: "INFO202", semestre: "Semestre_2" as const, description: "Initiation aux Développements et Formations aux Outils Technologiques et numériques." },
];

async function main() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("Le seed de développement FR est interdit en production.");
  }
  console.log("🌱 [Inge1 FR] Seed du schéma 'fr'...");

  for (const m of INGE1_FR_SUBJECTS) {
    const existing = await prisma.matiere.findUnique({ where: { code: m.code } });
    if (!existing) {
      await prisma.matiere.create({ data: m });
    }
  }

  const superadminPassword = `${randomBytes(18).toString("base64url")}A1!`;
  const superadminEmail = "superadmin.fr@isj.cm";
  const existingUser = await prisma.user.findUnique({ where: { email: superadminEmail } });
  if (!existingUser) {
    const id = await seedAuthUser(superadminEmail, superadminPassword);
    await prisma.user.create({
      data: {
        id,
        nom: "DIRECTION",
        prenom: "Super Admin FR",
        email: superadminEmail,
        role: "SuperAdministrateur",
      },
    });
    console.log(`✅ Compte SuperAdmin FR créé : ${superadminEmail} — ${superadminPassword}`);
  }

  console.log("✅ Seed du schéma 'fr' terminé (aucune modification sur le schéma 'en').");
}

async function seedAuthUser(email: string, password: string): Promise<string> {
  const existing = await findSupabaseUserByEmail(email);
  if (existing) {
    await updateSupabasePassword(existing.id, password);
    return existing.id;
  }
  return createSupabaseUser(email, password, { space: "fr" });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
