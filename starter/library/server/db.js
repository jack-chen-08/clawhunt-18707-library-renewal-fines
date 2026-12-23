import Database from 'better-sqlite3'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  isbn TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS copies (
  id INTEGER PRIMARY KEY,
  book_id INTEGER NOT NULL,
  barcode TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'available'
);
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  card_no TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY,
  copy_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  borrowed_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  returned_at TEXT,
  renew_count INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY,
  copy_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting'
);
CREATE TABLE IF NOT EXISTS fines (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL,
  days INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL
);
`

export function migrate(db) {
  db.exec(SCHEMA)
  return db
}

export function openDb(file = ':memory:') {
  const db = new Database(file)
  if (file !== ':memory:') db.pragma('journal_mode = WAL')
  migrate(db)
  return db
}
