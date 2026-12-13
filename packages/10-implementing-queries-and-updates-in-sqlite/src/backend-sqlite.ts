import { Database, DataStore, Document } from "./database.js";
import BetterSQLiteDB from 'better-sqlite3';
import { EJSON } from "bson";
import fs from 'fs';


class SQLiteDatabase implements Database {
  db: BetterSQLiteDB.Database;

  constructor(dbPath: string, dbName: string) {
    if (!fs.existsSync(dbPath)) {
      fs.mkdirSync(dbPath, { recursive: true });
    }

    this.db = new BetterSQLiteDB(`${dbPath}/${dbName}.sqlite`);
    this.db.function('mongo_match', mongo_match);
  }

  listCollections = () => {
    const listCollectionsStmt 
      = this.db.prepare(`SELECT name from sqlite_master WHERE type = 'table'`);
    
    const result = listCollectionsStmt.all() as { name: string; }[];
    return result;
  }

  create = (name: string) => {
    const createStmt = this.db.prepare(`\
CREATE TABLE IF NOT EXISTS ${name} (
  doc TEXT,
  id TEXT UNIQUE AS (json_extract(doc, '$._id'))
)`);

    createStmt.run();  
  }

  insert = (collectionName: string, documents: Document[]) => {
    const insertStmt
      = this.db.prepare(`INSERT INTO ${collectionName} (doc) VALUES (json(?))`);

    const transaction = this.db.transaction(documents => {
      for (const document of documents) {
        insertStmt.run(EJSON.stringify(document));
      }
    });

    transaction(documents);

    return documents.length;
  }

  find = (collectionName: string, filter = {}) => {
    const findStmt
      = this.db.prepare(`SELECT doc FROM ${collectionName} WHERE mongo_match(doc, '${EJSON.stringify(filter)}')`);

    const result = findStmt.all() as { doc: string }[];
    return result.map(item => EJSON.parse(item.doc));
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

function walk(doc: any, segmentIdx: number, pathSegments: string[], value: any): boolean {
  const segment = pathSegments[segmentIdx];

  // If the segment is a blank string, it should be an error
  // For now, we will return it as a non-match
  if (!segment) {
    return false;
  }

  const subdoc = doc?.[segment];

  // If the segment is the final one in the path, 
  // peform the equality check
  if (segmentIdx === pathSegments.length - 1) {
    return subdoc === value;
  }

  if (Array.isArray(subdoc)) {
    // If the field at the segment is an array:
    // If no index is specified, walk each element
    // If an index is specified, walk only that element
    const nextSegment = pathSegments[segmentIdx + 1];
    const isNextSegmentNumeric = !isNaN(Number(nextSegment));
    const index = isNextSegmentNumeric ? Number(nextSegment) : null;

    if (index !== null) {
      return walk(subdoc?.[index], segmentIdx + 2, pathSegments, value);
    } else {
      for (const el of subdoc) {
        const matched = walk(el, segmentIdx + 1, pathSegments, value);
        if (matched) return true;
      }
      return false;
    }
  } else if (subdoc && typeof subdoc === 'object') {
    // If the field at the segment is an object, walk the object
    return walk(subdoc, segmentIdx + 1, pathSegments, value);
  } else {
    // If the field at the segment is neither an array nor an object
    // it cannot have child elements
    return false;
  }
}

function mongo_match(docJSON: string, filterJSON: string): number {
  const doc = EJSON.parse(docJSON);
  const filter = EJSON.parse(filterJSON);

  const filterElements = Object.entries(filter);

  for (const [path, value] of filterElements) {
    const pathSegments = path.split('.');

    const matched = walk(doc, 0, pathSegments, value);
    if (!matched) return 0;
  }
  
  return 1;

  // return filterElements.every(([path, value]) => {
  //   const pathSegments = path.split('.')
  //     .reduce((acc, el) => {
  //       if (!isNaN(Number(el))) {
  //         return [...acc.slice(0, -1), `${acc.slice(-1)[0]}.${el}`];
  //       } else {
  //         return [...acc, el];
  //       }
  //     }, [] as string[]);

  //   let pathIndex = 0;
  //   let segment = pathSegments[pathIndex];

  //   if (!segment) return false;

  //   function check(doc: any, segment: string, pathIndex: number): boolean {
  //     let subdoc = segment.includes('.')
  //       ? segment.split('.').reduce((acc, el) => !isNaN(Number(el)) ? acc?.[Number(el)] : acc?.[el], doc)
  //       : doc[segment];

  //     if (pathIndex < pathSegments.length - 1) {
  //       const nextSegment = pathSegments[pathIndex + 1];
  //       if (!nextSegment) return false;

  //       if (Array.isArray(subdoc)) {
  //         for (const el of subdoc) {
  //           const result = check(el, nextSegment, pathIndex + 1);
  //           if (result) return true;
  //         }
  //         return false;
  //       } else if (subdoc && typeof subdoc === 'object') {
  //         return check(subdoc, nextSegment, pathIndex + 1);
  //       } else {
  //         return false;
  //       }
  //     } else {
  //       return doc[segment] === value;
  //     }
  //   }
    
  //   return segment ? check(doc, segment, 0) : false;
  // }) ? 1 : 0;
}