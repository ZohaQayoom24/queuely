import nextEnv from "@next/env";
import mysql from "mysql2/promise";
import argon2 from "argon2";
import { input, password } from "@inquirer/prompts";
import { z } from "zod";
    
const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const LOCK_NAME = "queuely_super_admin_setup";

const passwordOptions = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

const nameSchema = z.string().trim().min(2).max(120);

const emailSchema = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());

async function main() {
  let connection;
  let lockAcquired = false;
  let transactionStarted = false;

  try {
    // Collect and validate account details.
    const name = nameSchema.parse(
      await input({ message: "Super Admin name:" }),
    );

    const email = emailSchema.parse(
      await input({ message: "Super Admin email:" }),
    );

    const adminPassword = await password({
      message: "Create a strong password (minimum 12 characters):",
      mask: "*",
    });

    if (
      adminPassword.length < 12 ||
      Buffer.byteLength(adminPassword, "utf8") > 1024
    ) {
      throw new Error("Password must be 12–1024 characters/bytes.");
    }

    const confirmPassword = await password({
      message: "Confirm password:",
      mask: "*",
    });

    if (adminPassword !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }

    // Hash password before opening the database transaction.
    const passwordHash = await argon2.hash(adminPassword, passwordOptions);

    // Validate database configuration.
    const {
      QUEUELY_DB_HOST,
      QUEUELY_DB_PORT,
      QUEUELY_DB_NAME,
      QUEUELY_DB_USER,
      QUEUELY_DB_PASSWORD,
    } = process.env;

    if (!QUEUELY_DB_HOST || !QUEUELY_DB_NAME || !QUEUELY_DB_USER) {
      throw new Error("Database environment configuration is incomplete.");
    }

    connection = await mysql.createConnection({
      host: QUEUELY_DB_HOST,
      port: Number(QUEUELY_DB_PORT || 3306),
      database: QUEUELY_DB_NAME,
      user: QUEUELY_DB_USER,
      password: QUEUELY_DB_PASSWORD || "",
      charset: "utf8mb4",
    });

    // Prevent two setup scripts from creating admins simultaneously.
    const [lockRows] = await connection.execute(
      "SELECT GET_LOCK(?, 10) AS acquired",
      [LOCK_NAME],
    );

    if (Number(lockRows[0].acquired) !== 1) {
      throw new Error("Could not acquire setup lock. Try again.");
    }

    lockAcquired = true;

    await connection.beginTransaction();
    transactionStarted = true;

    // Never create another Super Admin through this setup script.
    const [existingAdmins] = await connection.execute(
      `SELECT id
       FROM users
       WHERE role = ?
       LIMIT 1`,
      ["super_admin"],
    );

    if (existingAdmins.length > 0) {
      throw new Error(
        "A Super Admin already exists. Setup is not allowed again.",
      );
    }

    // clinic_id is NULL for the platform Super Admin.
    await connection.execute(
      `INSERT INTO users (
        clinic_id,
        name,
        email,
        password_hash,
        role,
        is_active
      )
      VALUES (NULL, ?, ?, ?, ?, 1)`,
      [name, email, passwordHash, "super_admin"],
    );

    await connection.commit();
    transactionStarted = false;

    console.log("\nSuper Admin created successfully.");
    console.log(`Email: ${email}`);
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch {
        // Preserve the original error.
      }
    }

    console.error("\nSetup failed:", error);
    process.exitCode = 1;
  } finally {
    if (connection) {
      if (lockAcquired) {
        try {
          await connection.execute("SELECT RELEASE_LOCK(?)", [LOCK_NAME]);
        } catch {
          // Closing the connection also releases its advisory lock.
        }
      }

      await connection.end();
    }
  }
}

main();
