
import * as XLSX from 'xlsx';

export const generateExcelTemplate = () => {
  const headers = [
    { 'كود المنتج': 'P-001', 'اسم المنتج': 'مثال منتج 1', 'الوحدة': 'قطعة', 'التصنيف': 'عام' },
    { 'كود المنتج': 'P-002', 'اسم المنتج': 'مثال منتج 2', 'الوحدة': 'كيلو', 'التصنيف': 'حبوب' }
  ];

  const ws = XLSX.utils.json_to_sheet(headers);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "نموذج المنتجات");
  XLSX.writeFile(wb, "نموذج_استيراد_المنتجات.xlsx");
};

export const generateInventoryTemplate = () => {
  const headers = [
    { 
      'كود الصنف': '1001', 
      'اسم الصنف': 'منتج تجريبي', 
      'كمية الكرتون': 5,
      'الكمية': 50, 
      'الوحدة': 'قطعة', 
      'تاريخ الصلاحية': '2026-12-01' 
    },
    { 
      'كود الصنف': '1002', 
      'اسم الصنف': 'منتج آخر', 
      'كمية الكرتون': 2,
      'الكمية': 12, 
      'الوحدة': 'حبة', 
      'تاريخ الصلاحية': '' 
    }
  ];

  const ws = XLSX.utils.json_to_sheet(headers);
  // Adjust column widths
  ws['!cols'] = [{ wch: 15 }, { wch: 30 }, { wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 15 }];
  
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "نموذج الجرد");
  XLSX.writeFile(wb, "نموذج_الجرد_والمخزون.xlsx");
};

export const generateSalesTemplate = () => {
  const headers = [
    { 'التاريخ': new Date().toISOString().split('T')[0], 'اسم الفرع': 'الفرع الرئيسي', 'المبلغ': 1500, 'ملاحظات': 'مبيعات نقدية' },
    { 'التاريخ': new Date().toISOString().split('T')[0], 'اسم الفرع': 'فرع الرياض', 'المبلغ': 2000, 'ملاحظات': 'شامل الضريبة' }
  ];

  const ws = XLSX.utils.json_to_sheet(headers);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "نموذج المبيعات");
  XLSX.writeFile(wb, "نموذج_استيراد_المبيعات.xlsx");
};

export const exportDataToExcel = (data: any[], fileName: string, sheetName: string = "Sheet1") => {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    // Setting column widths for better readability
    const wscols = Object.keys(data[0] || {}).map(() => ({ wch: 20 }));
    ws['!cols'] = wscols;
    XLSX.writeFile(wb, `${fileName}.xlsx`);
};

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export const normalizeDigits = (val: string): string =>
  val
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));

export const normalizeArabicHeader = (header: string): string =>
  normalizeDigits(header || '')
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');

const pad2 = (n: number): string => String(n).padStart(2, '0');

const formatYmd = (year: number, month: number, day: number): string => {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return '';
  if (year < 1900 || year > 2150 || month < 1 || month > 12) return '';
  const maxDay = new Date(year, month, 0).getDate();
  if (day < 1 || day > maxDay) return '';
  return `${year}-${pad2(month)}-${pad2(day)}`;
};

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, january: 1, 'يناير': 1, 'كانون الثاني': 1,
  feb: 2, february: 2, 'فبراير': 2, 'شباط': 2,
  mar: 3, march: 3, 'مارس': 3, 'اذار': 3,
  apr: 4, april: 4, 'ابريل': 4, 'نيسان': 4,
  may: 5, 'مايو': 5, 'ايار': 5,
  jun: 6, june: 6, 'يونيو': 6, 'حزيران': 6,
  jul: 7, july: 7, 'يوليو': 7, 'تموز': 7,
  aug: 8, august: 8, 'اغسطس': 8, 'اب': 8,
  sep: 9, sept: 9, september: 9, 'سبتمبر': 9, 'ايلول': 9,
  oct: 10, october: 10, 'اكتوبر': 10, 'تشرين الاول': 10,
  nov: 11, november: 11, 'نوفمبر': 11, 'تشرين الثاني': 11,
  dec: 12, december: 12, 'ديسمبر': 12, 'كانون الاول': 12,
};

export interface NormalizeExcelDateOptions {
  /** Force every parsed date to the 1st day of its month (YYYY-MM-01) */
  forceFirstOfMonth?: boolean;
}

const finalizeYmd = (
  year: number,
  month: number,
  day: number,
  forceFirstOfMonth?: boolean
): string => {
  const valid = formatYmd(year, month, day);
  if (!valid) return '';
  return forceFirstOfMonth ? formatYmd(year, month, 1) : valid;
};

