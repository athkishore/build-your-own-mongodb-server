import { Database, DataStore, Document } from "./database.js";
import BetterSQLiteDB from 'better-sqlite3';
import { EJSON, ObjectId } from "bson";
import fs from 'fs';
import { compileFilter, evalFilterMatch } from "./command-parser.js";


class SQLiteDatabase implements Database {
  db: BetterSQLiteDB.Database;

  constructor(dbPath: string, dbName: string) {
    if (!fs.existsSync(dbPath)) {
      fs.mkdirSync(dbPath, { recursive: true });
    }

    this.db = new BetterSQLiteDB(`${dbPath}/${dbName}.sqlite`);
    this.db.function('mongo_match', mongo_match);
    this.db.function('mongo_update', mongo_update);
  }

  listCollections() {
    const listCollectionsStmt 
      = this.db.prepare(`SELECT name from sqlite_master WHERE type = 'table'`);
    
    const result = listCollectionsStmt.all() as { name: string; }[];
    return result;
  }

  create(name: string) {
    const createStmt = this.db.prepare(`\
CREATE TABLE IF NOT EXISTS ${name} (
  doc TEXT,
  id TEXT UNIQUE AS (json_extract(doc, '$._id'))
)`);

    createStmt.run();  
  }

  insert(collectionName: string, documents: Document[]) {
    const insertStmt
      = this.db.prepare(`INSERT INTO ${collectionName} (doc) VALUES (json(?))`);

    const transaction = this.db.transaction(documents => {
      for (const document of documents) {
        insertStmt.run(
          EJSON.stringify(
            !document._id 
            ? { _id: new ObjectId(), ...document } 
            : document
          )
        );
      }
    });

    transaction(documents);

    return documents.length;
  }

  find(collectionName: string, filter = {}) {
    const findStmt
      = this.db.prepare(`SELECT doc FROM ${collectionName} WHERE mongo_match(doc, '${EJSON.stringify(filter)}')`);

    const result = findStmt.all() as { doc: string }[];
    return result.map(item => EJSON.parse(item.doc));
  }

  update(
    collectionName: string,
    updates: {
      q: Record<string, any>;
      u: Record<string, any>;
    }[]
  ) {
    const updateStmt = this.db.prepare(`\
UPDATE ${collectionName}
SET doc = mongo_update(doc, ?)
WHERE mongo_match(doc, ?)`);

    const transaction = this.db.transaction((_updates: typeof updates) => {
      for (const u of _updates) {
        updateStmt.run(EJSON.stringify(u.u), EJSON.stringify(u.q));
      }
    });

    transaction(updates);

    return { n: 0, nModified: 0 };
  }
}

const DB_PATH = 'data';

class SQLiteDataStore implements DataStore {
  dbPath: string;
  databases: Record<string, SQLiteDatabase>;

  constructor(
    dbPath: string,
    databases: { 
      name: string;
      collections: Record<string, Document[]>
    }[]
  ) {
    this.dbPath = dbPath;
    this.databases = {};

    for (const database of databases) {
      const db = new SQLiteDatabase(DB_PATH, database.name);
      this.databases[database.name] = db;

      for (const [collectionName, documents] of Object.entries(database.collections)) {
        db.create(collectionName);
        db.insert(collectionName, documents);
      }
    }
  }

  getDatabase = (name: string) => {
    let db = this.databases[name];
    if (!db) {
      db = new SQLiteDatabase(this.dbPath, name);
      this.databases[name] = db;
    }

    return db;
  }

  listDatabases = () => {
    return Object.keys(this.databases).map(name => ({ name }));
  }
}

export const dataStore = new SQLiteDataStore(DB_PATH, [
  { name: 'admin', collections: {} },
  { name: 'config', collections: {} },
  { name: 'local', collections: { startup_log: [] } },
]);

function mongo_match(docJSON: string, filterJSON: string): number {
  const doc = EJSON.parse(docJSON);
  const filter = EJSON.parse(filterJSON);

  const filterExprIR = compileFilter(filter);
  const matched = evalFilterMatch(doc, filterExprIR);
  
  return matched ? 1 : 0;
}

function mongo_update(docJSON: string, updateJSON: string): string {
  const doc = EJSON.parse(docJSON);
  const update = EJSON.parse(updateJSON);

  const updateElements = Object.entries(update.$set ?? {});

  for (const [path, value] of updateElements) {
    doc[path] = value;
  }

  return EJSON.stringify(doc);
}