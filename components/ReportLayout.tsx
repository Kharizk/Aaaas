import React, { useMemo } from 'react';
import { useSystemSettings } from './SystemSettingsContext';

interface ReportLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  showSignatures?: boolean;
  showHeader?: boolean;
  orientation?: 'portrait' | 'landscape';
  branchName?: string;
  dateRange?: string;
  printOnly?: boolean;
}

export const ReportLayout: React.FC<ReportLayoutProps> = ({
  title,
  subtitle,
  children,
  showSignatures = true,
  showHeader = true,
  orientation = 'portrait',
  branchName,
  dateRange,
  printOnly = false,
}) => {
  const { settings } = useSystemSettings();
  const orgName = settings.orgName || 'مؤسسة المدير برو التجارية';
  const taxNumber = settings.taxNumber || '';
  const taxRate = settings.taxRate ?? 15;
  const invoiceTerms = settings.invoiceTerms || '';
  const logoUrl = settings.receiptLogo || null;

  const docRef = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear().toString().slice(-2);
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const hash = Math.abs(
      Array.from(`${title}-${dateRange || ''}-${branchName || ''}`).reduce(
        (acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0,
        17
      )
    )
      .toString(16)
      .toUpperCase()
      .slice(0, 4)
      .padStart(4, '0');
    return `RPT-${y}${m}${d}-${hash}`;
  }, [title, dateRange, branchName]);

  const currentDate = new Date().toLocaleDateString('ar-SA');
  const currentTime = new Date().toLocaleTimeString('ar-SA', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className={`report-container printable ${
        printOnly
          ? 'print:bg-white print:p-0 print:m-0'
          : 'bg-white dark:bg-slate-900 p-6 md:p-10 print:bg-white print:p-0 print:m-0'
      } overflow-visible relative text-right font-sans`}
      dir="rtl"
    >
      {showHeader && (
        <div className={`report-header mb-6 print:mb-5 ${printOnly ? 'hidden print:block' : ''}`}>
          <div className="h-1.5 w-full bg-sap-primary mb-5 print:mb-4" />

          <div className="flex justify-between items-start gap-6 pb-4 border-b border-slate-200 print:border-slate-300">
            {/* Start: Company Info + Logo */}
            <div className="flex items-start gap-4">
              {logoUrl && (
                <div className="w-14 h-14 rounded-lg border border-slate-200 bg-white p-1.5 flex items-center justify-center shrink-0">
                  <img
                    src={logoUrl}
                    alt={orgName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
              <div className="space-y-1">
                <h1 className="text-xl print:text-lg font-black text-slate-900 dark:text-white print:text-black leading-tight">
                  {orgName}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600 print:text-slate-700">
                  {taxNumber && (
                    <>
                      <span className="tabular-nums">الرقم الضريبي: {taxNumber}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="tabular-nums">ضريبة القيمة المضافة: {taxRate}%</span>
                </div>
              </div>
            </div>

            {/* End: Document Metadata */}
            <div className="text-left space-y-1 shrink-0">
              <div className="text-xs font-black text-slate-900 dark:text-white print:text-black font-mono tabular-nums">
                {docRef}
              </div>
              <div className="text-[11px] text-slate-500 print:text-slate-700 font-medium tabular-nums">
                {currentDate} · {currentTime}
              </div>
            </div>
          </div>

          {/* Context Bar */}
          <div className="flex flex-wrap justify-between items-center py-2 px-1 mt-1 text-[11px] font-bold text-slate-600 print:text-slate-800 border-b border-slate-200 print:border-slate-300">
            <div className="flex flex-wrap items-center gap-3">
              {branchName && <span>الفرع: {branchName}</span>}
              {branchName && dateRange && <span aria-hidden="true">·</span>}
              {dateRange && <span className="tabular-nums">الفترة: {dateRange}</span>}
            </div>
            <span className="text-slate-500 print:text-slate-700">كشف معتمد</span>
          </div>
        </div>
      )}

      {/* Report Document Title */}
      <div className={`text-center mb-6 print:mb-4 ${printOnly ? 'hidden print:block' : ''}`}>
        <h2 className="text-xl print:text-lg font-black text-slate-900 dark:text-white print:text-black inline-block border-b-2 border-sap-secondary pb-1">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs font-semibold text-slate-500 print:text-slate-700 mt-1.5 tabular-nums">
            {subtitle}
          </p>
        )}
      </div>

      {/* Main Content */}
      <div className={`report-body ${printOnly ? '' : 'min-h-[320px]'} print:min-h-0`}>
        {children}
      </div>

      {showSignatures && (
        <div
          className={`mt-12 print:mt-8 pt-6 border-t border-slate-200 print:border-slate-300 break-inside-avoid ${
            printOnly ? 'hidden print:block' : ''
          }`}
        >
          {invoiceTerms && (
            <div className="mb-6 text-[11px] text-slate-600 print:text-slate-700 text-center px-6 whitespace-pre-wrap">
              <strong>ملاحظات وشروط:</strong> {invoiceTerms}
            </div>
          )}
          <div className="grid grid-cols-3 gap-6 px-4 print:px-0">
            <div className="text-center">
              <div className="mb-8 text-xs font-bold text-slate-500 print:text-slate-700">
                المحاسب / المعد
              </div>
              <div className="border-b border-slate-300 w-36 mx-auto" />
            </div>

            <div className="text-center">
              <div className="mb-3 text-xs font-bold text-slate-500 print:text-slate-700">
                الختم الرسمي
              </div>
              <div className="w-16 h-16 border border-dashed border-slate-300 rounded-full mx-auto" />
            </div>

            <div className="text-center">
              <div className="mb-8 text-xs font-bold text-slate-800 print:text-black">
                اعتماد الإدارة
              </div>
              <div className="border-b border-slate-300 w-36 mx-auto" />
            </div>
          </div>

          <div className="mt-6 text-center">
            <p className="text-[10px] text-slate-400 print:text-slate-600 tabular-nums">
              {orgName} · مستند صادر آلياً بتاريخ {currentDate}
            </p>
          </div>
        </div>
      )}

      <style>{`
        @page { size: A4 ${orientation}; margin: 10mm; }
        @media print {
          html, body {
            height: auto !important;
            overflow: visible !important;
            background: white !important;
            color: black !important;
          }
          .report-container {
            width: 100% !important;
            padding: 0 !important;
            background: white !important;
            color: black !important;
          }
          table { width: 100% !important; border-collapse: collapse !important; }
          th {
            background-color: #F3F4F6 !important;
            color: #111827 !important;
            font-weight: 800 !important;
            border: 1px solid #D1D5DB !important;
          }
          td {
            border: 1px solid #E5E7EB !important;
            color: #111827 !important;
          }
        }
      `}</style>
    </div>
  );
};
