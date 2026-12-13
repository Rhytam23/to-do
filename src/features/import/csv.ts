/**
 * RFC 4180 style CSV parsing for imports. Pure: no I/O, no database.
 *
 * Supported: quoted fields, doubled quotes ("") inside quoted fields, commas and
 * newlines inside quotes, CRLF and LF line endings, a leading UTF-8 BOM, blank
 * lines (skipped), and ragged rows (short rows are padded by the caller).
 */

export const MAX_IMPORT_BYTES = 1024 * 1024; // 1 MB
export const MAX_IMPORT_ROWS = 2000; // data rows, not counting the header

/** Thrown for any input the importer cannot accept. The message is safe to show to the user. */
export class ImportInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportInputError";
  }
}

export interface CsvRecord {
  /** 1-based physical line where the record starts. The header is line 1, like a spreadsheet row. */
  line: number;
  cells: string[];
}

/** Decodes uploaded bytes as UTF-8 and rejects anything that is clearly not text. */
export function decodeCsvBytes(bytes: Uint8Array): string {
  if (bytes.byteLength > MAX_IMPORT_BYTES) {
    throw new ImportInputError("The file is larger than 1 MB.");
  }
  // NUL bytes never appear in CSV text; their presence means a binary file.
  if (bytes.includes(0)) {
    throw new ImportInputError("This does not look like a CSV file.");
  }
  try {
    // fatal: invalid UTF-8 throws. ignoreBOM is false (the default), so a leading BOM is removed.
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ImportInputError("The file must be UTF-8 encoded text.");
  }
}

/**
 * Parses CSV text into records. Empty lines are skipped. Field values are not trimmed
 * here; validation decides what to trim.
 */
export function parseCsv(input: string): CsvRecord[] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const records: CsvRecord[] = [];

  let cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;

  const finishRecord = () => {
    // A line with nothing but empty or whitespace cells is a blank line.
    if (cells.some((c) => c.trim() !== "")) {
      records.push({ line: recordLine, cells });
    }
    cells = [];
    cell = "";
    recordLine = line;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell === "") {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      cells.push(cell);
      line++;
      finishRecord(); // pushes the finished record, then starts the next one on the new line
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    throw new ImportInputError("A quoted field is missing its closing quote.");
  }
  if (cell !== "" || cells.length > 0) {
    cells.push(cell);
    finishRecord();
  }
  return records;
}

/** Splits a file into its header and data records and enforces the row limit. */
export function readCsvTable(text: string): { headers: string[]; rows: CsvRecord[] } {
  return tableFromRecords(parseCsv(text));
}

/** Shared by CSV and XLSX: the first record is the header, the rest are data rows. */
export function tableFromRecords(records: CsvRecord[]): { headers: string[]; rows: CsvRecord[] } {
  if (records.length === 0) {
    throw new ImportInputError("The file is empty.");
  }
  const [header, ...rows] = records;
  if (rows.length === 0) {
    throw new ImportInputError("The file has a header row but no data rows.");
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new ImportInputError(`A file can have at most ${MAX_IMPORT_ROWS} rows. This one has ${rows.length}.`);
  }
  const headers = header.cells.map((h, i) => h.trim() || `Column ${i + 1}`);
  return { headers, rows };
}

/** Returns the cell at index, or "" for a short (ragged) row. */
export function cellAt(cells: string[], index: number): string {
  return index < cells.length ? cells[index] : "";
}
