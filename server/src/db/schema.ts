import db from './connection';

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      employee_name TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      position TEXT NOT NULL DEFAULT '',
      manager TEXT NOT NULL DEFAULT '',
      travel_date_from TEXT,
      travel_date_to TEXT,
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'sent')),
      hr_email TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      sent_at TEXT
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      date TEXT NOT NULL,
      payee_description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL CHECK(category IN (
        'airfare', 'lodging', 'meals', 'transportation', 'phone', 'mileage', 'other'
      )),
      amount REAL NOT NULL DEFAULT 0,
      miles REAL,
      receipt_available TEXT NOT NULL DEFAULT 'N' CHECK(receipt_available IN ('Y', 'N')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS receipts (
      id TEXT PRIMARY KEY,
      expense_id TEXT,
      trip_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_type TEXT NOT NULL CHECK(file_type IN ('pdf', 'image', 'email')),
      original_filename TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'upload' CHECK(source IN ('upload', 'gmail')),
      gmail_message_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE SET NULL,
      FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS email_filters (
      id TEXT PRIMARY KEY,
      filter_type TEXT NOT NULL CHECK(filter_type IN ('sender', 'label')),
      value TEXT NOT NULL,
      category_hint TEXT CHECK(category_hint IN (
        'airfare', 'lodging', 'meals', 'transportation', 'phone', 'mileage', 'other'
      )),
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Insert default email filters if none exist
  const filterCount = db.prepare('SELECT COUNT(*) as count FROM email_filters').get() as { count: number };
  if (filterCount.count === 0) {
    const insertFilter = db.prepare(
      'INSERT INTO email_filters (id, filter_type, value, category_hint) VALUES (?, ?, ?, ?)'
    );

    const defaults = [
      ['f1', 'sender', 'receipts@uber.com', 'transportation'],
      ['f2', 'sender', 'uber.us@uber.com', 'transportation'],
      ['f3', 'sender', 'noreply@uber.com', 'meals'],
      ['f4', 'sender', 'receipts@lyft.com', 'transportation'],
      ['f5', 'sender', 'no-reply@alertsp.chase.com', 'other'],
      ['f6', 'sender', 'americanairlines@aa.com', 'airfare'],
      ['f7', 'sender', 'TravelConfirmation@united.com', 'airfare'],
      ['f8', 'sender', 'DeltaAirLines@t.delta.com', 'airfare'],
      ['f9', 'sender', 'Southwest@luv.southwest.com', 'airfare'],
      ['f10', 'sender', 'noreply@doordash.com', 'meals'],
    ];

    const insertMany = db.transaction(() => {
      for (const [id, type, value, hint] of defaults) {
        insertFilter.run(id, type, value, hint);
      }
    });
    insertMany();
  }
}
