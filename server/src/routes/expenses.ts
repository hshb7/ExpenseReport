import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../db/connection';

const router = Router();

// List expenses for a trip
router.get('/trip/:tripId', (req: Request, res: Response) => {
  const expenses = db.prepare(`
    SELECT e.*,
      (SELECT COUNT(*) FROM receipts WHERE expense_id = e.id) as receipt_count
    FROM expenses e
    WHERE e.trip_id = ?
    ORDER BY e.date ASC, e.created_at ASC
  `).all(req.params.tripId);
  res.json(expenses);
});

// Get single expense
router.get('/:id', (req: Request, res: Response) => {
  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!expense) return res.status(404).json({ error: 'Expense not found' });
  res.json(expense);
});

// Create expense (manual entry)
router.post('/', (req: Request, res: Response) => {
  const id = uuidv4();
  const {
    trip_id,
    date,
    payee_description = '',
    category = 'other',
    amount = 0,
    miles = null,
    receipt_available = 'N',
  } = req.body;

  if (!trip_id || !date) {
    return res.status(400).json({ error: 'trip_id and date are required' });
  }

  db.prepare(`
    INSERT INTO expenses (id, trip_id, date, payee_description, category, amount, miles, receipt_available)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, trip_id, date, payee_description, category, amount, miles, receipt_available);

  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  res.status(201).json(expense);
});

// Update expense
router.put('/:id', (req: Request, res: Response) => {
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });

  const { date, payee_description, category, amount, miles, receipt_available } = req.body;

  db.prepare(`
    UPDATE expenses SET
      date = COALESCE(?, date),
      payee_description = COALESCE(?, payee_description),
      category = COALESCE(?, category),
      amount = COALESCE(?, amount),
      miles = COALESCE(?, miles),
      receipt_available = COALESCE(?, receipt_available)
    WHERE id = ?
  `).run(date, payee_description, category, amount, miles, receipt_available, req.params.id);

  const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// Delete expense
router.delete('/:id', (req: Request, res: Response) => {
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });

  db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
