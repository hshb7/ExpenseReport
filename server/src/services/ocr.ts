import Anthropic from '@anthropic-ai/sdk';
import Tesseract from 'tesseract.js';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { extractTextFromPdf } from './pdf-parser';
import { categorizeExpense, ExpenseCategory } from './categorizer';

export interface ExtractedExpense {
  date: string;           // YYYY-MM-DD
  payeeDescription: string;
  category: ExpenseCategory;
  amount: number;
  miles?: number;
  confidence: 'high' | 'medium' | 'low';
}

function isImageFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'].includes(ext);
}

function isPdfFile(filePath: string): boolean {
  return path.extname(filePath).toLowerCase() === '.pdf';
}

// Try to parse structured expense data from text (works for clean digital receipts)
function parseExpenseFromText(text: string, categoryHint?: ExpenseCategory): ExtractedExpense | null {
  // Look for a total amount
  const amountPatterns = [
    /total\s*:?\s*\$?([\d,]+\.?\d{0,2})/i,
    /amount\s*:?\s*\$?([\d,]+\.?\d{0,2})/i,
    /charged?\s*:?\s*\$?([\d,]+\.?\d{0,2})/i,
    /fare\s*:?\s*\$?([\d,]+\.?\d{0,2})/i,
    /\$\s*([\d,]+\.\d{2})/,
  ];

  let amount: number | null = null;
  for (const pattern of amountPatterns) {
    const match = text.match(pattern);
    if (match) {
      amount = parseFloat(match[1].replace(',', ''));
      break;
    }
  }

  // Look for a date
  const datePatterns = [
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/,
    /(\w+)\s+(\d{1,2}),?\s+(\d{4})/,
    /(\d{4})-(\d{2})-(\d{2})/,
  ];

  let date = new Date().toISOString().split('T')[0];
  for (const pattern of datePatterns) {
    const match = text.match(pattern);
    if (match) {
      const parsed = new Date(match[0]);
      if (!isNaN(parsed.getTime())) {
        date = parsed.toISOString().split('T')[0];
        break;
      }
    }
  }

  if (amount === null) return null;

  // Extract a description (first meaningful line or vendor name)
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 2);
  const description = lines[0] || 'Unknown vendor';

  const category = categorizeExpense(text, categoryHint);

  return {
    date,
    payeeDescription: description.substring(0, 100),
    category,
    amount,
    confidence: 'medium',
  };
}

// Use Claude Vision API for photo receipts
async function extractWithClaude(filePath: string): Promise<ExtractedExpense> {
  const client = new Anthropic({ apiKey: config.anthropicApiKey });

  const fileBuffer = fs.readFileSync(filePath);
  const base64 = fileBuffer.toString('base64');

  const ext = path.extname(filePath).toLowerCase();
  let mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' = 'image/jpeg';
  if (ext === '.png') mediaType = 'image/png';
  else if (ext === '.webp') mediaType = 'image/webp';
  else if (ext === '.gif') mediaType = 'image/gif';

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 500,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: mediaType, data: base64 },
          },
          {
            type: 'text',
            text: `Extract the following from this receipt image and respond ONLY with valid JSON (no markdown, no code fences):
{
  "date": "YYYY-MM-DD format",
  "payee_description": "vendor name and brief description of what was purchased",
  "category": one of "airfare", "lodging", "meals", "transportation", "phone", "mileage", "other",
  "amount": total amount as a number (no $ sign),
  "miles": number of miles if this is a mileage receipt, otherwise null
}

If you cannot determine a field, use reasonable defaults. For date, use today if unclear.
For category, classify based on: airline/flight=airfare, hotel=lodging, restaurant/food/delivery=meals, uber/lyft/taxi/rental=transportation.`,
          },
        ],
      },
    ],
  });

  const text = response.content[0].type === 'text' ? response.content[0].text : '';
  // Strip markdown code fences if present
  const cleaned = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();

  try {
    const parsed = JSON.parse(cleaned);
    return {
      date: parsed.date || new Date().toISOString().split('T')[0],
      payeeDescription: parsed.payee_description || 'Unknown',
      category: parsed.category || 'other',
      amount: typeof parsed.amount === 'number' ? parsed.amount : parseFloat(parsed.amount) || 0,
      miles: parsed.miles || undefined,
      confidence: 'high',
    };
  } catch {
    return {
      date: new Date().toISOString().split('T')[0],
      payeeDescription: 'Could not parse receipt',
      category: 'other',
      amount: 0,
      confidence: 'low',
    };
  }
}

// Use Tesseract for OCR on images when Claude API isn't available
async function extractWithTesseract(filePath: string, categoryHint?: ExpenseCategory): Promise<ExtractedExpense> {
  const result = await Tesseract.recognize(filePath, 'eng');
  const text = result.data.text;

  const parsed = parseExpenseFromText(text, categoryHint);
  if (parsed) {
    parsed.confidence = 'medium';
    return parsed;
  }

  return {
    date: new Date().toISOString().split('T')[0],
    payeeDescription: text.split('\n')[0]?.trim() || 'Unknown',
    category: categoryHint || 'other',
    amount: 0,
    confidence: 'low',
  };
}

export async function extractExpenseData(
  filePath: string,
  categoryHint?: ExpenseCategory
): Promise<ExtractedExpense> {
  // For PDFs, try text extraction first
  if (isPdfFile(filePath)) {
    try {
      const pdfResult = await extractTextFromPdf(filePath);
      if (pdfResult.hasText) {
        const parsed = parseExpenseFromText(pdfResult.text, categoryHint);
        if (parsed) {
          parsed.confidence = 'high';
          return parsed;
        }
      }
    } catch (e) {
      // Fall through to other methods
    }
  }

  // For images or when PDF text extraction fails, use Claude Vision if available
  if (isImageFile(filePath) && config.anthropicApiKey) {
    try {
      return await extractWithClaude(filePath);
    } catch (e) {
      console.error('Claude Vision failed, falling back to Tesseract:', e);
    }
  }

  // Fallback: Tesseract
  if (isImageFile(filePath)) {
    return await extractWithTesseract(filePath, categoryHint);
  }

  // For PDFs where text extraction returned nothing useful, try Tesseract on the text we got
  if (isPdfFile(filePath)) {
    try {
      const pdfResult = await extractTextFromPdf(filePath);
      const parsed = parseExpenseFromText(pdfResult.text, categoryHint);
      if (parsed) return parsed;
    } catch (e) {
      // ignore
    }
  }

  return {
    date: new Date().toISOString().split('T')[0],
    payeeDescription: 'Unknown',
    category: categoryHint || 'other',
    amount: 0,
    confidence: 'low',
  };
}
