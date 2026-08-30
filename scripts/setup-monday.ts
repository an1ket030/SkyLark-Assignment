#!/usr/bin/env node
/**
 * One-time Monday.com board setup script.
 *
 * Usage:
 *   npx ts-node --project tsconfig.json scripts/setup-monday.ts
 *
 * What it does:
 * 1. Reads both Excel files from the project root
 * 2. Creates two Monday.com boards: "Deals" and "Work Orders"
 * 3. Creates columns with appropriate types
 * 4. Imports all rows as board items
 *
 * Run this ONCE. Running it again will create duplicate boards.
 * The runtime agent is read-only — it never writes to Monday.com.
 *
 * Prerequisites:
 *   MONDAY_API_TOKEN must be set in .env.local or as an env var.
 *   Excel files must be in the project root: "Deal funnel Data.xlsx", "Work_Order_Tracker Data.xlsx"
 */

import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';
import * as dotenv from 'dotenv';
import dayjs from 'dayjs';

// Load .env.local
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const MONDAY_API_URL = 'https://api.monday.com/v2';
const TOKEN = process.env.MONDAY_API_TOKEN;

if (!TOKEN) {
  console.error('❌ MONDAY_API_TOKEN is not set. Add it to .env.local.');
  process.exit(1);
}

async function gql(query: string, variables?: Record<string, unknown>, maxRetries = 5): Promise<any> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    if (attempt > 0) {
      const backoff = 1000 * Math.pow(2, attempt - 1);
      await sleep(backoff);
    }
    try {
      const res = await fetch(MONDAY_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: TOKEN!,
          'API-Version': '2024-10',
        },
        body: JSON.stringify({ query, variables }),
      });

      if (res.status === 429) {
        const retryAfter = parseInt(res.headers.get('Retry-After') ?? '3', 10) * 1000;
        await sleep(retryAfter);
        continue;
      }

      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status}: ${res.statusText}`);
        continue;
      }

      const text = await res.text();
      let json: { data?: unknown; errors?: Array<{ message: string }> };
      try {
        json = JSON.parse(text);
      } catch {
        lastError = new Error(`Non-JSON response (HTTP ${res.status})`);
        continue;
      }

      if (json.errors?.length) {
        const msg = json.errors.map((e) => e.message).join('; ');
        if (msg.includes('Complexity budget') || msg.includes('rate limit') || msg.includes('Rate limit')) {
          await sleep(3000);
          continue;
        }
        throw new Error(msg);
      }

      return json.data;
    } catch (err) {
      lastError = err as Error;
      if (
        (err as Error).message.includes('ColumnType') ||
        (err as Error).message.includes('not provided')
      ) {
        throw err;
      }
    }
  }
  throw lastError ?? new Error('Max retries exceeded');
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function createBoard(name: string, boardKind: string = 'public'): Promise<string> {
  console.log(`📋 Creating board: "${name}"...`);
  const data = await gql(`
    mutation CreateBoard($name: String!, $kind: BoardKind!) {
      create_board(board_name: $name, board_kind: $kind) {
        id
      }
    }
  `, { name, kind: boardKind }) as { create_board: { id: string } };
  return data.create_board.id;
}

async function createColumn(
  boardId: string,
  title: string,
  columnType: string
): Promise<string> {
  const data = await gql(`
    mutation CreateColumn($boardId: ID!, $title: String!, $columnType: ColumnType!) {
      create_column(board_id: $boardId, title: $title, column_type: $columnType) {
        id
      }
    }
  `, { boardId, title, columnType: columnType.toLowerCase() }) as { create_column: { id: string } };
  return data.create_column.id;
}

async function createItem(
  boardId: string,
  itemName: string,
  columnValues: Record<string, unknown>
): Promise<void> {
  await gql(`
    mutation CreateItem($boardId: ID!, $name: String!, $values: JSON!) {
      create_item(board_id: $boardId, item_name: $name, column_values: $values, create_labels_if_missing: true) {
        id
      }
    }
  `, { boardId, name: itemName, values: JSON.stringify(columnValues) });
}

// Safe date parser for Monday.com YYYY-MM-DD format
function excelSerialToDate(serial: number): string | null {
  if (!serial || isNaN(serial) || serial < 25000 || serial > 60000) return null;
  const epoch = new Date(Date.UTC(1899, 11, 30));
  const d = new Date(epoch.getTime() + Math.floor(serial) * 86400000);
  return d.toISOString().split('T')[0]; // YYYY-MM-DD
}

function parseToMondayDate(val: unknown): string | null {
  if (val === undefined || val === null || val === '' || val === '-' || val === 'N/A' || val === 'null') {
    return null;
  }
  if (typeof val === 'number') {
    return excelSerialToDate(val);
  }
  const str = String(val).trim();
  const num = parseFloat(str);
  if (!isNaN(num) && num > 25000 && num < 60000) {
    return excelSerialToDate(num);
  }
  const d = dayjs(str);
  if (d.isValid() && d.year() >= 2000 && d.year() <= 2035) {
    return d.format('YYYY-MM-DD');
  }
  return null;
}

// Column type mapping based on actual Excel schema
const DEALS_COLUMNS: Array<{ excelHeader: string; mondayTitle: string; mondayType: string }> = [
  { excelHeader: 'Owner code', mondayTitle: 'Owner code', mondayType: 'text' },
  { excelHeader: 'Client Code', mondayTitle: 'Client Code', mondayType: 'text' },
  { excelHeader: 'Deal Status', mondayTitle: 'Deal Status', mondayType: 'status' },
  { excelHeader: 'Close Date (A)', mondayTitle: 'Close Date (A)', mondayType: 'date' },
  { excelHeader: 'Closure Probability', mondayTitle: 'Closure Probability', mondayType: 'status' },
  { excelHeader: 'Masked Deal value', mondayTitle: 'Masked Deal value', mondayType: 'numbers' },
  { excelHeader: 'Tentative Close Date', mondayTitle: 'Tentative Close Date', mondayType: 'date' },
  { excelHeader: 'Deal Stage', mondayTitle: 'Deal Stage', mondayType: 'status' },
  { excelHeader: 'Product deal', mondayTitle: 'Product deal', mondayType: 'text' },
  { excelHeader: 'Sector/service', mondayTitle: 'Sector/service', mondayType: 'dropdown' },
  { excelHeader: 'Created Date', mondayTitle: 'Created Date', mondayType: 'date' },
];

const WO_COLUMNS: Array<{ excelHeader: string; mondayTitle: string; mondayType: string }> = [
  { excelHeader: 'Customer Name Code', mondayTitle: 'Customer Name Code', mondayType: 'text' },
  { excelHeader: 'Serial #', mondayTitle: 'Serial #', mondayType: 'text' },
  { excelHeader: 'Nature of Work', mondayTitle: 'Nature of Work', mondayType: 'status' },
  { excelHeader: 'Last executed month of recurring project', mondayTitle: 'Last executed month of recurring project', mondayType: 'text' },
  { excelHeader: 'Execution Status', mondayTitle: 'Execution Status', mondayType: 'status' },
  { excelHeader: 'Data Delivery Date', mondayTitle: 'Data Delivery Date', mondayType: 'date' },
  { excelHeader: 'Date of PO/LOI', mondayTitle: 'Date of PO/LOI', mondayType: 'date' },
  { excelHeader: 'Document Type', mondayTitle: 'Document Type', mondayType: 'text' },
  { excelHeader: 'Probable Start Date', mondayTitle: 'Probable Start Date', mondayType: 'date' },
  { excelHeader: 'Probable End Date', mondayTitle: 'Probable End Date', mondayType: 'date' },
  { excelHeader: 'BD/KAM Personnel code', mondayTitle: 'BD/KAM Personnel code', mondayType: 'text' },
  { excelHeader: 'Sector', mondayTitle: 'Sector', mondayType: 'dropdown' },
  { excelHeader: 'Type of Work', mondayTitle: 'Type of Work', mondayType: 'text' },
  { excelHeader: 'Is any Skylark software platform part of the client deliverables in this deal?', mondayTitle: 'Is any Skylark software platform part of the client deliverables in this deal?', mondayType: 'text' },
  { excelHeader: 'Last invoice date', mondayTitle: 'Last invoice date', mondayType: 'date' },
  { excelHeader: 'latest invoice no.', mondayTitle: 'latest invoice no.', mondayType: 'text' },
  { excelHeader: 'Amount in Rupees (Excl of GST) (Masked)', mondayTitle: 'Amount in Rupees (Excl of GST) (Masked)', mondayType: 'numbers' },
  { excelHeader: 'Amount in Rupees (Incl of GST) (Masked)', mondayTitle: 'Amount in Rupees (Incl of GST) (Masked)', mondayType: 'numbers' },
  { excelHeader: 'Billed Value in Rupees (Excl of GST.) (Masked)', mondayTitle: 'Billed Value in Rupees (Excl of GST.) (Masked)', mondayType: 'numbers' },
  { excelHeader: 'Billed Value in Rupees (Incl of GST.) (Masked)', mondayTitle: 'Billed Value in Rupees (Incl of GST.) (Masked)', mondayType: 'numbers' },
  { excelHeader: 'Collected Amount in Rupees (Incl of GST.) (Masked)', mondayTitle: 'Collected Amount in Rupees (Incl of GST.) (Masked)', mondayType: 'numbers' },
  { excelHeader: 'Amount to be billed in Rs. (Exl. of GST) (Masked)', mondayTitle: 'Amount to be billed in Rs. (Exl. of GST) (Masked)', mondayType: 'numbers' },
  { excelHeader: 'Amount to be billed in Rs. (Incl. of GST) (Masked)', mondayTitle: 'Amount to be billed in Rs. (Incl. of GST) (Masked)', mondayType: 'numbers' },
  { excelHeader: 'Amount Receivable (Masked)', mondayTitle: 'Amount Receivable (Masked)', mondayType: 'numbers' },
  { excelHeader: 'AR Priority account', mondayTitle: 'AR Priority account', mondayType: 'text' },
  { excelHeader: 'Quantity by Ops', mondayTitle: 'Quantity by Ops', mondayType: 'text' },
  { excelHeader: 'Quantities as per PO', mondayTitle: 'Quantities as per PO', mondayType: 'text' },
  { excelHeader: 'Quantity billed (till date)', mondayTitle: 'Quantity billed (till date)', mondayType: 'text' },
  { excelHeader: 'Balance in quantity', mondayTitle: 'Balance in quantity', mondayType: 'text' },
  { excelHeader: 'Invoice Status', mondayTitle: 'Invoice Status', mondayType: 'status' },
  { excelHeader: 'Expected Billing Month', mondayTitle: 'Expected Billing Month', mondayType: 'text' },
  { excelHeader: 'Actual Billing Month', mondayTitle: 'Actual Billing Month', mondayType: 'text' },
  { excelHeader: 'Actual Collection Month', mondayTitle: 'Actual Collection Month', mondayType: 'text' },
  { excelHeader: 'WO Status (billed)', mondayTitle: 'WO Status (billed)', mondayType: 'text' },
  { excelHeader: 'Collection status', mondayTitle: 'Collection status', mondayType: 'text' },
  { excelHeader: 'Collection Date', mondayTitle: 'Collection Date', mondayType: 'date' },
  { excelHeader: 'Billing Status', mondayTitle: 'Billing Status', mondayType: 'status' },
];

async function setupDealsBoard(xlsxPath: string): Promise<void> {
  console.log('\n=== Setting up Deals Board ===');
  const wb = XLSX.readFile(xlsxPath);
  const sheet = wb.Sheets['Deal tracker'];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  // Filter out header-duplicate rows
  const dataRows = rows.filter(
    (r) => r['Deal Status'] !== 'Deal Status' && r['Deal Stage'] !== 'Deal Stage'
  );

  console.log(`📊 Found ${dataRows.length} data rows`);

  const boardId = await createBoard('Deals');
  console.log(`✅ Board created: ${boardId}`);

  // Create columns
  const columnIds: Record<string, string> = {};
  for (const col of DEALS_COLUMNS) {
    try {
      const id = await createColumn(boardId, col.mondayTitle, col.mondayType);
      columnIds[col.excelHeader] = id;
      process.stdout.write('.');
      await sleep(200); // Rate limit buffer
    } catch (e) {
      console.warn(`\n⚠️  Column "${col.mondayTitle}" skipped: ${(e as Error).message}`);
    }
  }
  console.log('\n✅ Columns created');

  // Import rows
  let imported = 0;
  for (const row of dataRows) {
    const dealName = String(row['Deal Name'] ?? 'Unnamed Deal');
    const colValues: Record<string, unknown> = {};

    for (const col of DEALS_COLUMNS) {
      const rawVal = row[col.excelHeader];
      const colId = columnIds[col.excelHeader];
      if (!colId || rawVal === undefined || rawVal === null || rawVal === '') continue;

      if (col.mondayType === 'date') {
        const dateStr = parseToMondayDate(rawVal);
        if (dateStr) colValues[colId] = { date: dateStr };
      } else if (col.mondayType === 'numbers') {
        const n = parseFloat(String(rawVal));
        if (!isNaN(n)) colValues[colId] = n;
      } else if (col.mondayType === 'status') {
        colValues[colId] = { label: String(rawVal) };
      } else if (col.mondayType === 'dropdown') {
        colValues[colId] = { labels: [String(rawVal)] };
      } else {
        colValues[colId] = String(rawVal);
      }
    }

    try {
      await createItem(boardId, dealName, colValues);
      imported++;
      if (imported % 10 === 0) process.stdout.write(`[${imported}/${dataRows.length}]`);
      await sleep(300);
    } catch (e) {
      console.warn(`\n⚠️  Row "${dealName}" skipped: ${(e as Error).message}`);
    }
  }

  console.log(`\n✅ Deals board setup complete: ${imported}/${dataRows.length} rows imported`);
}

async function setupWorkOrdersBoard(xlsxPath: string): Promise<void> {
  console.log('\n=== Setting up Work Orders Board ===');
  const wb = XLSX.readFile(xlsxPath);
  const sheet = wb.Sheets['work order tracker'];

  // The WO sheet has an empty first row — actual headers are row 2
  const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { range: 1 });

  console.log(`📊 Found ${rawData.length} data rows`);

  const boardId = await createBoard('Work Orders');
  console.log(`✅ Board created: ${boardId}`);

  // Create columns
  const columnIds: Record<string, string> = {};
  for (const col of WO_COLUMNS) {
    try {
      const id = await createColumn(boardId, col.mondayTitle, col.mondayType);
      columnIds[col.excelHeader] = id;
      process.stdout.write('.');
      await sleep(200);
    } catch (e) {
      console.warn(`\n⚠️  Column "${col.mondayTitle}" skipped: ${(e as Error).message}`);
    }
  }
  console.log('\n✅ Columns created');

  // Import rows
  let imported = 0;
  for (const row of rawData) {
    const dealName = String(row['Deal name masked'] ?? 'Unnamed WO');
    const colValues: Record<string, unknown> = {};

    for (const col of WO_COLUMNS) {
      const rawVal = row[col.excelHeader];
      const colId = columnIds[col.excelHeader];
      if (!colId || rawVal === undefined || rawVal === null || rawVal === '') continue;

      if (col.mondayType === 'date') {
        const dateStr = parseToMondayDate(rawVal);
        if (dateStr) colValues[colId] = { date: dateStr };
      } else if (col.mondayType === 'numbers') {
        const n = parseFloat(String(rawVal));
        if (!isNaN(n)) colValues[colId] = n;
      } else if (col.mondayType === 'status') {
        colValues[colId] = { label: String(rawVal) };
      } else if (col.mondayType === 'dropdown') {
        colValues[colId] = { labels: [String(rawVal)] };
      } else {
        colValues[colId] = String(rawVal);
      }
    }

    try {
      await createItem(boardId, dealName, colValues);
      imported++;
      if (imported % 10 === 0) process.stdout.write(`[${imported}/${rawData.length}]`);
      await sleep(300);
    } catch (e) {
      console.warn(`\n⚠️  Row "${dealName}" skipped: ${(e as Error).message}`);
    }
  }

  console.log(`\n✅ Work Orders board setup complete: ${imported}/${rawData.length} rows imported`);
}

async function main() {
  console.log('🚀 Skylark Drones — Monday.com Board Setup');
  console.log('============================================');
  console.log('⚠️  Run this script ONCE. It creates boards and imports all data.');
  console.log('');

  const root = process.cwd();
  const possibleDealsPaths = [
    path.join(root, '..', 'Deal funnel Data.xlsx'),
    path.join(root, 'Deal funnel Data.xlsx'),
    path.resolve('..', 'Deal funnel Data.xlsx'),
    path.resolve('Deal funnel Data.xlsx'),
  ];
  const possibleWoPaths = [
    path.join(root, '..', 'Work_Order_Tracker Data.xlsx'),
    path.join(root, 'Work_Order_Tracker Data.xlsx'),
    path.resolve('..', 'Work_Order_Tracker Data.xlsx'),
    path.resolve('Work_Order_Tracker Data.xlsx'),
  ];

  const dealsFile = possibleDealsPaths.find((p) => fs.existsSync(p));
  const woFile = possibleWoPaths.find((p) => fs.existsSync(p));

  if (!dealsFile) {
    console.error(`❌ Deals file not found. Looked in: ${possibleDealsPaths.join(', ')}`);
    console.error('   Place "Deal funnel Data.xlsx" in the project directory or parent directory.');
    process.exit(1);
  }

  if (!woFile) {
    console.error(`❌ Work Orders file not found. Looked in: ${possibleWoPaths.join(', ')}`);
    console.error('   Place "Work_Order_Tracker Data.xlsx" in the project directory or parent directory.');
    process.exit(1);
  }

  console.log(`📂 Using Deals file: ${dealsFile}`);
  console.log(`📂 Using Work Orders file: ${woFile}`);

  // Check if boards already exist to avoid duplicate work
  const boardsData = (await gql('query { boards(limit: 50) { id name items_page(limit: 5) { items { id } } } }')) as any;
  const existingBoards = boardsData?.boards || [];
  const existingDeals = existingBoards.find((b: any) => b.name === 'Deals' && (b.items_page?.items?.length || 0) > 0);
  const existingWO = existingBoards.find((b: any) => b.name === 'Work Orders' && (b.items_page?.items?.length || 0) > 0);

  if (existingDeals) {
    console.log(`ℹ️  "Deals" board already exists with items (ID: ${existingDeals.id}). Skipping Deals import.`);
  } else {
    // Delete any empty Deals board
    const emptyDeals = existingBoards.filter((b: any) => b.name === 'Deals');
    for (const b of emptyDeals) {
      await gql(`mutation { delete_board(board_id: ${b.id}) { id } }`);
    }
    await setupDealsBoard(dealsFile);
  }

  if (existingWO) {
    console.log(`ℹ️  "Work Orders" board already exists with items (ID: ${existingWO.id}). Skipping Work Orders import.`);
  } else {
    // Delete any empty/broken Work Orders board
    const brokenWO = existingBoards.filter((b: any) => b.name === 'Work Orders');
    for (const b of brokenWO) {
      await gql(`mutation { delete_board(board_id: ${b.id}) { id } }`);
    }
    await setupWorkOrdersBoard(woFile);
  }

  console.log('\n🎉 All done! Both boards are now live on Monday.com.');
  console.log('   You can now run the Next.js app: npm run dev');
}

main().catch((e) => {
  console.error('❌ Setup failed:', e);
  process.exit(1);
});
