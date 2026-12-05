import { randomBytes } from "crypto";
import { prisma } from "./client";
import { createSupabaseUser, findSupabaseUserByEmail, updateSupabasePassword } from "../services/auth.service";

/**
 * Tableau unique en tête de fichier : les 16 matières d'Inge1 anglophone (Inge1 EN),
 * traduites depuis le programme Inge1 FR avec noms et descriptions en anglais.
 * Facile à modifier ou étendre en un seul endroit.
 * Ce script n'interagit JAMAIS avec le schéma "fr".
 */
export const INGE1_EN_SUBJECTS = [
  {
    nom: "Communication Skills",
    code: "COMM101",
    semestre: "Semestre_1" as const,
    description: "Written and oral communication techniques, executive summaries, and professional engineering presentations.",
  },
  {
    nom: "Linear Algebra",
    code: "MATH101",
    semestre: "Semestre_1" as const,
    description: "Vector spaces, matrices, linear transformations, determinants, eigenvalues, and systems of linear equations.",
  },
  {
    nom: "Mathematical Analysis 1",
    code: "MATH102",
    semestre: "Semestre_1" as const,
    description: "Numerical sequences, differentiation, Taylor expansions, integral calculus, and real function analysis.",
  },
  {
    nom: "Electrokinetics",
    code: "PHYS101",
    semestre: "Semestre_1" as const,
    description: "Electrical circuits, Kirchhoff's laws, network theorems, transient and sinusoidal AC steady-state regimes.",
  },
  {
    nom: "Technical English 1",
    code: "LANG101",
    semestre: "Semestre_1" as const,
    description: "Scientific and technical English I, grammar, reading comprehension, and core engineering terminology.",
  },
  {
    nom: "Physical Measurements & Metrology",
    code: "PHYS102",
    semestre: "Semestre_1" as const,
    description: "Uncertainty calculations, metrology, laboratory instrumentation, and experimental physics practicals.",
  },
  {
    nom: "Classical Mechanics",
    code: "PHYS103",
    semestre: "Semestre_1" as const,
    description: "Particle and rigid-body mechanics, kinematics, dynamics, work, energy conservation, and statics.",
  },
  {
    nom: "Mechatronics",
    code: "MTRK101",
    semestre: "Semestre_1" as const,
    description: "Integrated mechatronic systems, sensors, actuators, pre-actuators, and industrial automation fundamentals.",
  },
  {
    nom: "Engineering Ethics & Human Reflection",
    code: "HUM201",
    semestre: "Semestre_2" as const,
    description: "Engineering ethics, critical thinking, corporate social responsibility, and personal leadership development.",
  },
  {
    nom: "Euclidean & Analytic Geometry",
    code: "MATH201",
    semestre: "Semestre_2" as const,
    description: "Euclidean geometry in 3D space, cross products, parametric curves, and differential geometry of surfaces.",
  },
  {
    nom: "Mathematical Analysis 2",
    code: "MATH202",
    semestre: "Semestre_2" as const,
    description: "Infinite series, Fourier series, multivariable integrals, and ordinary differential equations.",
  },
  {
    nom: "Electrostatics & Magnetostatics",
    code: "PHYS201",
    semestre: "Semestre_2" as const,
    description: "Electrostatic fields and potentials, Gauss's law, magnetic fields, Ampère's law, and electromagnetic induction.",
  },
  {
    nom: "Technical English 2",
    code: "LANG202",
    semestre: "Semestre_2" as const,
    description: "Scientific and technical English II, public speaking, technical presentations, and engineering report writing.",
  },
  {
    nom: "General Chemistry",
    code: "CHIM201",
    semestre: "Semestre_2" as const,
    description: "Atomic structure, chemical bonding, chemical thermodynamics, equilibria, and reaction kinetics.",
  },
  {
    nom: "Algorithmics & Data Structures",
    code: "INFO201",
    semestre: "Semestre_2" as const,
    description: "Design of algorithms, fundamental data structures, sorting, searching, recursion, and complexity analysis.",
  },
  {
    nom: "Digital Tools & Software Foundations (IDFOT)",
    code: "INFO202",
    semestre: "Semestre_2" as const,
    description: "Introduction to software development workflows, technological tools, and digital engineering environments.",
  },
];

async function main() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("The development seed is prohibited in production.");
  }
  console.log("🌱 [Inge1 EN] Seeding isolated 'en' schema (never touches 'fr')...");

  for (const subject of INGE1_EN_SUBJECTS) {
    const existing = await prisma.matiere.findUnique({ where: { code: subject.code } });
    if (existing) {
      await prisma.matiere.update({
        where: { id: existing.id },
        data: {
          nom: subject.nom,
          semestre: subject.semestre,
          description: subject.description,
        },
      });
    } else {
      await prisma.matiere.create({ data: subject });
    }
  }

  const superadminPassword = `${randomBytes(18).toString("base64url")}A1!`;
  const superadminEmail = "superadmin.en@isj.cm";
  const existingUser = await prisma.user.findUnique({ where: { email: superadminEmail } });
  if (!existingUser) {
    const id = await seedAuthUser(superadminEmail, superadminPassword);
    await prisma.user.create({
      data: {
        id,
        nom: "BOARD",
        prenom: "Super Admin EN",
        email: superadminEmail,
        role: "SuperAdministrateur",
      },
    });
    console.log(`✅ Created Inge1 EN SuperAdmin account: ${superadminEmail} — ${superadminPassword}`);
  }

  console.log(`✅ Seeded ${INGE1_EN_SUBJECTS.length} subjects in schema 'en'. Schema 'fr' was untouched.`);
}

async function seedAuthUser(email: string, password: string): Promise<string> {
  const existing = await findSupabaseUserByEmail(email);
  if (existing) {
    await updateSupabasePassword(existing.id, password);
    return existing.id;
  }
  return createSupabaseUser(email, password, { space: "en" });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
