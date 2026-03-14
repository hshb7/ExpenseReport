import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../db/connection';
import * as gmailService from '../services/gmail';
import { extractExpenseData } from '../services/ocr';
import { ExpenseCategory } from '../services/categorizer';
import path from 'path';

const router = Router();

// Start OAuth flow
router.get('/auth', (_req: Request, res: Response) => {
  const url = gmailService.getAuthUrl();
  res.json({ url });
});

// OAuth callback
router.get('/auth/callback', async (req: Request, res: Response) => {
  try {
    const code = req.query.code as string;
    if (!code) return res.status(400).json({ error: 'No auth code' });

    await gmailService.handleAuthCallback(code);
    // Redirect to the frontend
    res.redirect(`${process.env.CLIENT_URL || 'http://localhost:5173'}/settings?gmail=connected`);
  } catch (error: any) {
    console.error('Gmail auth error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Check auth status
router.get('/status', async (_req: Request, res: Response) => {
  const authenticated = gmailService.isAuthenticated();
  if (authenticated) {
    try {
      const profile = await gmailService.getProfile();
      return res.json({ connected: true, email: profile.email });
    } catch {
      return res.json({ connected: false });
    }
  }
  res.json({ connected: false });
});

// Check for receipt emails
router.post('/check', async (_req: Request, res: Response) => {
  try {
    const receipts = await gmailService.checkForReceipts();
    res.json({ found: receipts.length, receipts });
  } catch (error: any) {
    console.error('Gmail check error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Import a receipt from email
router.post('/import', async (req: Request, res: Response) => {
  try {
    const { messageId, attachmentId, filename, tripId, categoryHint } = req.body;

    if (!messageId || !attachmentId || !filename || !tripId) {
      return res.status(400).json({ error: 'messageId, attachmentId, filename, and tripId are required' });
    }

    // Download the attachment
    const filePath = await gmailService.downloadAttachment(messageId, attachmentId, filename);

    // Extract expense data
    const extracted = await extractExpenseData(filePath, categoryHint as ExpenseCategory);

    // Create expense
    const expenseId = uuidv4();
    db.prepare(`
      INSERT INTO expenses (id, trip_id, date, payee_description, category, amount, miles, receipt_available)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Y')
    `).run(expenseId, tripId, extracted.date, extracted.payeeDescription,
      extracted.category, extracted.amount, extracted.miles || null);

    // Create receipt record
    const receiptId = uuidv4();
    const ext = path.extname(filename).toLowerCase();
    const fileType = ext === '.pdf' ? 'pdf' : 'image';
    db.prepare(`
      INSERT INTO receipts (id, expense_id, trip_id, file_path, file_type, original_filename, source, gmail_message_id)
      VALUES (?, ?, ?, ?, ?, ?, 'gmail', ?)
    `).run(receiptId, expenseId, tripId, filePath, fileType, filename, messageId);

    const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(expenseId);
    res.status(201).json({ expense, extracted });
  } catch (error: any) {
    console.error('Gmail import error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Email filters CRUD
router.get('/filters', (_req: Request, res: Response) => {
  const filters = db.prepare('SELECT * FROM email_filters ORDER BY filter_type, value').all();
  res.json(filters);
});

router.post('/filters', (req: Request, res: Response) => {
  const id = uuidv4();
  const { filter_type, value, category_hint = null } = req.body;

  if (!filter_type || !value) {
    return res.status(400).json({ error: 'filter_type and value are required' });
  }

  db.prepare('INSERT INTO email_filters (id, filter_type, value, category_hint) VALUES (?, ?, ?, ?)')
    .run(id, filter_type, value, category_hint);

  const filter = db.prepare('SELECT * FROM email_filters WHERE id = ?').get(id);
  res.status(201).json(filter);
});

router.put('/filters/:id', (req: Request, res: Response) => {
  const { filter_type, value, category_hint, active } = req.body;

  db.prepare(`
    UPDATE email_filters SET
      filter_type = COALESCE(?, filter_type),
      value = COALESCE(?, value),
      category_hint = COALESCE(?, category_hint),
      active = COALESCE(?, active)
    WHERE id = ?
  `).run(filter_type, value, category_hint, active, req.params.id);

  const filter = db.prepare('SELECT * FROM email_filters WHERE id = ?').get(req.params.id);
  res.json(filter);
});

router.delete('/filters/:id', (req: Request, res: Response) => {
  db.prepare('DELETE FROM email_filters WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
