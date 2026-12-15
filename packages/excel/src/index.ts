import { readXlsx } from "./xlsx";
import { readFinanceWorkbook, type ReadResult } from "./finance";

export { readXlsx, excelDate, ReadError, type Cell, type Sheet, type Workbook } from "./xlsx";
export { precedingFrom, readFinanceWorkbook, type Deduction, type ReadResult } from "./finance";

/** Reads finance's .xlsx invoice file into the invoice model, plus notes on what was read. */
export const readInvoiceXlsx = (bytes: Uint8Array): ReadResult => readFinanceWorkbook(readXlsx(bytes));
