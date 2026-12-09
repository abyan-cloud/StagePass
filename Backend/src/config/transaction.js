import { pool } from "./database.js";
import { logger } from "../utils/logger.js";

export async function withTransaction(work, connectionPool = pool) {
  const connection = await connectionPool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        logger.error("Database transaction rollback failed", rollbackError);
      }
    }
    throw error;
  } finally {
    connection.release();
  }
}
