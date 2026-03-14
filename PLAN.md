# Expense Report Automation - Implementation Plan

## Overview
A Node.js/TypeScript web application that automates expense report creation by:
1. Monitoring Gmail for receipt emails (Uber, airlines, etc.)
2. Accepting manual receipt photo uploads
3. Extracting expense data via OCR (hybrid: Tesseract for clean PDFs, Claude Vision for photos)
4. Populating the company Excel template
5. Letting you review everything and send to HR with one click

## Tech Stack
- **Runtime:** Node.js + TypeScript
- **Backend:** Express.js (REST API)
- **Frontend:** React (Vite) — clean, simple dashboard
- **Database:** SQLite (via better-sqlite3) — lightweight, no server needed, stores trip/expense metadata
- **Email:** Gmail API via OAuth2 (fetch receipts + send to HR)
- **OCR:** Tesseract.js for clean digital PDFs, Anthropic Claude API (vision) for photo receipts
- **Excel:** exceljs (read/write .xlsx while preserving formulas and formatting)
- **PDF parsing:** pdf-parse (extract text from digital PDFs before OCR)

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   React Frontend                     │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────┐ │
│  │ Dashboard │ │  Upload  │ │  Review  │ │  Send  │ │
│  │  (trips)  │ │ Receipt  │ │ Expenses │ │ Report │ │
│  └──────────┘ └──────────┘ └──────────┘ └────────┘ │
└─────────────────┬───────────────────────────────────┘
                  │ REST API
