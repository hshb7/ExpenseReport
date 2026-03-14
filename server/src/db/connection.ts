import Database from 'better-sqlite3';
import { config } from '../config';
import fs from 'fs';
import path from 'path';

const dataDir = path.dirname(config.paths.db);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db: InstanceType<typeof Database> = new Database(config.paths.db);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export default db;
