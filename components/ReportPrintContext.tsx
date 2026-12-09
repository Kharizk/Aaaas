import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  Printer,
  SlidersHorizontal,
  RotateCcw,
  RectangleVertical,
  RectangleHorizontal,
  X,
} from 'lucide-react';

export interface ReportPrintSettings {
  showHeader: boolean;
  showTitle: boolean;
  showSignatures: boolean;
  orientation: 'portrait' | 'landscape';
  density: 'normal' | 'compact';
  topMarginMm: number;
}

const DEFAULT_REPORT_PRINT_SETTINGS: ReportPrintSettings = {
  showHeader: true,
  showTitle: true,
  showSignatures: true,
  orientation: 'portrait',
  density: 'normal',
  topMarginMm: 10,
};

const STORAGE_KEY = 'sf_report_print_settings_v1';

interface ReportPrintContextValue {
  settings: ReportPrintSettings;
  updateSettings: (patch: Partial<ReportPrintSettings>) => void;
  resetSettings: () => void;
}

const ReportPrintContext = createContext<ReportPrintContextValue | null>(null);

export const ReportPrintProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<ReportPrintSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_REPORT_PRINT_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore invalid localStorage
    }
    return DEFAULT_REPORT_PRINT_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore quota errors
    }
  }, [settings]);

  const updateSettings = (patch: Partial<ReportPrintSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_REPORT_PRINT_SETTINGS);
  };

  return (
    <ReportPrintContext.Provider value={{ settings, updateSettings, resetSettings }}>
      {children}
    </ReportPrintContext.Provider>
  );
};

export const useReportPrintSettings = (): ReportPrintContextValue => {
  const ctx = useContext(ReportPrintContext);
  const [fallback, setFallback] = useState<ReportPrintSettings>(DEFAULT_REPORT_PRINT_SETTINGS);

  if (ctx) return ctx;

  return {
    settings: fallback,
    updateSettings: (patch) => setFallback((prev) => ({ ...prev, ...patch })),
    resetSettings: () => setFallback(DEFAULT_REPORT_PRINT_SETTINGS),
  };
};

interface ReportPrintToolbarProps {
  reportTitle?: string;
  onPrint?: () => void;
  compact?: boolean;
}

export const ReportPrintToolbar: React.FC<ReportPrintToolbarProps> = ({
  reportTitle,
  onPrint = () => window.print(),
  compact = false,
}) => {
  const { settings, updateSettings, resetSettings } = useReportPrintSettings();
  const [showMore, setShowMore] = useState(false);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 print:hidden relative">
      {!compact && (
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 min-w-0">
          <Printer size={15} className="text-sap-primary shrink-0" />
          <span className="font-black text-slate-900 dark:text-white truncate">
            {reportTitle || 'إعدادات طباعة التقرير'}
          </span>
          <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
            {settings.showHeader ? 'مع الترويسة' : 'بدون ترويسة'} ·{' '}
            {settings.orientation === 'portrait' ? 'عمودي' : 'أفقي'}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 mr-auto">
        {/* Direct Header Toggle */}
        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap select-none">
          <input
            type="checkbox"
            checked={settings.showHeader}
            onChange={(e) => updateSettings({ showHeader: e.target.checked })}
            className="rounded accent-sap-primary"
          />
          <span>إظهار الترويسة</span>
        </label>

        {/* Direct Signatures Toggle */}
        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap select-none">
          <input
            type="checkbox"
            checked={settings.showSignatures}
            onChange={(e) => updateSettings({ showSignatures: e.target.checked })}
            className="rounded accent-sap-primary"
          />
          <span>التوقيعات</span>
        </label>

        {/* Orientation Toggle */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700">
          <button
            type="button"
            onClick={() => updateSettings({ orientation: 'portrait' })}
            title="طباعة عمودية (Portrait)"
            className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
              settings.orientation === 'portrait'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <RectangleVertical size={13} />
            <span>عمودي</span>
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ orientation: 'landscape' })}
            title="طباعة أفقية للجداول العريضة (Landscape)"
            className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
              settings.orientation === 'landscape'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <RectangleHorizontal size={13} />
            <span>أفقي</span>
          </button>
        </div>

        {/* Advanced Print Popover Trigger */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              showMore
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>خيارات الورق</span>
          </button>

          {showMore && (
            <div className="absolute top-full left-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-4 z-[60] space-y-3.5 text-right">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  تخصيص صفحة الطباعة
                </span>
                <button
                  type="button"
                  onClick={() => setShowMore(false)}
                  aria-label="إغلاق"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span>إظهار ترويسة المنشأة</span>
                  <input
                    type="checkbox"
                    checked={settings.showHeader}
                    onChange={(e) => updateSettings({ showHeader: e.target.checked })}
                    className="rounded accent-sap-primary"
                  />
                </label>

                <label className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span>إظهار عنوان التقرير</span>
                  <input
                    type="checkbox"
                    checked={settings.showTitle}
                    onChange={(e) => updateSettings({ showTitle: e.target.checked })}
                    className="rounded accent-sap-primary"
                  />
                </label>

                <label className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span>إظهار التوقيعات والختم</span>
                  <input
                    type="checkbox"
                    checked={settings.showSignatures}
                    onChange={(e) => updateSettings({ showSignatures: e.target.checked })}
                    className="rounded accent-sap-primary"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <span className="block text-[11px] font-bold text-slate-500">كثافة الجداول والخط</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => updateSettings({ density: 'normal' })}
                    className={`py-1 rounded text-[11px] font-bold transition-colors ${
                      settings.density === 'normal'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    مريح
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ density: 'compact' })}
                    className={`py-1 rounded text-[11px] font-bold transition-colors ${
                      settings.density === 'compact'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    مضغوط (جداول طويلة)
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500">
                    الهامش العلوي (للورق الرسمي)
                  </span>
                  <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    {settings.topMarginMm} mm
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: 'عادي (10mm)', val: 10 },
                    { label: 'متوسط (25mm)', val: 25 },
                    { label: 'كبير (38mm)', val: 38 },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => updateSettings({ topMarginMm: opt.val })}
                      className={`py-1 px-1.5 rounded text-[10px] font-bold border transition-colors ${
                        settings.topMarginMm === opt.val
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={resetSettings}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1"
                >
                  <RotateCcw size={12} />
                  <span>استعادة الافتراضي</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMore(false);
                    onPrint();
                  }}
                  className="px-3 py-1 bg-sap-primary text-white rounded-md text-[11px] font-black"
                >
                  طباعة الآن
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onPrint}
          className="px-3.5 py-1.5 bg-sap-primary hover:bg-sap-primary-hover text-white rounded-lg text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Printer size={14} />
          <span>طباعة التقرير</span>
        </button>
      </div>
    </div>
  );
};
