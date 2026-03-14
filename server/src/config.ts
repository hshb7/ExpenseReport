import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/auth/gmail/callback',
  },

  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',

  employee: {
    name: process.env.EMPLOYEE_NAME || '',
    department: process.env.EMPLOYEE_DEPARTMENT || '',
    position: process.env.EMPLOYEE_POSITION || '',
    manager: process.env.MANAGER_NAME || '',
  },

  hrEmail: process.env.HR_EMAIL || '',

  paths: {
    data: path.resolve(__dirname, '../../data'),
    receipts: path.resolve(__dirname, '../../data/receipts'),
    reports: path.resolve(__dirname, '../../data/reports'),
    template: path.resolve(__dirname, '../../templates/expense-report-template.xlsx'),
    db: path.resolve(__dirname, '../../data/expense-tracker.db'),
  },
};
