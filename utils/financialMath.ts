import Decimal from 'decimal.js';
import * as XLSX from 'xlsx';

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export const toDec = (value: number | string | null | undefined): Decimal => {
  if (value === null || value === undefined || value === '') return new Decimal(0);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return new Decimal(0);
    return new Decimal(value);
  }
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!cleaned || Number.isNaN(Number(cleaned))) return new Decimal(0);
  try {
    return new Decimal(cleaned);
  } catch {
    return new Decimal(0);
  }
};

export const sumDec = (values: Array<number | string | null | undefined>): Decimal => {
  return values.reduce<Decimal>((acc, v) => acc.plus(toDec(v)), new Decimal(0));
};

export const roundMoney = (val: Decimal | number | string, decimals = 2): number => {
  return toDec(val instanceof Decimal ? val.toString() : val)
    .toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP)
    .toNumber();
};

export const formatMoney = (
  val: Decimal | number | string,
  decimals = 2
): string => {
  const num = roundMoney(val, decimals);
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

export const formatQty = (val: Decimal | number | string): string => {
  const num = toDec(val instanceof Decimal ? val.toString() : val).toNumber();
  return num.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
};

export const calcGrowthPercent = (
  current: Decimal | number,
  previous: Decimal | number
): number | null => {
  const cur = toDec(current instanceof Decimal ? current.toString() : current);
  const prev = toDec(previous instanceof Decimal ? previous.toString() : previous);
  if (prev.lte(0)) return null;
  return cur.minus(prev).dividedBy(prev).times(100).toDecimalPlaces(1).toNumber();
};

export const calcVatSplitFromGross = (
  grossAmount: Decimal | number | string,
  taxRatePercent = 15
): { net: Decimal; vat: Decimal; gross: Decimal } => {
  const gross = toDec(grossAmount instanceof Decimal ? grossAmount.toString() : grossAmount);
  const rate = toDec(taxRatePercent);
  if (rate.lte(0)) {
    return { net: gross, vat: new Decimal(0), gross };
  }
  const divisor = new Decimal(1).plus(rate.dividedBy(100));
  const net = gross.dividedBy(divisor).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const vat = gross.minus(net).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return { net, vat, gross };
};

export const normalizeDateStr = (raw?: string | null): string => {
  if (!raw) return '';
  return raw.slice(0, 10);
};

export const isReturnTxn = (sale: { transactionType?: string; amount?: number }): boolean => {
  return sale.transactionType === 'return' || (sale.amount ?? 0) < 0;
};

export const getGrossSaleAmount = (sale: { totalAmount?: number; amount?: number }): Decimal => {
  if (typeof sale.totalAmount === 'number' && sale.totalAmount > 0) {
    return toDec(sale.totalAmount);
  }
  return toDec(Math.abs(sale.amount || 0));
};

export const getSignedSaleAmount = (sale: {
  transactionType?: string;
  totalAmount?: number;
  amount?: number;
}): Decimal => {
  if (typeof sale.amount === 'number' && sale.amount !== 0) {
    return toDec(sale.amount);
  }
  const abs = getGrossSaleAmount(sale);
  return isReturnTxn(sale) ? abs.negated() : abs;
};

export const getPreviousPeriodRange = (
  dateFrom: string,
  dateTo: string
): { prevFrom: string; prevTo: string } => {
  const start = new Date(`${dateFrom}T00:00:00`);
  const end = new Date(`${dateTo}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { prevFrom: dateFrom, prevTo: dateTo };
  }
  const diffMs = Math.max(0, end.getTime() - start.getTime());
  const daysSpan = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (daysSpan - 1));
  return {
    prevFrom: prevStart.toISOString().slice(0, 10),
    prevTo: prevEnd.toISOString().slice(0, 10),
  };
};

export const exportReportToExcel = (
  rows: Record<string, string | number>[],
  fileName: string,
  sheetName = 'التقرير'
) => {
  if (!rows || rows.length === 0) return false;
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!views'] = [{ rightToLeft: true }];

  const keys = Object.keys(rows[0]);
  ws['!cols'] = keys.map((key) => {
    const maxDataLen = rows.reduce((max, row) => {
      const valStr = row[key] !== undefined && row[key] !== null ? String(row[key]) : '';
      return Math.max(max, valStr.length);
    }, key.length);
    return { wch: Math.min(Math.max(maxDataLen + 5, 14), 44) };
  });

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${fileName}.xlsx`);
  return true;
};

export const exportReportToCsv = (
  headers: string[],
  rows: Array<Array<string | number>>,
  fileName: string
) => {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvBody = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  // UTF-8 BOM ensures Arabic characters render cleanly in Microsoft Excel
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
