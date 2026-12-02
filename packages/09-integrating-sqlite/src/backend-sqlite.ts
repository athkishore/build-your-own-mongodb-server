import { Database } from "./database.js";
import BetterSQLiteDB from 'better-sqlite3';
import fs from 'fs';


class SQLiteDatabase implements Database {
  db: BetterSQLiteDB.Database | null = null;

  constructor(dbPath: string, dbName: string) {
    if (!fs.existsSync(dbPath)) {
      fs.mkdirSync(dbPath, { recursive: true });
    }

    this.db = new BetterSQLiteDB(`${dbPath}/${dbName}.sqlite`);
  }

  
}