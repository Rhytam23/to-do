import { readSheet, type CellValue, type SheetData } from "read-excel-file/node";
import { ImportInputError, type CsvRecord } from "@/features/import/csv";

/*
 * XLSX reading for imports. Pure apart from the parser call: no database. Only the first
 * sheet is read. Every cell becomes text so the same validation as CSV applies.
 */

/** An .xlsx file is a zip archive, so it starts with the zip local-file signature "PK\x03\x04". */
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];

/** Turns one spreadsheet cell into the text the CSV validator expects. */
export function cellToText(value: CellValue | null | undefined): string {
  if (value === null || value === undefined) return "";
  // Date cells come back as Date objects in UTC; a date-only cell is stored as midnight UTC.
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

/** Reads the first sheet of an .xlsx file into records. Blank rows are skipped, like CSV blank lines. */
export async function readXlsxRecords(bytes: Uint8Array): Promise<CsvRecord[]> {
  const isZip = bytes.length >= 4 && ZIP_SIGNATURE.every((b, i) => bytes[i] === b);
  if (!isZip) throw new ImportInputError("This does not look like an Excel (.xlsx) file.");

  let sheet: SheetData;
  try {
    sheet = await readSheet(Buffer.from(bytes));
  } catch {
    throw new ImportInputError("The Excel file could not be read. Save it again as .xlsx and retry.");
  }

  const records: CsvRecord[] = [];
  sheet.forEach((row, index) => {
    const cells = row.map(cellToText);
    // Row numbers are spreadsheet rows, so the header is line 1 as in CSV.
    if (cells.some((c) => c.trim() !== "")) records.push({ line: index + 1, cells });
  });
  return records;
}
