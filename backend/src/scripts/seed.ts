import { closeDatabase, connectToDatabase, getDb } from "../config/database.js";
import { loadEnv } from "../config/env.js";
import { ensureIndexes } from "../config/indexes.js";
import type { AvailabilityDocument } from "../models/availability.js";
import type { DoctorDocument } from "../models/doctor.js";
import type { UserDocument } from "../models/user.js";
import { hashPassword } from "../utils/password.js";

/**
 * Simple idempotent seed script for development and presentation demos.
 * Safe to run multiple times: it skips accounts that already exist.
 *
 * Run with: npm run build && npm run seed
 */
async function seed(): Promise<void> {
  loadEnv();
  await connectToDatabase();
  await ensureIndexes();

  const db = getDb();
  const usersCol = db.collection<UserDocument>("users");
  const doctorsCol = db.collection<DoctorDocument>("doctors");
  const availabilityCol = db.collection<AvailabilityDocument>("availability");
  const now = new Date();

  // Helper to insert a user only if the email does not exist yet
  async function ensureUser(
    data: Omit<UserDocument, "_id" | "password" | "createdAt" | "updatedAt">,
    plainPassword: string
  ): Promise<UserDocument> {
    const existing = await usersCol.findOne({ email: data.email });
    if (existing) {
      return existing;
    }

    const password = await hashPassword(plainPassword);
    const doc: UserDocument = {
      ...data,
      password,
      createdAt: now,
      updatedAt: now,
    };
    const result = await usersCol.insertOne(doc);
    doc._id = result.insertedId;
    console.log(`Created ${data.role}: ${data.email}`);
    return doc;
  }

  // 1. Default admin account (cannot be created via public registration)
  await ensureUser(
    {
      fullName: "Administrateur MediRendez",
      email: "admin@medirendez.ma",
      phone: "0522000001",
      role: "admin",
      isActive: true,
    },
    "admin123"
  );

  // 2. Sample patient account
  await ensureUser(
    {
      fullName: "Amina Benjelloun",
      email: "patient@medirendez.ma",
      phone: "0611223344",
      role: "patient",
      isActive: true,
    },
    "patient123"
  );

  // 3. Sample doctors (user account + linked doctor profile)
  const sampleDoctors = [
    {
      fullName: "Dr. Karim Benali",
      email: "karim.benali@medirendez.ma",
      phone: "0661001101",
      specialty: "Cardiologie",
      description:
        "Cardiologue diplômé avec plus de 12 ans d'expérience dans la prévention et le suivi des maladies cardiovasculaires.",
      consultationPrice: 350,
    },
    {
      fullName: "Dr. Nadia Tazi",
      email: "nadia.tazi@medirendez.ma",
      phone: "0661001102",
      specialty: "Pédiatrie",
      description:
        "Pédiatre attentive au suivi de croissance, à la vaccination et à la santé des nourrissons et enfants.",
      consultationPrice: 300,
    },
    {
      fullName: "Dr. Youssef Berrada",
      email: "youssef.berrada@medirendez.ma",
      phone: "0661001103",
      specialty: "Dermatologie",
      description:
        "Spécialiste des maladies de la peau, des allergies cutanées et du dépistage dermatologique.",
      consultationPrice: 300,
    },
    {
      fullName: "Dr. Salma Idrissi",
      email: "salma.idrissi@medirendez.ma",
      phone: "0661001104",
      specialty: "Médecine générale",
      description:
        "Médecin généraliste assurant les consultations de suivi, bilans de santé et orientation vers les spécialistes.",
      consultationPrice: 200,
    },
  ];

  for (const item of sampleDoctors) {
    const user = await ensureUser(
      {
        fullName: item.fullName,
        email: item.email,
        phone: item.phone,
        role: "doctor",
        isActive: true,
      },
      "doctor123"
    );

    if (!user._id) continue;

    let doctorDoc = await doctorsCol.findOne({ userId: user._id });
    if (!doctorDoc) {
      const inserted = await doctorsCol.insertOne({
        userId: user._id,
        specialty: item.specialty,
        description: item.description,
        consultationPrice: item.consultationPrice,
        isAvailable: true,
      });
      doctorDoc = {
        _id: inserted.insertedId,
        userId: user._id,
        specialty: item.specialty,
        description: item.description,
        consultationPrice: item.consultationPrice,
        isAvailable: true,
      };
      console.log(`Created doctor profile: ${item.fullName} (${item.specialty})`);
    }

    // Add 3 sample future slots per day for the next 2 days (idempotent)
    if (doctorDoc._id) {
      const hours = [9, 10, 14];
      for (let dayOffset = 1; dayOffset <= 2; dayOffset++) {
        for (const hour of hours) {
          const startAt = new Date();
          startAt.setDate(startAt.getDate() + dayOffset);
          startAt.setHours(hour, 0, 0, 0);

          const endAt = new Date(startAt);
          endAt.setMinutes(endAt.getMinutes() + 30);

          const existingSlot = await availabilityCol.findOne({
            doctorId: doctorDoc._id,
            startAt,
          });
          if (!existingSlot) {
            await availabilityCol.insertOne({
              doctorId: doctorDoc._id,
              startAt,
              endAt,
              status: "available",
              createdAt: now,
            });
          }
        }
      }
    }
  }

  console.log("Seed completed successfully.");
  await closeDatabase();
}

seed().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
