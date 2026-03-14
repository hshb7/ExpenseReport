import { Router, Request, Response } from 'express';
import path from 'path';
import db from '../db/connection';
import { generateExpenseReport } from '../services/excel';
import * as gmailService from '../services/gmail';

const router = Router();

// Generate and download Excel report
router.get('/generate/:tripId', async (req: Request, res: Response) => {
  try {
    const tripId = req.params.tripId as string;
    const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(tripId) as any;
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const reportPath = await generateExpenseReport(tripId);
    res.download(reportPath);
  } catch (error: any) {
    console.error('Report generation error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Preview report info (expenses summary for review before sending)
router.get('/preview/:tripId', (req: Request, res: Response) => {
  const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(req.params.tripId) as any;
  if (!trip) return res.status(404).json({ error: 'Trip not found' });

  const expenses = db.prepare(`
    SELECT e.*,
      (SELECT COUNT(*) FROM receipts WHERE expense_id = e.id) as receipt_count
    FROM expenses e
    WHERE e.trip_id = ?
    ORDER BY e.date ASC
  `).all(req.params.tripId);

  const receipts = db.prepare('SELECT * FROM receipts WHERE trip_id = ?').all(req.params.tripId);

  const totalAmount = (expenses as any[]).reduce((sum, e) => sum + (e.amount || 0), 0);

  res.json({
    trip,
    expenses,
    receipts,
    summary: {
      totalExpenses: expenses.length,
      totalAmount,
      totalReceipts: receipts.length,
    },
  });
});

// Create draft email with report
router.post('/draft/:tripId', async (req: Request, res: Response) => {
  try {
    const tripId = req.params.tripId as string;
    const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(tripId) as any;
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    if (!gmailService.isAuthenticated()) {
      return res.status(401).json({ error: 'Gmail not connected' });
    }

    // Generate the Excel report
    const reportPath = await generateExpenseReport(tripId);

    // Get all receipt files
    const receipts = db.prepare('SELECT * FROM receipts WHERE trip_id = ?').all(req.params.tripId) as any[];

    // Build attachments list
    const attachments = [
      {
        filename: path.basename(reportPath),
        path: reportPath,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    ];

    for (const receipt of receipts) {
      const mimeType = receipt.file_type === 'pdf' ? 'application/pdf' : 'image/jpeg';
      attachments.push({
        filename: receipt.original_filename || path.basename(receipt.file_path),
        path: receipt.file_path,
        mimeType,
      });
    }

    // Build email
    const expenses = db.prepare('SELECT * FROM expenses WHERE trip_id = ?').all(req.params.tripId) as any[];
    const totalAmount = expenses.reduce((sum: number, e: any) => sum + (e.amount || 0), 0);

    const to = req.body.to || trip.hr_email;
    const subject = req.body.subject || `Expense Report - ${trip.name} - ${trip.employee_name}`;
    const body = req.body.body || `Hi,

Please find attached my expense report for "${trip.purpose || trip.name}".

Trip: ${trip.name}
Travel Dates: ${trip.travel_date_from || 'N/A'} to ${trip.travel_date_to || 'N/A'}
Total Expenses: $${totalAmount.toFixed(2)}
Number of Receipts: ${receipts.length}

The expense report spreadsheet and all supporting receipts are attached.

Thank you,
${trip.employee_name}`;

    const draftId = await gmailService.createDraft(to, subject, body, attachments);

    res.json({
      draftId,
      to,
      subject,
      body,
      attachmentCount: attachments.length,
    });
  } catch (error: any) {
    console.error('Draft creation error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Send draft
router.post('/send/:tripId', async (req: Request, res: Response) => {
  try {
    const { draftId } = req.body;
    if (!draftId) return res.status(400).json({ error: 'draftId is required' });

    const messageId = await gmailService.sendDraft(draftId);

    // Mark trip as sent
    db.prepare('UPDATE trips SET status = ?, sent_at = datetime(?) WHERE id = ?')
      .run('sent', new Date().toISOString(), req.params.tripId);

    res.json({ success: true, messageId });
  } catch (error: any) {
    console.error('Send error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
