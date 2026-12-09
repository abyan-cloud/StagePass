import mysql from "mysql2/promise";
import { env } from "./env.js";

export const pool = mysql.createPool({
  ...env.mysql,
  waitForConnections: true,
  connectionLimit: env.mysql.connectionLimit,
  queueLimit: env.mysql.queueLimit,
  connectTimeout: 10000,
  charset: "utf8mb4",
  timezone: "Z",
});

