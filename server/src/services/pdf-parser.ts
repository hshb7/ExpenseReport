import fs from 'fs';
import pdfParse from 'pdf-parse';

export interface PdfParseResult {
  text: string;
  numPages: number;
  hasText: boolean;
}

export async function extractTextFromPdf(filePath: string): Promise<PdfParseResult> {
  const buffer = fs.readFileSync(filePath);
  const data = await pdfParse(buffer);

  const text = data.text.trim();
  return {
    text,
    numPages: data.numpages,
    hasText: text.length > 50,
  };
}