┌─────────────────▼───────────────────────────────────┐
│                Express.js Backend                    │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────┐ │
│  │  Gmail   │ │   OCR    │ │  Excel   │ │ Email  │ │
│  │ Monitor  │ │ Service  │ │ Service  │ │ Sender │ │
│  └──────────┘ └──────────┘ └──────────┘ └────────┘ │
│  ┌──────────────────────────────────────────────────┐│
│  │              SQLite Database                      ││
│  │  trips | expenses | receipts | email_filters     ││
│  └──────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────┘
```

## Data Model

### Trips Table
```
id, name, purpose, employee_name, department, position,
manager, travel_date_from, travel_date_to, status (draft|sent),
created_at, sent_at, hr_email
```

### Expenses Table
```
id, trip_id, date, payee_description, category (airfare|lodging|meals|
transportation|phone|mileage|other), amount, miles (nullable),
receipt_available (Y/N), sheet_name (which Excel sheet it lands on),
row_number, created_at
```

### Receipts Table
```
id, expense_id, file_path, file_type (pdf|image|email),
original_filename, source (upload|gmail), gmail_message_id (nullable),
created_at
```

### Email Filters Table
```
id, filter_type (sender|label), value (e.g. "uber.com" or "Receipts"),
category_hint (transportation|meals|etc), active (boolean)
```

## Implementation Phases

### Phase 1: Project Scaffolding & Core Infrastructure
1. Initialize Node.js/TypeScript project (monorepo with server/ and client/)
2. Set up Express backend with basic middleware
3. Set up React frontend with Vite
4. Set up SQLite database with schema + migrations
5. Create .env.example with all needed config vars
6. Set up the Excel template as a bundled asset

### Phase 2: Receipt Upload & OCR Pipeline
1. **Upload endpoint** — `POST /api/receipts/upload` accepts image (jpg/png) or PDF
2. **PDF text extraction** — Use pdf-parse to try extracting text first
3. **Tesseract OCR** — For clean digital PDFs/images where pdf-parse finds structured text
4. **Claude Vision OCR** — For photo receipts or when Tesseract output is low-confidence
5. **Data extraction** — Parse OCR output into structured data:
   - Date of expense
   - Vendor/payee name
   - Total amount
   - Category (auto-classify: Uber → transportation, restaurant → meals, airline → airfare)
6. **Receipt storage** — Save original file to `data/receipts/` directory
7. Return extracted data to frontend for user review before confirming

### Phase 3: Gmail Integration
1. **OAuth2 flow** — `/api/auth/gmail` initiates Google OAuth, stores refresh token
2. **Email monitoring** — Polling endpoint or manual "check email" button
   - Fetch unread emails matching filters (by sender list OR by label)
   - Download PDF/image attachments
3. **Auto-processing** — Feed downloaded attachments through the OCR pipeline
4. **Deduplication** — Track gmail_message_id to avoid processing the same email twice
5. **Default sender filters** — Pre-configure common receipt senders:
   - `receipts@uber.com`, `uber.com` (rides)
   - `uber-eats@uber.com` (food delivery)
   - Airlines: `americanairlines.com`, `united.com`, `delta.com`, `southwest.com`, etc.

### Phase 4: Excel Report Generation
1. **Template loading** — Copy the blank template, preserve all formulas and formatting
2. **Cell mapping** — Map expense data to the correct cells:
   - Header: Purpose → C4, Name → C10, Dates → H6/H7
   - Each expense → correct row (starting row 16 on Pg1, row 15 on Pg2/Pg3)
   - Amount → correct category column (E=Airfare, F=Lodging, G=Meals, H=Transport, etc.)
   - Auto-overflow to Page 2/3 when Page 1 fills up (27 rows)
3. **Report preview** — Endpoint to generate and return the Excel for download/preview
4. **Formula preservation** — Ensure SUM formulas and mileage calculations remain intact

### Phase 5: Review & Send Flow
1. **Trip dashboard** — List all trips, their status, expense count, total amount
2. **Expense review page** — Table of all expenses for a trip:
   - Edit extracted data (date, amount, category, description)
   - View/download original receipt
   - Delete expenses
   - Add manual expenses (no receipt)
3. **Report preview** — Generate and show the filled Excel before sending
4. **Send to HR** —
   - Generate final Excel file
   - Compose email with configurable subject/body template
   - Attach the Excel + all original receipt files (PDFs, images)
   - Create Gmail draft first → user reviews in-app → clicks "Send"
   - Mark trip as "sent"

### Phase 6: Frontend UI
1. **Layout** — Simple sidebar navigation: Trips, Upload Receipt, Email Filters, Settings
2. **Trip Management** — Create trip, set date range/purpose, view expenses
3. **Upload Flow** — Drag-and-drop or camera capture → shows extracted data → confirm
4. **Gmail Status** — Show connected account, last check time, "Check Now" button
5. **Review & Send** — Preview expenses table, download Excel preview, send button
6. **Settings** — HR email, employee info, Gmail connection, email filter management

## Key Design Decisions

1. **Why SQLite?** — Zero setup, file-based, perfect for a single-user app. Easy to back up (it's just a file). Can migrate to PostgreSQL later if needed for multi-user.

2. **Why hybrid OCR?** — Digital PDFs (Uber, airlines) have clean extractable text — Tesseract or even pdf-parse alone handles these well. Photo receipts from restaurants need Claude Vision's understanding of messy handwriting, faded ink, etc. This saves API costs while maintaining accuracy.

3. **Why Gmail draft first?** — You said you want to review before sending. Creating a draft lets you see exactly what HR will receive, make last-minute edits to the email body, and feel confident before clicking send.

4. **Excel formula preservation** — The template has SUM formulas and mileage calculations. We use exceljs which can read/write while keeping formulas intact, so the spreadsheet remains fully functional when HR opens it.

5. **Per-trip reports** — Each office visit gets its own report. The app tracks which trip each expense belongs to, and generates a separate Excel file per trip.

## File Structure
```
ExpenseReport/
├── server/
│   ├── src/
│   │   ├── index.ts              # Express app entry point
│   │   ├── config.ts             # Environment config
│   │   ├── db/
│   │   │   ├── schema.ts         # SQLite schema + migrations
│   │   │   └── connection.ts     # DB connection
│   │   ├── routes/
│   │   │   ├── trips.ts          # Trip CRUD
│   │   │   ├── expenses.ts       # Expense CRUD
│   │   │   ├── receipts.ts       # Upload + OCR
│   │   │   ├── gmail.ts          # OAuth + email monitoring
│   │   │   └── reports.ts        # Excel generation + send
│   │   ├── services/
│   │   │   ├── ocr.ts            # Hybrid OCR (Tesseract + Claude)
│   │   │   ├── pdf-parser.ts     # PDF text extraction
│   │   │   ├── categorizer.ts    # Auto-categorize expenses
│   │   │   ├── excel.ts          # Excel template population
│   │   │   ├── gmail.ts          # Gmail API client
│   │   │   └── email-sender.ts   # Compose + send via Gmail
│   │   └── middleware/
│   │       └── upload.ts         # Multer config for file uploads
│   ├── package.json
│   └── tsconfig.json
├── client/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx     # Trip list
│   │   │   ├── TripDetail.tsx    # Expenses for a trip
│   │   │   ├── Upload.tsx        # Receipt upload
│   │   │   ├── EmailFilters.tsx  # Manage sender/label filters
│   │   │   └── Settings.tsx      # User config
│   │   ├── components/
│   │   │   ├── ExpenseTable.tsx
│   │   │   ├── ReceiptViewer.tsx
│   │   │   ├── FileUpload.tsx
│   │   │   └── SendDialog.tsx
│   │   └── api/
│   │       └── client.ts         # API client
│   ├── package.json
│   └── vite.config.ts
├── data/
│   ├── receipts/                 # Stored receipt files
│   ├── reports/                  # Generated Excel reports
│   └── expense-tracker.db       # SQLite database
├── templates/
│   └── expense-report-template.xlsx  # Company template (copied from repo)
├── .env.example
├── .gitignore
└── package.json                  # Root workspace config
```

## Environment Variables (.env)
```
# Gmail OAuth2
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/gmail/callback

# Claude API (for vision OCR on photo receipts)
ANTHROPIC_API_KEY=

# App config
PORT=3001
CLIENT_PORT=5173
HR_EMAIL=
EMPLOYEE_NAME=
EMPLOYEE_DEPARTMENT=
EMPLOYEE_POSITION=
MANAGER_NAME=
```

## Estimated Scope
- ~20-25 files to create
- Backend: ~1500 lines
- Frontend: ~1200 lines
- Total: ~2700 lines of TypeScript/TSX
