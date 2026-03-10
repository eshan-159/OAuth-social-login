import fs from 'fs';
import path from 'path';
import { pool } from './index';

async function migrateDown() {
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      'SELECT filename FROM _migrations ORDER BY id DESC LIMIT 1'
    );

    if (rows.length === 0) {
      console.log('No migrations to rollback.');
      return;
    }

    const lastMigration = rows[0].filename;
    const downFile = lastMigration.replace('.sql', '_down.sql');
    const downPath = path.join(__dirname, 'migrations', downFile);

    if (!fs.existsSync(downPath)) {
      console.error(`Down migration not found: ${downFile}`);
      process.exit(1);
    }

    console.log(`Rolling back: ${lastMigration}`);
    const sql = fs.readFileSync(downPath, 'utf-8');
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('DELETE FROM _migrations WHERE filename = $1', [lastMigration]);
    await client.query('COMMIT');
    console.log(`Rolled back: ${lastMigration}`);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Rollback failed:', error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrateDown();
