import { google, gmail_v1 } from 'googleapis';
import { config } from '../config';
import db from '../db/connection';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const oauth2Client = new google.auth.OAuth2(
  config.google.clientId,
  config.google.clientSecret,
  config.google.redirectUri
);

// Store/load tokens from the settings table
function saveTokens(tokens: object): void {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    .run('gmail_tokens', JSON.stringify(tokens));
}

function loadTokens(): object | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('gmail_tokens') as { value: string } | undefined;
  if (row) {
    return JSON.parse(row.value);
  }
  return null;
}

export function getAuthUrl(): string {
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.compose',
      'https://www.googleapis.com/auth/gmail.labels',
    ],
  });
}

export async function handleAuthCallback(code: string): Promise<void> {
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);
  saveTokens(tokens);
}

export function isAuthenticated(): boolean {
  const tokens = loadTokens();
  if (tokens) {
    oauth2Client.setCredentials(tokens as any);
    return true;
  }
  return false;
}

function getGmail(): gmail_v1.Gmail {
  const tokens = loadTokens();
  if (!tokens) throw new Error('Gmail not authenticated. Please connect your Gmail account first.');
  oauth2Client.setCredentials(tokens as any);

  oauth2Client.on('tokens', (newTokens) => {
    const current = loadTokens() as any;
    saveTokens({ ...current, ...newTokens });
  });

  return google.gmail({ version: 'v1', auth: oauth2Client });
}

export async function getProfile(): Promise<{ email: string; name: string }> {
  const gmail = getGmail();
  const profile = await gmail.users.getProfile({ userId: 'me' });
  return {
    email: profile.data.emailAddress || '',
    name: '',
  };
}

interface EmailFilter {
  filter_type: string;
  value: string;
  category_hint: string | null;
}

interface FoundReceipt {
  messageId: string;
  subject: string;
  from: string;
  date: string;
  attachments: Array<{
    filename: string;
    mimeType: string;
    attachmentId: string;
  }>;
  categoryHint: string | null;
}

export async function checkForReceipts(): Promise<FoundReceipt[]> {
  const gmail = getGmail();

  // Get active filters
  const filters = db.prepare('SELECT * FROM email_filters WHERE active = 1').all() as EmailFilter[];

  const receipts: FoundReceipt[] = [];
  const processedIds = new Set<string>();

  // Get already-processed message IDs
  const existingReceipts = db.prepare('SELECT gmail_message_id FROM receipts WHERE gmail_message_id IS NOT NULL').all() as { gmail_message_id: string }[];
  for (const r of existingReceipts) {
    processedIds.add(r.gmail_message_id);
  }

  for (const filter of filters) {
    let query = '';
    if (filter.filter_type === 'sender') {
      query = `from:${filter.value} has:attachment`;
    } else if (filter.filter_type === 'label') {
      query = `label:${filter.value} has:attachment`;
    }

    if (!query) continue;

    try {
      const listResult = await gmail.users.messages.list({
        userId: 'me',
        q: query,
        maxResults: 20,
      });

      const messages = listResult.data.messages || [];

      for (const msg of messages) {
        if (!msg.id || processedIds.has(msg.id)) continue;

        const fullMsg = await gmail.users.messages.get({
          userId: 'me',
          id: msg.id,
        });

        const headers = fullMsg.data.payload?.headers || [];
        const subject = headers.find(h => h.name?.toLowerCase() === 'subject')?.value || '';
        const from = headers.find(h => h.name?.toLowerCase() === 'from')?.value || '';
        const date = headers.find(h => h.name?.toLowerCase() === 'date')?.value || '';

        // Find attachments (PDFs and images)
        const attachments: FoundReceipt['attachments'] = [];
        const parts = fullMsg.data.payload?.parts || [];

        function findAttachments(parts: gmail_v1.Schema$MessagePart[]) {
          for (const part of parts) {
            if (part.filename && part.body?.attachmentId) {
              const mime = part.mimeType || '';
              if (mime === 'application/pdf' || mime.startsWith('image/')) {
                attachments.push({
                  filename: part.filename,
                  mimeType: mime,
                  attachmentId: part.body.attachmentId,
                });
              }
            }
            if (part.parts) findAttachments(part.parts);
          }
        }
        findAttachments(parts);

        if (attachments.length > 0) {
          receipts.push({
            messageId: msg.id,
            subject,
            from,
            date,
            attachments,
            categoryHint: filter.category_hint,
          });
        }
      }
    } catch (e) {
      console.error(`Error checking filter ${filter.value}:`, e);
    }
  }

  return receipts;
}

