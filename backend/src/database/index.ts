import Database from 'better-sqlite3';
import path from 'path';
import { createTables } from './migrations.js';

let dbInstance: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!dbInstance) {
    const dbPath = path.join(process.cwd(), 'nurauto.db');
    dbInstance = new Database(dbPath);
    
    // Enable foreign keys
    dbInstance.pragma('foreign_keys = ON');
    
    // Create tables if they don't exist
    createTables(dbInstance);
    
    console.log('Database connected successfully');
  }
  
  return dbInstance;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    console.log('Database connection closed');
  }
}