import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const { Pool, types } = pg;

// Return DATE columns as 'YYYY-MM-DD' strings (avoid timezone day-shift)
types.setTypeParser(1082, (v) => v);
// Return TIME columns as 'HH:MM:SS' strings
types.setTypeParser(1083, (v) => v);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false,
});

export const query = (text, params) => pool.query(text, params);
export const getClient = () => pool.connect();

export const ROLES = ['patient', 'doctor', 'nurse', 'lab_technician', 'admin', 'blood_donor'];
