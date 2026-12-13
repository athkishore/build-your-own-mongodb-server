import { ObjectId } from "bson";

type Document = { _id: any } & Record<string, any>;

class Database {
  collections: Record<string, Document[]>;

  constructor(collections: Record<string, Document[]> = {}) {
    this.collections = collections;
  }

  listCollections() {
    return Object.keys(this.collections).map(name => ({ name }))
  }

  create(name: string) {
    if (!this.collections[name]) {
      this.collections[name] = [];
    }
  }

  insert(collectionName: string, documents: Document[]) {
    if (!this.collections[collectionName]) {
      this.create(collectionName);
    }

    for (const document of documents) {
      if (!document._id) document._id = new ObjectId();
      this.collections[collectionName]!.push(document);
    }
    
    return documents.length;
  }

  find(collectionName: string) {
    return this.collections[collectionName] ?? [];
  }
}

class DataStore {
  databases: Record<string, Database> = {};

  constructor(
    databases: {
      name: string;
      collections: Record<string, Document[]>
    }[]
  ) {
    for (const database of databases) {
      this.databases[database.name] = new Database(database.collections);
    }
  }

  getDatabase(name: string): Database {
    let db = this.databases[name];
    if (!db) {
      db = new Database();
      this.databases[name] = db;
    }

    return db;
  }

  listDatabases() {
    return Object.keys(this.databases).map(name => ({ name }));
  }
}

export const dataStore = new DataStore([
  { name: 'admin', collections: {} },
  { name: 'config', collections: {} },
  { name: 'local', collections: { startup_log: [] } },
]);
