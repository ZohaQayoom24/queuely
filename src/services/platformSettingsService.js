import "server-only";

import pool from "@/lib/db";
import { createAuditLog } from "@/lib/audit-log";

const SETTINGS_DEFINITIONS = Object.freeze({
  platform_name: {
    defaultValue: "Queuely",
    type: "string",
    category: "general",
  },
  platform_website: {
    defaultValue: "https://queuely.pk",
    type: "string",
    category: "general",
  },
  support_email: {
    defaultValue: "",
    type: "string",
    category: "general",
  },
  support_contact: {
    defaultValue: "",
    type: "string",
    category: "general",
  },
  email_notifications_enabled: {
    defaultValue: true,
    type: "boolean",
    category: "email",
  },
  email_verification_required: {
    defaultValue: true,
    type: "boolean",
    category: "email",
  },
  max_login_attempts: {
    defaultValue: 5,
    type: "number",
    category: "security",
  },
  account_lock_duration_hours: {
    defaultValue: 24,
    type: "number",
    category: "security",
  },
  session_idle_timeout_minutes: {
    defaultValue: 60,
    type: "number",
    category: "security",
  },
  default_currency: {
    defaultValue: "PKR",
    type: "string",
    category: "preferences",
  },
  timezone: {
    defaultValue: "Asia/Karachi",
    type: "string",
    category: "preferences",
  },
  date_format: {
    defaultValue: "DD MMM YYYY",
    type: "string",
    category: "preferences",
  },
  maintenance_mode: {
    defaultValue: false,
    type: "boolean",
    category: "maintenance",
  },
});

function parseSettingValue(value, type) {
  if (type === "boolean") {
    return value === true || value === "true" || value === "1" || value === 1;
  }

  if (type === "number") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (type === "json") {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }

  return value ?? "";
}

function validateSettingValue(key, value) {
  const definition = SETTINGS_DEFINITIONS[key];

  if (!definition) {
    throw new Error(`Unsupported platform setting: ${key}`);
  }

  if (definition.type === "boolean") {
    if (typeof value !== "boolean") {
      throw new Error(`${key} must be a boolean.`);
    }

    return value;
  }

  if (definition.type === "number") {
    const number = Number(value);

    if (!Number.isInteger(number)) {
      throw new Error(`${key} must be a valid integer.`);
    }

    const limits = {
      max_login_attempts: [3, 10],
      account_lock_duration_hours: [1, 168],
      session_idle_timeout_minutes: [5, 480],
    };

    const [minimum, maximum] = limits[key];

    if (number < minimum || number > maximum) {
      throw new Error(`${key} must be between ${minimum} and ${maximum}.`);
    }

    return number;
  }

  if (typeof value !== "string") {
    throw new Error(`${key} must be a string.`);
  }

  const normalized = value.trim();

  if (normalized.length > 255) {
    throw new Error(`${key} cannot exceed 255 characters.`);
  }

  if (key === "platform_name" && !normalized) {
    throw new Error("Platform name is required.");
  }

  if (key === "platform_website" && normalized) {
    try {
      const url = new URL(normalized);

      if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error();
      }
    } catch {
      throw new Error("Please provide a valid platform website URL.");
    }
  }

  if (key === "support_email" && normalized) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new Error("Please provide a valid support email.");
    }
  }

  if (key === "default_currency" && normalized !== "PKR") {
    throw new Error("Unsupported platform currency.");
  }

  if (key === "timezone" && normalized !== "Asia/Karachi") {
    throw new Error("Unsupported platform timezone.");
  }

  if (key === "date_format" && normalized !== "DD MMM YYYY") {
    throw new Error("Unsupported date format.");
  }

  return normalized;
}

export async function getPlatformSettings() {
  const [rows] = await pool.execute(
    `SELECT setting_key, setting_value, setting_type
     FROM platform_settings`,
  );

  const settings = {};

  for (const [key, definition] of Object.entries(SETTINGS_DEFINITIONS)) {
    settings[key] = definition.defaultValue;
  }

  for (const row of rows) {
    if (!Object.hasOwn(SETTINGS_DEFINITIONS, row.setting_key)) {
      continue;
    }

    settings[row.setting_key] = parseSettingValue(
      row.setting_value,
      row.setting_type,
    );
  }

  return settings;
}

export async function updatePlatformSettings({
  actorUserId,
  settings,
  ipAddress = null,
}) {
  if (!Number.isSafeInteger(Number(actorUserId)) || Number(actorUserId) <= 0) {
    throw new Error("A valid administrator ID is required.");
  }

  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw new Error("Invalid settings data.");
  }

  const entries = Object.entries(settings);

  if (entries.length === 0) {
    throw new Error("No settings were provided.");
  }

  if (entries.length > Object.keys(SETTINGS_DEFINITIONS).length) {
    throw new Error("Too many settings were provided.");
  }

  const validatedSettings = entries.map(([key, value]) => {
    const definition = SETTINGS_DEFINITIONS[key];

    if (!definition) {
      throw new Error(`Unsupported platform setting: ${key}`);
    }

    return {
      key,
      value: validateSettingValue(key, value),
      type: definition.type,
      category: definition.category,
    };
  });

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    for (const setting of validatedSettings) {
      const storedValue =
        setting.type === "boolean"
          ? String(setting.value)
          : String(setting.value);

      await connection.execute(
        `INSERT INTO platform_settings
          (setting_key, setting_value, setting_type, category, updated_by)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          setting_value = VALUES(setting_value),
          setting_type = VALUES(setting_type),
          category = VALUES(category),
          updated_by = VALUES(updated_by)`,
        [
          setting.key,
          storedValue,
          setting.type,
          setting.category,
          Number(actorUserId),
        ],
      );
    }

    await createAuditLog({
      actorUserId: Number(actorUserId),
      action: "platform_settings_updated",
      entityType: "platform_settings",
      details: {
        updatedKeys: validatedSettings.map((setting) => setting.key),
      },
      ipAddress,
      connection,
    });

    await connection.commit();

    return {
      success: true,
      updatedKeys: validatedSettings.map((setting) => setting.key),
    };
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error("Platform settings rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    connection.release();
  }
}
