
import "server-only";
import mysql from "mysql2/promise";
import { env } from "@/lib/env";

const pool = mysql.createPool({
  host: env.QUEUELY_DB_HOST,
  port: env.QUEUELY_DB_PORT,
  database: env.QUEUELY_DB_NAME,
  user: env.QUEUELY_DB_USER,
  password: env.QUEUELY_DB_PASSWORD,

  // TiDB Cloud SSL
  ssl: {
    rejectUnauthorized: true,
  },

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  charset: "utf8mb4",
});

export default pool;