export async function downloadAttachment(
  messageId: string,
  attachmentId: string,
  filename: string
): Promise<string> {
  const gmail = getGmail();

  const attachment = await gmail.users.messages.attachments.get({
    userId: 'me',
    messageId,
    id: attachmentId,
  });

  const data = attachment.data.data;
  if (!data) throw new Error('No attachment data');

  // Decode base64url
  const buffer = Buffer.from(data, 'base64url');

  // Save to receipts directory
  const receiptsDir = config.paths.receipts;
  if (!fs.existsSync(receiptsDir)) {
    fs.mkdirSync(receiptsDir, { recursive: true });
  }

  const uniqueFilename = `${uuidv4()}-${filename}`;
  const filePath = path.join(receiptsDir, uniqueFilename);
  fs.writeFileSync(filePath, buffer);

  return filePath;
}

export async function sendEmail(
  to: string,
  subject: string,
  body: string,
  attachments: Array<{ filename: string; path: string; mimeType: string }>
): Promise<string> {
  const gmail = getGmail();

  // Build MIME message
  const boundary = `boundary_${uuidv4().replace(/-/g, '')}`;
  let mimeMessage = '';

  mimeMessage += `To: ${to}\r\n`;
  mimeMessage += `Subject: ${subject}\r\n`;
  mimeMessage += `MIME-Version: 1.0\r\n`;
  mimeMessage += `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`;

  // Body
  mimeMessage += `--${boundary}\r\n`;
  mimeMessage += `Content-Type: text/plain; charset="UTF-8"\r\n\r\n`;
  mimeMessage += `${body}\r\n\r\n`;

  // Attachments
  for (const att of attachments) {
    const fileBuffer = fs.readFileSync(att.path);
    const base64Data = fileBuffer.toString('base64');

    mimeMessage += `--${boundary}\r\n`;
    mimeMessage += `Content-Type: ${att.mimeType}; name="${att.filename}"\r\n`;
    mimeMessage += `Content-Disposition: attachment; filename="${att.filename}"\r\n`;
    mimeMessage += `Content-Transfer-Encoding: base64\r\n\r\n`;
    mimeMessage += `${base64Data}\r\n`;
  }

  mimeMessage += `--${boundary}--\r\n`;

  // Encode for Gmail API
  const encodedMessage = Buffer.from(mimeMessage)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const result = await gmail.users.messages.send({
    userId: 'me',
    requestBody: {
      raw: encodedMessage,
    },
  });

  return result.data.id || '';
}

export async function createDraft(
  to: string,
  subject: string,
  body: string,
  attachments: Array<{ filename: string; path: string; mimeType: string }>
): Promise<string> {
  const gmail = getGmail();

  const boundary = `boundary_${uuidv4().replace(/-/g, '')}`;
  let mimeMessage = '';

  mimeMessage += `To: ${to}\r\n`;
  mimeMessage += `Subject: ${subject}\r\n`;
  mimeMessage += `MIME-Version: 1.0\r\n`;
  mimeMessage += `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`;

  mimeMessage += `--${boundary}\r\n`;
  mimeMessage += `Content-Type: text/plain; charset="UTF-8"\r\n\r\n`;
  mimeMessage += `${body}\r\n\r\n`;

  for (const att of attachments) {
    const fileBuffer = fs.readFileSync(att.path);
    const base64Data = fileBuffer.toString('base64');

    mimeMessage += `--${boundary}\r\n`;
    mimeMessage += `Content-Type: ${att.mimeType}; name="${att.filename}"\r\n`;
    mimeMessage += `Content-Disposition: attachment; filename="${att.filename}"\r\n`;
    mimeMessage += `Content-Transfer-Encoding: base64\r\n\r\n`;
    mimeMessage += `${base64Data}\r\n`;
  }

  mimeMessage += `--${boundary}--\r\n`;

  const encodedMessage = Buffer.from(mimeMessage)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const result = await gmail.users.drafts.create({
    userId: 'me',
    requestBody: {
      message: {
        raw: encodedMessage,
      },
    },
  });

  return result.data.id || '';
}

export async function sendDraft(draftId: string): Promise<string> {
  const gmail = getGmail();
  const result = await gmail.users.drafts.send({
    userId: 'me',
    requestBody: {
      id: draftId,
    },
  });
  return result.data.id || '';
}
