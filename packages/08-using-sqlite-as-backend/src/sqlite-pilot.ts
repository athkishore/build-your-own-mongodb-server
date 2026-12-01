import Database from 'better-sqlite3';
import fs from 'fs';
import { EJSON, BSON } from 'bson';

const DB_PATH = 'data';

if (!fs.existsSync(DB_PATH)) {
  fs.mkdirSync(DB_PATH, { recursive: true });
}

const db = new Database(`${DB_PATH}/test.sqlite`);

const collectionName = 'users';
const createCollectionStmt = db.prepare(`CREATE TABLE IF NOT EXISTS ${collectionName} (doc TEXT)`);

createCollectionStmt.run();

const users = [
  { _id: new BSON.ObjectId(), username: 'user1' },
  { _id: new BSON.ObjectId(), username: 'user2' },
  { _id: new BSON.ObjectId(), username: 'user3' },
];

const insertStmt = db.prepare(`INSERT INTO ${collectionName} (doc) VALUES (?)`);
const transaction = db.transaction(documents => {
  for (const document of documents) {
    insertStmt.run(EJSON.stringify(document));
  }
});

transaction(users);
