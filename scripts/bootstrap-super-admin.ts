import "dotenv/config";
import mongoose from "mongoose";
import { pathToFileURL } from "url";
import { z } from "zod";
import { connectDB } from "../src/config/db.config";
import User from "../src/models/User";
import { generateAdminId } from "../src/services/auth/local/admin/adminAuth.service";
import { adminPasswordSchema } from "../src/validators/auth.validator";

/**
 * One-time bootstrap script to create the first Super Admin account.
 *
 * Usage:
 *   npx tsx scripts/bootstrap-super-admin.ts
 *
 * Required environment variables:
 *   MONGO_URL
 *   SUPER_ADMIN_NAME
 *   SUPER_ADMIN_EMAIL
 *   SUPER_ADMIN_PASSWORD
 */

const bootstrapSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "SUPER_ADMIN_NAME must be at least 2 characters long")
    .max(100, "SUPER_ADMIN_NAME must not exceed 100 characters"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("SUPER_ADMIN_EMAIL must be a valid email address")),
  password: adminPasswordSchema,
});

const ensurePhoneNumberRoleIndex = async (): Promise<void> => {
  const indexName = "phoneNumber_1_role_1";
  const expectedPartialFilter = {
    phoneNumber: { $exists: true, $type: "string" },
  };
  const indexes = await User.collection.listIndexes().toArray();
  const existingIndex = indexes.find((index) => index.name === indexName);

  const hasExpectedDefinition =
    existingIndex?.unique === true &&
    existingIndex.key.phoneNumber === 1 &&
    existingIndex.key.role === 1 &&
    Object.keys(existingIndex.key).length === 2 &&
    existingIndex.partialFilterExpression?.phoneNumber?.$exists === true &&
    existingIndex.partialFilterExpression?.phoneNumber?.$type === "string" &&
    Object.keys(existingIndex.partialFilterExpression).length === 1 &&
    Object.keys(existingIndex.partialFilterExpression.phoneNumber).length === 2;

  if (existingIndex && !hasExpectedDefinition) {
    await User.collection.dropIndex(indexName);
  }

  await User.collection.createIndex(
    { phoneNumber: 1, role: 1 },
    {
      name: indexName,
      unique: true,
      partialFilterExpression: expectedPartialFilter,
    },
  );
};

export type BootstrapResult =
  | { created: true; adminId: string; email: string; name: string }
  | { created: false; reason: string };

export const bootstrapSuperAdmin = async (input: {
  name?: string;
  email?: string;
  password?: string;
}): Promise<BootstrapResult> => {
  const parsed = bootstrapSchema.safeParse(input);
  if (!parsed.success) {
    const messages = parsed.error.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(`Invalid bootstrap configuration — ${messages.join("; ")}`);
  }

  const { name, email, password } = parsed.data;

  await ensurePhoneNumberRoleIndex();

  const existingSuperAdmin = await User.findOne({
    role: "admin",
    adminRole: "SUPER_ADMIN",
  });

  if (existingSuperAdmin) {
    return {
      created: false,
      reason:
        "A SUPER_ADMIN account already exists. Refusing to overwrite or recreate.",
    };
  }

  const existingAdminByEmail = await User.findOne({
    role: "admin",
    email,
  });

  if (existingAdminByEmail) {
    return {
      created: false,
      reason:
        "An administrator account with SUPER_ADMIN_EMAIL already exists. Refusing to overwrite.",
    };
  }

  const adminId = await generateAdminId();

  // UserSchema pre("save") hashes the password with bcrypt.
  const superAdmin = await User.create({
    name,
    email,
    adminId,
    password,
    role: "admin",
    adminRole: "SUPER_ADMIN",
    accountStatus: "active",
    emailVerified: true,
  });

  return {
    created: true,
    adminId: superAdmin.adminId!,
    email: superAdmin.email,
    name: superAdmin.name,
  };
};

const main = async (): Promise<void> => {
  try {
    await connectDB();

    const result = await bootstrapSuperAdmin({
      name: process.env.SUPER_ADMIN_NAME,
      email: process.env.SUPER_ADMIN_EMAIL,
      password: process.env.SUPER_ADMIN_PASSWORD,
    });

    if (!result.created) {
      console.error(`Bootstrap skipped: ${result.reason}`);
      process.exitCode = 1;
      return;
    }

    console.log("✓ Initial Super Admin created successfully.");
    console.log(`  Admin ID: ${result.adminId}`);
    console.log(`  Name:     ${result.name}`);
    console.log(`  Email:    ${result.email}`);
    console.log("  Role:     SUPER_ADMIN");
  } catch (error) {
    console.error(
      "✗ Super Admin bootstrap failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
  }
};

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main();
}
