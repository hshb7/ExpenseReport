import express from 'express';
import cors from 'cors';
import path from 'path';
import { config } from './config';
import { initializeDatabase } from './db/schema';
import tripsRouter from './routes/trips';
import expensesRouter from './routes/expenses';
import receiptsRouter from './routes/receipts';
import gmailRouter from './routes/gmail';
import reportsRouter from './routes/reports';

// Initialize database
initializeDatabase();

const app = express();

// Middleware
app.use(cors({ origin: config.clientUrl, credentials: true }));
app.use(express.json());

// Serve receipt files statically
app.use('/receipts', express.static(config.paths.receipts));

// API routes
app.use('/api/trips', tripsRouter);
app.use('/api/expenses', expensesRouter);
app.use('/api/receipts', receiptsRouter);
app.use('/api/gmail', gmailRouter);
app.use('/api/reports', reportsRouter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Serve static frontend in production
if (process.env.NODE_ENV === 'production') {
  const clientDist = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(config.port, () => {
  console.log(`Expense Report server running on http://localhost:${config.port}`);
});
