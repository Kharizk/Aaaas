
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

export const normalizeExcelDateToIso = (rawVal: unknown): string => {
  if (rawVal === null || rawVal === undefined || rawVal === '') return '';

  // 1. JS Date instance
  if (rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
    return formatYmd(rawVal.getFullYear(), rawVal.getMonth() + 1, rawVal.getDate());
  }

  // 2. Excel serial date number (e.g. 46387 -> 2026-12-31)
  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
    if (rawVal >= 1 && rawVal <= 2958465) {
      const parsed = XLSX.SSF.parse_date_code(rawVal);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return formatYmd(parsed.y, parsed.m, parsed.d);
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
        return formatYmd(parsed.y, parsed.m, parsed.d);
      }
    }
  }

  // Strip time portion if separated by T or space after a date token
  const datePart = str.split(/[T\s]+/)[0];

  // 4. YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD (supports single-digit month/day)
  const ymdMatch = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    return formatYmd(Number(ymdMatch[1]), Number(ymdMatch[2]), Number(ymdMatch[3]));
  }

  // 5. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (or MM/DD/YYYY when second part > 12)
  const dmyMatch = datePart.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;

    if (p1 > 12 && p2 <= 12) {
      return formatYmd(year, p2, p1);
    }
    if (p2 > 12 && p1 <= 12) {
      return formatYmd(year, p1, p2);
    }
    // Default to DD/MM/YYYY (standard in Arabic/international spreadsheets)
    return formatYmd(year, p2, p1);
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

  // 7. Compact YYYYMMDD (e.g. 20261231)
  const compactMatch = datePart.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactMatch) {
    return formatYmd(Number(compactMatch[1]), Number(compactMatch[2]), Number(compactMatch[3]));
  }

  // 8. Fallback natural date string (e.g. "31 Dec 2026", "Dec 31, 2026")
  const fallbackDate = new Date(str);
  if (!Number.isNaN(fallbackDate.getTime())) {
    return formatYmd(
      fallbackDate.getFullYear(),
      fallbackDate.getMonth() + 1,
      fallbackDate.getDate()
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
