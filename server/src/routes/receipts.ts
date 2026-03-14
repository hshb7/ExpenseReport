import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import db from '../db/connection';
import { upload } from '../middleware/upload';
import { extractExpenseData } from '../services/ocr';
import { ExpenseCategory } from '../services/categorizer';

const router = Router();

// Upload receipt and extract data
router.post('/upload', upload.single('receipt'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const tripId = req.body.trip_id;
    if (!tripId) {
      return res.status(400).json({ error: 'trip_id is required' });
    }

    const categoryHint = req.body.category_hint as ExpenseCategory | undefined;

    // Extract expense data from the receipt
    const extracted = await extractExpenseData(req.file.path, categoryHint);

    // Create expense record
    const expenseId = uuidv4();
    db.prepare(`
      INSERT INTO expenses (id, trip_id, date, payee_description, category, amount, miles, receipt_available)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Y')
    `).run(
      expenseId, tripId, extracted.date,
      extracted.payeeDescription, extracted.category,
      extracted.amount, extracted.miles || null
    );

    // Create receipt record
    const receiptId = uuidv4();
    const fileType = path.extname(req.file.originalname).toLowerCase() === '.pdf' ? 'pdf' : 'image';
    db.prepare(`
      INSERT INTO receipts (id, expense_id, trip_id, file_path, file_type, original_filename, source)
      VALUES (?, ?, ?, ?, ?, ?, 'upload')
    `).run(receiptId, expenseId, tripId, req.file.path, fileType, req.file.originalname);

    const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(expenseId);

    res.status(201).json({
      expense,
      receipt: { id: receiptId, file_path: req.file.path },
      extracted,
    });
  } catch (error: any) {
    console.error('Receipt upload error:', error);
    res.status(500).json({ error: error.message || 'Failed to process receipt' });
  }
});

// List receipts for a trip
router.get('/trip/:tripId', (req: Request, res: Response) => {
  const receipts = db.prepare('SELECT * FROM receipts WHERE trip_id = ? ORDER BY created_at DESC')
    .all(req.params.tripId);
  res.json(receipts);
});

// List receipts for an expense
router.get('/expense/:expenseId', (req: Request, res: Response) => {
  const receipts = db.prepare('SELECT * FROM receipts WHERE expense_id = ? ORDER BY created_at DESC')
    .all(req.params.expenseId);
  res.json(receipts);
});

// Serve receipt file
router.get('/file/:id', (req: Request, res: Response) => {
  const receipt = db.prepare('SELECT * FROM receipts WHERE id = ?').get(req.params.id) as any;
  if (!receipt) return res.status(404).json({ error: 'Receipt not found' });

  res.sendFile(receipt.file_path);
});

// Delete receipt
router.delete('/:id', (req: Request, res: Response) => {
  const receipt = db.prepare('SELECT * FROM receipts WHERE id = ?').get(req.params.id);
  if (!receipt) return res.status(404).json({ error: 'Receipt not found' });

  db.prepare('DELETE FROM receipts WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
