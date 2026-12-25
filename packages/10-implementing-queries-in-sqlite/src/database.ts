export type Document = { _id: any } & Record<string, any>;

export interface Database {
  listCollections: () => { name: string; }[];
  create: (name: string) => void;
  insert: (collectionName: string, documents: Document[]) => number;
  find: (collectionName: string, filter?: Record<string, any>) => Document[];
}

export interface DataStore {
  getDatabase: (name: string) => Database;
  listDatabases: () => { name: string; }[];
}
