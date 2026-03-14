import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';
import { config } from '../config';
import db from '../db/connection';

interface ExpenseRow {
  date: string;
  receipt_available: string;
  payee_description: string;
  category: string;
  amount: number;
  miles: number | null;
}

interface TripInfo {
  purpose: string;
  employee_name: string;
  department: string;
  position: string;
  manager: string;
  travel_date_from: string | null;
  travel_date_to: string | null;
}

// Map category to column index on Travel Reimbursement sheets
// Columns: B=Date, C=Receipt, D=Description, E=Airfare, F=Lodging, G=Meals, H=Transportation, I=Phone, J=Miles, K=MileageTotal(formula), L=Other, M=Total(formula)
const TRAVEL_CATEGORY_COLUMNS: Record<string, number> = {
  airfare: 5,        // E
  lodging: 6,        // F
  meals: 7,          // G
  transportation: 8, // H
  phone: 9,          // I
  mileage: 10,       // J (# of miles — the K column calculates the total)
  other: 12,         // L
};

// Page 1 data rows: 16-42 (27 rows)
// Page 2/3 data rows: 15-37 (23 rows)
const PAGE_CONFIG = [
  { sheet: 'Travel Reimbursement', startRow: 16, endRow: 42, maxRows: 27 },
  { sheet: 'Travel Pg 2', startRow: 15, endRow: 37, maxRows: 23 },
  { sheet: 'Travel Pg 3', startRow: 15, endRow: 37, maxRows: 23 },
];

export async function generateExpenseReport(tripId: string): Promise<string> {
  // Load trip info
  const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(tripId) as TripInfo & { id: string; name: string };
  if (!trip) throw new Error(`Trip not found: ${tripId}`);

  // Load expenses sorted by date
  const expenses = db.prepare(
    'SELECT * FROM expenses WHERE trip_id = ? ORDER BY date ASC, created_at ASC'
  ).all(tripId) as ExpenseRow[];

  // Load the template
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(config.paths.template);

  // Fill in header info on all travel sheets
  for (const pageConfig of PAGE_CONFIG) {
    const sheet = workbook.getWorksheet(pageConfig.sheet);
    if (!sheet) continue;

    // Purpose
    if (pageConfig.sheet === 'Travel Reimbursement') {
      sheet.getCell('C4').value = trip.purpose || '';
    }

    // Employee info
    sheet.getCell('C10').value = trip.employee_name || '';
    sheet.getCell('F10').value = trip.position || '';
    sheet.getCell('J10').value = trip.manager || '';
    sheet.getCell('B11').value = trip.department ? `Department: ${trip.department}` : 'Department';

    // Travel dates (only on page 1)
    if (pageConfig.sheet === 'Travel Reimbursement') {
      if (trip.travel_date_from) {
        sheet.getCell('H6').value = new Date(trip.travel_date_from);
        sheet.getCell('H6').numFmt = 'mm/dd/yyyy';
      }
      if (trip.travel_date_to) {
        sheet.getCell('H7').value = new Date(trip.travel_date_to);
        sheet.getCell('H7').numFmt = 'mm/dd/yyyy';
      }
    }
  }

  // Distribute expenses across pages
  let expenseIndex = 0;

  for (const pageConfig of PAGE_CONFIG) {
    if (expenseIndex >= expenses.length) break;

    const sheet = workbook.getWorksheet(pageConfig.sheet);
    if (!sheet) continue;

    let currentRow = pageConfig.startRow;
    const rowsAvailable = pageConfig.maxRows;
    let rowsUsed = 0;

    while (expenseIndex < expenses.length && rowsUsed < rowsAvailable) {
      const expense = expenses[expenseIndex];

      // Date (column B)
      const dateCell = sheet.getCell(currentRow, 2);
      dateCell.value = new Date(expense.date);
      dateCell.numFmt = 'mm/dd/yyyy';

      // Receipt Y/N (column C)
      sheet.getCell(currentRow, 3).value = expense.receipt_available;

      // Payee/Description (column D)
      sheet.getCell(currentRow, 4).value = expense.payee_description;

      // Amount in correct category column
      if (expense.category === 'mileage' && expense.miles) {
        // For mileage, put miles count in column J; the formula in K calculates the total
        sheet.getCell(currentRow, 10).value = expense.miles;
      } else {
        const col = TRAVEL_CATEGORY_COLUMNS[expense.category];
        if (col) {
          sheet.getCell(currentRow, col).value = expense.amount;
        }
      }

      currentRow++;
      rowsUsed++;
      expenseIndex++;
    }
  }

  // Save the filled report
  const reportDir = config.paths.reports;
  if (!fs.existsSync(reportDir)) {
    fs.mkdirSync(reportDir, { recursive: true });
  }

  const filename = `${trip.employee_name || 'Employee'} Expense Report - ${trip.name}.xlsx`
    .replace(/[/\\?%*:|"<>]/g, '-');
  const outputPath = path.join(reportDir, filename);

  await workbook.xlsx.writeFile(outputPath);
  return outputPath;
}