export const normalizeExcelDateToIso = (
  rawVal: unknown,
  options?: NormalizeExcelDateOptions
): string => {
  const forceFirst = Boolean(options?.forceFirstOfMonth);
  if (rawVal === null || rawVal === undefined || rawVal === '') return '';

  // 1. JS Date instance
  if (rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
    return finalizeYmd(rawVal.getFullYear(), rawVal.getMonth() + 1, rawVal.getDate(), forceFirst);
  }

  // 2. Excel serial date number (e.g. 46387 -> 2026-12-31)
  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
    if (rawVal >= 1 && rawVal <= 2958465) {
      const parsed = XLSX.SSF.parse_date_code(rawVal);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return finalizeYmd(parsed.y, parsed.m, parsed.d, forceFirst);
      }
    }
    return '';
  }

  const str = normalizeDigits(String(rawVal)).trim();
  if (!str) return '';

  // 3. Numeric string representing an Excel serial date (e.g. "46387" or "46387.0")
  if (/^\d{4,6}(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (num >= 20000 && num <= 80000) {
      const parsed = XLSX.SSF.parse_date_code(num);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return finalizeYmd(parsed.y, parsed.m, parsed.d, forceFirst);
      }
    }
  }

  // 3b. ISO timestamp with explicit timezone offset and non-midnight time (e.g. local midnight shifted into previous UTC day)
  const isoTzMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i);
  if (isoTzMatch) {
    const hh = Number(isoTzMatch[4]);
    const mm = Number(isoTzMatch[5]);
    if (hh !== 0 || mm !== 0) {
      const localDt = new Date(str);
      if (!Number.isNaN(localDt.getTime())) {
        return finalizeYmd(localDt.getFullYear(), localDt.getMonth() + 1, localDt.getDate(), forceFirst);
      }
    }
    return finalizeYmd(Number(isoTzMatch[1]), Number(isoTzMatch[2]), Number(isoTzMatch[3]), forceFirst);
  }

  // Normalize spaces around separators like "05 / 2026" -> "05/2026" before splitting off time
  const compactSepStr = str.replace(/\s*([-/.])\s*/g, '$1');
  const datePart = compactSepStr.split(/[T\s]+/)[0];

  // 4. YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD (supports single-digit month/day)
  const ymdMatch = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    return finalizeYmd(Number(ymdMatch[1]), Number(ymdMatch[2]), Number(ymdMatch[3]), forceFirst);
  }

  // 5. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (or MM/DD/YYYY when second part > 12)
  const dmyMatch = datePart.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;

    if (p1 > 12 && p2 <= 12) {
      return finalizeYmd(year, p2, p1, forceFirst);
    }
    if (p2 > 12 && p1 <= 12) {
      return finalizeYmd(year, p1, p2, forceFirst);
    }
    // Default to DD/MM/YYYY (standard in Arabic/international spreadsheets)
    return finalizeYmd(year, p2, p1, forceFirst);
  }

  // 6. Month/Year only (MM/YYYY, YYYY/MM, or MM/YY) -> first day of that month (01)
  const myMatch = datePart.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (myMatch) {
    const month = Number(myMatch[1]);
    const year = Number(myMatch[2]);
    if (month >= 1 && month <= 12) {
      return formatYmd(year, month, 1);
    }
  }
  const ymMatch = datePart.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (ymMatch) {
    const year = Number(ymMatch[1]);
    const month = Number(ymMatch[2]);
    if (month >= 1 && month <= 12) {
      return formatYmd(year, month, 1);
    }
  }
  const myShortMatch = datePart.match(/^(\d{1,2})[-/.](\d{2})$/);
  if (myShortMatch) {
    const month = Number(myShortMatch[1]);
    const year = 2000 + Number(myShortMatch[2]);
    if (month >= 1 && month <= 12) {
      return formatYmd(year, month, 1);
    }
  }

  // 6b. Named month + year (e.g. "May-26", "May 2026", "26-May", "مايو 2026")
  const normText = normalizeArabicHeader(str).replace(/[-/.]+/g, ' ').trim();
  const namedMonthFirst = normText.match(/^([a-z\u0600-\u06FF\s]+?)\s+(\d{2}|\d{4})$/);
  if (namedMonthFirst) {
    const month = MONTH_NAME_MAP[namedMonthFirst[1].trim()];
    if (month) {
      let year = Number(namedMonthFirst[2]);
      if (year < 100) year += 2000;
      return formatYmd(year, month, 1);
    }
  }
  const namedYearFirst = normText.match(/^(\d{2}|\d{4})\s+([a-z\u0600-\u06FF\s]+)$/);
  if (namedYearFirst) {
    const month = MONTH_NAME_MAP[namedYearFirst[2].trim()];
    if (month) {
      let year = Number(namedYearFirst[1]);
      if (year < 100) year += 2000;
      return formatYmd(year, month, 1);
    }
  }

  // 7. Compact YYYYMMDD (e.g. 20261231)
  const compactMatch = datePart.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactMatch) {
    return finalizeYmd(Number(compactMatch[1]), Number(compactMatch[2]), Number(compactMatch[3]), forceFirst);
  }

  // 8. Fallback natural date string (e.g. "31 Dec 2026", "Dec 31, 2026")
  const fallbackDate = new Date(str);
  if (!Number.isNaN(fallbackDate.getTime())) {
    return finalizeYmd(
      fallbackDate.getFullYear(),
      fallbackDate.getMonth() + 1,
      fallbackDate.getDate(),
      forceFirst
    );
  }

  return '';
};

export const parseExcelFile = (file: File): Promise<any[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: 'array', cellDates: false });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        
        // Read raw 2D matrix so Excel serial numbers are preserved accurately
        const rawData = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });
        
        if (rawData.length === 0) {
            resolve([]);
            return;
        }

        // Detect actual header row (skip empty rows or single-cell title banners)
        let headerRowIdx = 0;
        const scanLimit = Math.min(rawData.length, 10);
        for (let i = 0; i < scanLimit; i++) {
            const row = rawData[i];
            if (!Array.isArray(row)) continue;
            const nonEmpty = row.filter(cell => String(cell ?? '').trim() !== '').length;
            if (nonEmpty >= 2) {
                headerRowIdx = i;
                break;
            }
        }

        const headers = (rawData[headerRowIdx] || []).map(h => (h !== null && h !== undefined ? String(h).trim() : ''));
        const rows = rawData.slice(headerRowIdx + 1);

        const jsonData = rows
            .filter((row: any) => Array.isArray(row) && row.some(cell => String(cell ?? '').trim() !== ''))
            .map((row: any) => {
                const obj: any = {};
                headers.forEach((header, index) => {
                    if (header) {
                        obj[header] = row[index];
                    }
                });
                return obj;
            });

        resolve(jsonData);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};
