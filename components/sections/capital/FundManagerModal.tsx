// Extracted from Ai-khazena (Rezora capital) — screen/logic copied as-is;
// only imports and identity colors adapted to the unified app (palm/gold/ivory).
import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Printer, Plus, Trash2, AlertCircle, CheckCircle2, Layers, History, X, Download, FileText, BookOpen, RotateCcw, Copy, Search, Check, Edit2, ArrowRight, Activity, Calculator } from 'lucide-react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { Input } from './DynamicTable';
import { round2 } from './types';

export const FundManagerModal = ({ fund, field, ledgerEntries, onUpdate, onAdjustFund, onResetFund, onEditHistory, onDeleteHistory, onArchive, onClose, formatNum, showToast, companyName }: any) => {
  const [amount, setAmount] = useState<number | ''>('');
  const [note, setNote] = useState<string>('');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [customDate, setCustomDate] = useState<string>(new Date().toISOString().split('T')[0]);
  
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState<number | ''>('');
  const [editType, setEditType] = useState<'add' | 'sub'>('add');
  const [editNote, setEditNote] = useState<string>('');
  const [editDate, setEditDate] = useState<string>('');
  
  const [historySearchQuery, setHistorySearchQuery] = useState<string>('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'all' | 'in' | 'out'>('all');

  // Advanced Period filters based on customer feedback
  const [startDateFilter, setStartDateFilter] = useState<string>('');
  const [endDateFilter, setEndDateFilter] = useState<string>('');
  const [resetFromStart, setResetFromStart] = useState<boolean>(false);

  // Support Arabic locale date string parsing as well as standard ISO values
  const parseToLocalDate = (dateStr: string): Date => {
    if (!dateStr) return new Date();
    
    // Check if ISO standard
    const parsed = Date.parse(dateStr);
    if (!isNaN(parsed)) {
      return new Date(parsed);
    }

    // Convert Arabic eastern numerals to western numbers
    let normalized = dateStr
      .replace(/[٠۰]/g, '0')
      .replace(/[١۱]/g, '1')
      .replace(/[٢۲]/g, '2')
      .replace(/[٣۳]/g, '3')
      .replace(/[٤۴]/g, '4')
      .replace(/[٥۵]/g, '5')
      .replace(/[٦۶]/g, '6')
      .replace(/[٧۷]/g, '7')
      .replace(/[٨۸]/g, '8')
      .replace(/[٩۹]/g, '9')
      .replace(/١/g, '1')
      .replace(/٢/g, '2')
      .replace(/٣/g, '3')
      .replace(/٤/g, '4')
      .replace(/٥/g, '5')
      .replace(/٦/g, '6')
      .replace(/٧/g, '7')
      .replace(/٨/g, '8')
      .replace(/٩/g, '9');

    normalized = normalized.replace(/[^\d/:\-,\s]/g, '');

    const parts = normalized.split(/[\/\-,\s]+/);
    if (parts.length >= 3) {
      let day = parseInt(parts[0], 10);
      let month = parseInt(parts[1], 10);
      let year = parseInt(parts[2], 10);

      if (parts[0].length === 4) {
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10);
        day = parseInt(parts[2], 10);
      }

      if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
        return new Date(year, month - 1, day, 12, 0, 0); 
      }
    }

    return new Date();
  };

  const isToUs = field === 'pendingFundsOwedToUs';

  // Quick preset notes
  const presetNotes = [
    "سداد دفعة نقداً",
    "تحويل بنكي / بنك الراجحي",
    "تحويل بنكي / بنك الأهلي",
    "دفع عبر الشبكة مدى",
    "خصم خاص / تسوية مالية",
    "مرتجع مبيعات وبضائع",
    "تعديل وتصحيح رصيد",
    "دفعة تحت الحساب"
  ];

  const handleResetFund = () => {
    if (window.confirm('هل أنت متأكد من تصفير هذا الحساب بالكامل وتصفية رصيد العميل؟ هذا الإجراء سيقوم بحذف كافة سجل حركات الحساب بالكامل وتصفير الرصيد.')) {
      onResetFund(field, fund.id);
      setAmount('');
      setNote('');
      showToast('تم تصفير رصيد الحساب وحذف سجل الحركات بالكامل بنجاح', 'success');
    }
  };

  const handleAdd = () => {
    if (amount && Number(amount) > 0) {
      // Create date format that matches EG system but supports the backdated day
      const dateStr = customDate 
        ? new Date(customDate + 'T' + new Date().toTimeString().split(' ')[0]).toLocaleString('ar-EG')
        : new Date().toLocaleString('ar-EG');
        
      onAdjustFund(field, fund.id, Number(amount), 'add', note, dateStr);
      setAmount('');
      setNote('');
      showToast('تم تسجيل إضافة المبلغ للحساب بنجاح', 'success');
    }
  };

  const handleSubtract = () => {
    if (amount && Number(amount) > 0) {
      const newAmount = Number(fund.amount) - Number(amount);
      const dateStr = customDate 
        ? new Date(customDate + 'T' + new Date().toTimeString().split(' ')[0]).toLocaleString('ar-EG')
        : new Date().toLocaleString('ar-EG');

      if (newAmount <= 0) {
        // If settlement reduces balance to 0, ask user or archive it directly
        onClose();
        onArchive(field, fund.id);
        showToast('تم سداد الحساب بالكامل ونقله للأرشيف التفصيلي', 'success');
      } else {
        onAdjustFund(field, fund.id, Number(amount), 'sub', note, dateStr);
        setAmount('');
        setNote('');
        showToast('تم تسجيل سداد/خصم المبلغ وتخفيض المديونية الحالية', 'success');
      }
    }
  };

  const personEntries = fund.isReset ? [] : ledgerEntries.filter((e: any) => e.description.includes(fund.name));
  
  // Process legacy entries that don't have detailed history
  const legacyEntries = personEntries.filter((pe: any) => 
    !fund.history || !fund.history.some((h: any) => h.date.split(' ')[0] === pe.date)
  ).map((pe: any) => {
    // For money owed to US: pe.type === 'in' (received cash) is a reduction (credit), pe.type === 'out' (gave cash) is an addition (debit)
    // For money owed BY US: pe.type === 'out' (paid supplier) is a reduction (debit), pe.type === 'in' (got cash) is an addition (credit)
    let effect = 0;
    let isDebit = false;
    let isCredit = false;

    if (isToUs) {
      if (pe.type === 'in') { // Received cash from customer
        effect = -pe.amount;
        isCredit = true;
      } else { // Gave cash/value to customer
        effect = pe.amount;
        isDebit = true;
      }
    } else {
      if (pe.type === 'out') { // Paid the supplier
        effect = -pe.amount;
        isDebit = true;
      } else { // Got goods/value from supplier
        effect = pe.amount;
        isCredit = true;
      }
    }

    return {
      id: pe.id,
      date: pe.date,
      description: pe.description + ' (سجل مجمع للدفتر)',
      type: pe.type,
      amount: pe.amount,
      note: '',
      isLegacy: true,
      effect,
      isDebit,
      isCredit
    };
  });

  const detailedHistorySum = (fund.history || []).reduce((acc: number, h: any) => {
    return acc + (h.type === 'add' ? h.amount : h.type === 'sub' ? -h.amount : 0);
  }, 0);

  const legacyNet = legacyEntries.reduce((sum: number, le: any) => sum + le.effect, 0);

  // Total recorded net balance from detailed history and legacy
  const totalRecordedSum = round2(detailedHistorySum + legacyNet);

  // Discrepancy with the current total balance
  const openingBalance = round2(Number(fund.amount || 0) - totalRecordedSum);

  // Opening / Starting entry
  const openingEntry = {
    id: 'opening-baseline',
    date: fund.history && fund.history.length > 0 ? fund.history[0].date : (fund.date || new Date().toLocaleDateString('ar-EG')),
    description: 'رصيد سابق / افتتاحي',
    type: 'neutral',
    amount: Math.abs(openingBalance),
    note: 'الرصيد الابتدائي المقيد للحساب لتطابق الإجماليات وعمليات التصفير والتدقيق المالي المحقق',
    isLegacy: false,
    isOpening: true,
    effect: openingBalance,
    isDebit: isToUs ? (openingBalance >= 0) : (openingBalance < 0),
    isCredit: isToUs ? (openingBalance < 0) : (openingBalance >= 0),
  };

  const liveHistoryEntries = (fund.history || []).map((h: any) => {
    const effect = h.type === 'add' ? h.amount : h.type === 'sub' ? -h.amount : 0;
    return {
      id: h.id,
      date: h.date,
      description: h.type === 'add' ? 'إضافة مبلغ' : h.type === 'sub' ? 'خصم / سداد مبلغ' : 'رصيد افتتاحي',
      type: h.type === 'add' ? 'in' : h.type === 'sub' ? 'out' : 'neutral',
      amount: h.amount,
      note: h.note || '',
      isLegacy: false,
      effect,
      isDebit: h.type === 'add',
      isCredit: h.type === 'sub'
    };
  });

  const historyEntries = [
    openingEntry,
    ...legacyEntries,
    ...liveHistoryEntries
  ];

  // Sort chronological ascending to calculate running balance correctly
  const sortedHistoryEntries = [...historyEntries].sort((a, b) => {
    const da = parseToLocalDate(a.date).getTime();
    const db = parseToLocalDate(b.date).getTime();
    return da - db;
  });

  // Calculate bound dates for filter
  const filterFrom = startDateFilter ? new Date(startDateFilter + 'T00:00:00') : null;
  const filterTo = endDateFilter ? new Date(endDateFilter + 'T23:59:59') : null;

  // Split history based on Date selection
  const prePeriodEntries: any[] = [];
  const inPeriodEntries: any[] = [];

  sortedHistoryEntries.forEach((e: any) => {
    const entryDate = parseToLocalDate(e.date);
    if (filterFrom && entryDate < filterFrom) {
      prePeriodEntries.push(e);
    } else if (!filterTo || entryDate <= filterTo) {
      inPeriodEntries.push(e);
    }
  });

  const prePeriodNetEffect = prePeriodEntries.reduce((acc, curr) => acc + curr.effect, 0);

  // If "Reset Balance to Zero" is activated, cumulative tracking starts completely fresh from 0.00
  const startingPeriodBalance = (filterFrom && resetFromStart) ? 0 : prePeriodNetEffect;

  // Let's compute running balances on inside-period entries starting from the baseline
  let runningBalRaw = startingPeriodBalance;
  const computedInPeriodEntries = inPeriodEntries.map((e: any) => {
    runningBalRaw = round2(runningBalRaw + e.effect);
    return {
      ...e,
      runningBalance: runningBalRaw
    };
  });

  // Calculate legacySum and overall stats for raw history
  const legacySum = round2(legacyEntries.reduce((acc: number, item: any) => acc + item.amount, 0));
  const totalIn = round2((fund.history || []).filter((h: any) => h.type === 'add').reduce((acc: number, h: any) => acc + h.amount, 0));
  const totalOut = round2((fund.history || []).filter((h: any) => h.type === 'sub').reduce((acc: number, h: any) => acc + h.amount, 0));

  // Perform search & filters on the filtered historical subset
  const filteredHistory = computedInPeriodEntries.filter((e: any) => {
    const matchesSearch = 
      e.description.toLowerCase().includes(historySearchQuery.toLowerCase()) || 
      e.note.toLowerCase().includes(historySearchQuery.toLowerCase()) || 
      e.amount.toString().includes(historySearchQuery);
      
    const matchesFilter = 
      historyTypeFilter === 'all' || 
      (historyTypeFilter === 'in' && e.type === 'in') || 
      (historyTypeFilter === 'out' && e.type === 'out');
      
    return matchesSearch && matchesFilter;
  });

  // Period-specific statistics
  const periodInflow = inPeriodEntries
    .filter((e) => e.type === 'in' || e.type === 'add')
    .reduce((sum, e) => sum + e.amount, 0);

  const periodOutflow = inPeriodEntries
    .filter((e) => e.type === 'out' || e.type === 'sub')
    .reduce((sum, e) => sum + e.amount, 0);

  const periodEndingBalance = computedInPeriodEntries.length > 0
    ? computedInPeriodEntries[computedInPeriodEntries.length - 1].runningBalance
    : startingPeriodBalance;

  const handleCopy = () => {
    const text = `كشف حساب مالي تفصيلي لفترة محددة: ${fund.name}\n` +
      `نوع الحساب: ${isToUs ? 'ذمم مدينة (أموال لنا في السوق)' : 'ذمم دائنة (أموال معلقة علينا للغير)'}\n` +
      `الفترة الزمنية: من ${startDateFilter || 'البداية'} إلى ${endDateFilter || 'الآن'}\n` +
      `الرصيد الافتتاحي المقيد لبداية الفترة: ${formatNum(startingPeriodBalance)}\n` +
      `إجمالي الزيادات في الفترة (+): ${formatNum(periodInflow)}\n` +
      `إجمالي الخصومات في الفترة (-): ${formatNum(periodOutflow)}\n` +
      `رصيد نهاية الفترة الختامي: ${formatNum(periodEndingBalance)}\n\n` +
      `سجل الحركات التفصيلية:\n` +
      [...computedInPeriodEntries].reverse().map((e: any) => `${e.date} | ${e.type === 'in' ? 'إضافة (+)' : e.type === 'out' ? 'خصم (-)' : 'افتتاحي'} | الحركة: ${e.description} | الملاحظة: ${e.note || 'بلا'} | الرصيد: ${formatNum(e.amount)} | الإجمالي المتراكم: ${formatNum(e.runningBalance)}`).join('\n');
      
    navigator.clipboard.writeText(text);
    showToast('تم نسخ كشف الحساب والتقرير للحافظة بنجاح', 'success');
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      const headingTitle = isToUs ? 'كشف حساب مالي - ديون مستحقة لنا (مدين)' : 'كشف حساب مالي - ديون مستحقة علينا للغير (دائن)';
      const periodStr = `${startDateFilter || 'البداية'} إلى ${endDateFilter || 'الآن'}`;
      
      const statsBlock = `
        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 15px; margin-bottom: 25px; font-family: sans-serif;">
          <div style="border: 1px solid #ddd; padding: 12px; border-radius: 4px; text-align: center; background-color: #fbfbfb;">
            <div style="font-size: 11px; color: #666; margin-bottom: 4px;">رصيد بداية الفترة</div>
            <div style="font-size: 16px; font-weight: bold; color: #444;">${formatNum(startingPeriodBalance)}</div>
          </div>
          <div style="border: 1px solid #ddd; padding: 12px; border-radius: 4px; text-align: center; background-color: #f6fff6; border-color: #c2ecc2;">
            <div style="font-size: 11px; color: #2e7d32; margin-bottom: 4px;">إجمالي الإضافات خلال الفترة (+)</div>
            <div style="font-size: 16px; font-weight: bold; color: #2e7d32;">${formatNum(periodInflow)}</div>
          </div>
          <div style="border: 1px solid #ddd; padding: 12px; border-radius: 4px; text-align: center; background-color: #fff6f6; border-color: #fcc2c2;">
            <div style="font-size: 11px; color: #c62828; margin-bottom: 4px;">إجمالي الخصومات خلال الفترة (-)</div>
            <div style="font-size: 16px; font-weight: bold; color: #c62828;">${formatNum(periodOutflow)}</div>
          </div>
          <div style="border: 1px solid #17365D; padding: 12px; border-radius: 4px; text-align: center; background-color: #eff6ff; border-color: #bfdbfe;">
            <div style="font-size: 11px; color: #17365D; margin-bottom: 4px;">رصيد نهاية الفترة الختامي</div>
            <div style="font-size: 18px; font-weight: bold; color: #17365D;">${formatNum(periodEndingBalance)}</div>
          </div>
        </div>
      `;
      
      printWindow.document.write(`
        <html dir="rtl">
          <head>
            <title>كشف حساب مالي تفصيلي لفترة - ${fund.name}</title>
            <style>
              body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 30px; color: #333; line-height: 1.5; }
              table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px; }
              th, td { border: 1px solid #eee; padding: 10px 12px; text-align: right; }
              th { background-color: #f7f9fa; color: #495057; font-weight: bold; }
              .header-section { display: flex; justify-content: space-between; border-bottom: 3px double #000; padding-bottom: 15px; margin-bottom: 25px; }
              .header-title { font-size: 20px; font-weight: bold; margin: 0; color: #111; }
              .header-meta { font-size: 13px; color: #666; text-align: left; }
              .running-bal { font-weight: bold; color: #245A8C; }
              .badge { display: inline-block; padding: 2px 8px; font-size: 11px; font-weight: bold; border-radius: 3px; }
              .badge-in { background-color: #e8f5e9; color: #2e7d32; }
              .badge-out { background-color: #ffebee; color: #c62828; }
              .footer-signature { display: flex; justify-content: space-between; margin-top: 60px; border-top: 1px solid #eee; padding-top: 20px; }
              .signature-box { text-align: center; width: 40%; }
              .signature-line { height: 1px; width: 150px; border-bottom: 1px dashed #aaa; margin: 25px auto 5px auto; }
              @media print {
                body { padding: 0; }
                .no-print { display: none; }
              }
            </style>
          </head>
          <body>
            <div class="header-section">
              <div>
                <div class="header-title">${headingTitle}</div>
                <div style="font-size: 16px; font-weight: 600; margin-top: 5px; color: #444;">صاحب الحساب: ${fund.name}</div>
                <div style="font-size: 12px; color: #777; margin-top: 3px;">فترة كشف الحساب: ${periodStr}</div>
              </div>
              <div class="header-meta">
                <div>تاريخ الطباعة: ${new Date().toLocaleDateString('ar-EG')}</div>
                <div style="font-size: 16px; font-weight: bold; color: #111; margin-top: 5px; text-align: left;">الرصيد الكلي الحالي: <span dir="ltr">${formatNum(fund.amount)}</span></div>
              </div>
            </div>

            ${statsBlock}
            
            <h3 style="border-bottom: 1px solid #eee; padding-bottom: 8px; margin-top: 25px; font-size: 16px;">سجل حركات الحساب التفصيلية للفترة المحددة</h3>
            <table>
              <thead>
                <tr>
                  <th style="width: 5%;">#</th>
                  <th style="width: 20%;">التاريخ والوقت</th>
                  <th>البيان المالي لحركة الحساب</th>
                  <th style="width: 15%; text-align: left;">عليه (مدين)</th>
                  <th style="width: 15%; text-align: left;">له (دائن)</th>
                  <th style="width: 15%; text-align: left;">الرصيد المتراكم</th>
                </tr>
              </thead>
              <tbody>
                ${computedInPeriodEntries.map((e: any, idx: number) => {
                  const isDebit = isToUs ? (e.type === 'in' || e.type === 'add') : (e.type === 'out' || e.type === 'sub');
                  const isCredit = isToUs ? (e.type === 'out' || e.type === 'sub') : (e.type === 'in' || e.type === 'add');
                  return `
                    <tr>
                      <td>${idx + 1}</td>
                      <td>${e.date}</td>
                      <td>
                        <div><strong>${e.description}</strong></div>
                        ${e.note ? `<div style="font-size: 11px; color: #666; margin-top: 1px;">• ملاحظة: ${e.note}</div>` : ''}
                      </td>
                      <td dir="ltr" style="text-align: left; font-family: monospace; ${isDebit ? 'color: #15803d; font-weight: bold;' : 'color: #94a3b8;'}">${isDebit ? formatNum(e.amount) : '-'}</td>
                      <td dir="ltr" style="text-align: left; font-family: monospace; ${isCredit ? 'color: #b91c1c; font-weight: bold;' : 'color: #94a3b8;'}">${isCredit ? formatNum(e.amount) : '-'}</td>
                      <td dir="ltr" class="running-bal" style="text-align: left; font-family: monospace; font-weight: bold; color: #17365D;">${formatNum(e.runningBalance)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>

            <div class="footer-signature">
              <div class="signature-box">
                <div>توقيع مراجع الحسابات ومسؤول الخزينة</div>
                <div class="signature-line"></div>
              </div>
              <div class="signature-box">
                <div>توقيع صاحب المديونية / الطرف الآخر</div>
                <div class="signature-line"></div>
              </div>
            </div>

            <script>window.print();</script>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  };

  const SecurityStamp = () => (
    <div className="relative w-24 h-24 border-[3px] border-gold-600/30 rounded-full flex flex-col items-center justify-center p-2 text-center select-none rotate-6 opacity-85 hover:opacity-100 transition-opacity">
      <div className="absolute inset-0.5 border border-dashed border-gold-600/40 rounded-full"></div>
      <CheckCircle2 size={14} className="text-gold-600 mb-0.5" />
      <span className="text-[7.5px] font-black text-gold-600 tracking-tight block">مستند معتمد</span>
      <span className="text-[7px] text-slate-500 font-bold block scale-90 mt-0.5">{(companyName || 'مؤسستنا التجارية').slice(0, 20)}</span>
      <span className="text-[6px] text-gold-600 font-bold block mt-0.5 uppercase tracking-widest font-mono">SEAL-SECURE</span>
    </div>
  );

  const handleExportPDF = async () => {
    setIsGeneratingPdf(true);
    showToast('جاري توليد ملف الـ PDF عالي الجودة...', 'success');
    try {
      const element = document.getElementById('account-statement-pdf-target');
      if (!element) {
        throw new Error("Target element not found");
      }
      
      const dataUrl = await toPng(element, {
        quality: 1.0,
        backgroundColor: '#ffffff',
        pixelRatio: 3,
        style: {
          transform: 'none',
        }
      });
      
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      const img = new Image();
      img.src = dataUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      
      const imgWidth = pdfWidth;
      const imgHeight = (img.naturalHeight * pdfWidth) / img.naturalWidth;
      
      let heightLeft = imgHeight;
      let position = 0;
      
      pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
      heightLeft -= pdfHeight;
      
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
        heightLeft -= pdfHeight;
      }
      
      pdf.save(`كشف_حساب_${fund.name}_${new Date().toISOString().slice(0, 10)}.pdf`);
      showToast('تم تحميل كشف الحساب كـ PDF رسمي بنجاح', 'success');
    } catch (err) {
      console.error("PDF generation error:", err);
      showToast('فشل توليد ملف الـ PDF. يرجى المحاولة لاحقاً', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: "100%" }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: "100%" }}
      transition={{ type: "spring", damping: 25, stiffness: 200 }}
      className="fixed inset-0 z-[150] bg-slate-50 flex flex-col overflow-hidden print:bg-white print:text-black print:p-0 selection:bg-slate-200"
    >
      <div className="bg-white w-full h-full flex flex-col shadow-none border-0 transition-all">
        {/* Header Modal */}
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/80 backdrop-blur-md">
          <div className="flex flex-col gap-1">
            <h3 className="font-black text-slate-800 flex items-center gap-2 text-lg">
              <Calculator size={22} className="text-gold-600" /> 
              إدارة كشف حساب: {fund.name}
            </h3>
            <span className={`text-xs font-bold inline-block max-w-fit px-2.5 py-1 rounded-[4px] ${isToUs ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-gold-50 text-gold-600 border border-gold-100'}`}>
              {isToUs ? 'ذمم مدينة (أموال لنا بالخارج)' : 'ذمم دائنة (أموال معلقة مستحقة للغير)'}
            </span>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-700 p-2 bg-slate-100 hover:bg-slate-200 rounded-[8px] transition-colors flex items-center gap-1.5 text-sm font-bold">
            <ArrowRight size={18} /> رجوع
          </button>
        </div>
        
        {/* Split container */}
        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row bg-slate-50">
          
          {/* Right column: Interactive control panel and entries (55% width) */}
          <div className="flex-1 lg:max-w-[55%] h-full overflow-y-auto p-6 space-y-6 border-l border-slate-200">
          
          {/* Section: Interactive Date Range Filtering */}
          <div className="bg-slate-50 p-4 rounded-[12px] border border-slate-200 space-y-3.5 print:hidden">
            <div className="text-xs font-black text-palm-900 flex items-center gap-1.5 uppercase tracking-wider">
              <span>📅 مرشحات وتصفية الفترة الزمنية للحساب</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1.5">من تاريخ:</label>
                <input 
                  type="date" 
                  value={startDateFilter} 
                  onChange={(e) => setStartDateFilter(e.target.value)} 
                  className="w-full bg-white border border-slate-200 rounded-[6px] px-3 py-1.5 text-xs outline-none font-bold text-slate-800 focus:border-palm-800 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1.5">إلى تاريخ:</label>
                <input 
                  type="date" 
                  value={endDateFilter} 
                  onChange={(e) => setEndDateFilter(e.target.value)} 
                  className="w-full bg-white border border-slate-200 rounded-[6px] px-3 py-1.5 text-xs outline-none font-bold text-slate-800 focus:border-palm-800 transition-colors"
                />
              </div>
              <div className="flex items-center gap-3 bg-white border border-slate-200 p-2.5 rounded-[6px] self-end h-[34px]">
                <input 
                  type="checkbox" 
                  id="reset-from-start-checkbox"
                  checked={resetFromStart} 
                  onChange={(e) => setResetFromStart(e.target.checked)} 
                  className="w-4 h-4 text-palm-900 border-slate-300 rounded cursor-pointer accent-palm-900"
                />
                <label htmlFor="reset-from-start-checkbox" className="text-xs font-bold text-slate-700 cursor-pointer select-none">
                  تصفير الرصيد من بداية المدة المحددة
                </label>
              </div>
            </div>
          </div>

          {/* Section: Advanced Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-50 p-4 rounded-[10px] border border-slate-200 text-center flex flex-col justify-between shadow-sm">
              <span className="text-xs text-slate-500 font-extrabold mb-1 block">رصيد أول الفترة</span>
              <span className="text-lg font-black text-slate-700" dir="ltr">{formatNum(startingPeriodBalance)}</span>
            </div>
            
            <div className="bg-emerald-50/50 p-4 rounded-[10px] border border-emerald-100 text-center flex flex-col justify-between shadow-sm">
              <span className="text-xs text-emerald-700 font-extrabold mb-1 block">مضاف الفترة (+)</span>
              <span className="text-lg font-black text-emerald-600" dir="ltr">{formatNum(periodInflow)}</span>
            </div>
            
            <div className="bg-rose-50/50 p-4 rounded-[10px] border border-rose-100 text-center flex flex-col justify-between shadow-sm">
              <span className="text-xs text-rose-700 font-extrabold mb-1 block">مسدد الفترة (-)</span>
              <span className="text-lg font-black text-rose-600" dir="ltr">{formatNum(periodOutflow)}</span>
            </div>

            <div className="bg-palm-50/40 p-4 rounded-[10px] border border-palm-100/60 text-center flex flex-col justify-between shadow-sm">
              <span className="text-xs text-palm-900 font-extrabold mb-1 block">رصيد الفترة الختامي</span>
              <span className="text-lg font-black text-palm-900" dir="ltr">{formatNum(periodEndingBalance)}</span>
            </div>
          </div>

          {/* Section: Save/Update Form */}
          <div className="bg-slate-50 rounded-[10px] p-4 border border-slate-200">
            <h4 className="font-bold text-sm text-slate-700 mb-3 flex items-center gap-1.5">
              <Activity size={16} className="text-palm-800" />
              تسجيل عملية حركة مالية جديدة على الحساب
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              {/* Field: Amount */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">المبلغ المطلوب</label>
                <Input 
                  type="number" 
                  value={amount} 
                  onChange={(e: any) => setAmount(e.target.value === '' ? '' : Number(e.target.value))} 
                  placeholder="0.00" 
                  className="text-center font-bold text-base w-full rounded-[6px]"
                  dir="ltr"
                />
              </div>

              {/* Field: Date Picker */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1 justify-between">
                  <span>تاريخ الحركة المالي</span>
                  <span className="text-[10px] text-slate-400 font-normal">(اختياري للرجعي)</span>
                </label>
                <input 
                  type="date" 
                  value={customDate} 
                  onChange={(e) => setCustomDate(e.target.value)} 
                  className="bg-white border border-ivory-300 shadow-sm w-full rounded-[6px] border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-palm-800/20"
                />
              </div>

              {/* Field: Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">البيان / تفصيل السداد</label>
                <div className="relative">
                  <Input 
                    type="text" 
                    value={note} 
                    onChange={(e: any) => setNote(e.target.value)} 
                    placeholder="سبب الحركة أو الملاحظة..." 
                    className="w-full text-xs rounded-[6px]"
                    list="modal-notes-presets"
                  />
                  <datalist id="modal-notes-presets">
                    {presetNotes.map((preset, idx) => <option key={preset} value={preset} />)}
                  </datalist>
                </div>
              </div>
            </div>

            {/* Quick Presets Buttons row */}
            <div className="mt-3 flex flex-wrap gap-1 items-center">
              <span className="text-[10px] text-slate-400 font-bold ml-1.5">مقترحات شائعة:</span>
              {presetNotes.slice(0, 4).map((preset) => (
                <button
                  key={preset}
                  onClick={() => setNote(preset)}
                  className="text-[10px] px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded text-slate-600 transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>

            {/* Form Submit buttons */}
            <div className="mt-4 flex gap-2 pt-2 border-t border-slate-200">
              <button 
                onClick={handleAdd} 
                disabled={!amount} 
                className="flex-1 bg-palm-800 text-white py-2 px-4 rounded-[6px] font-bold text-sm hover:bg-[#24466E] transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <Plus size={16} /> إضافة للحساب (زيادة الدين)
              </button>
              <button 
                onClick={handleSubtract} 
                disabled={!amount} 
                className="flex-1 bg-red-600 text-white py-2 px-4 rounded-[6px] font-bold text-sm hover:bg-red-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 size={16} /> خصم / استلام سداد عميل (-)
              </button>
            </div>
          </div>

          {/* Section: Interactive Search & Search Filter table */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
              <h4 className="font-bold text-slate-800 flex items-center gap-1.5 text-base">
                <BookOpen size={18} className="text-slate-600" />
                سجل كافة الحركات المالية المفصلة
              </h4>
              
              <div className="flex items-center gap-2">
                <button onClick={handleCopy} className="text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors flex items-center gap-1">
                  <Copy size={15} /> نسخ التقرير
                </button>
                <button onClick={handlePrint} className="text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors flex items-center gap-1 border border-blue-100">
                  <Printer size={15} /> طباعة كشف منسق
                </button>
                <button 
                  onClick={handleExportPDF} 
                  disabled={isGeneratingPdf} 
                  className="text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors flex items-center gap-1 border border-emerald-100 disabled:opacity-50"
                >
                  <Download size={15} /> {isGeneratingPdf ? 'جاري تصدير PDF...' : 'تصدير كـ PDF'}
                </button>
                <button onClick={handleResetFund} className="text-rose-600 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors flex items-center gap-1 border border-rose-100" title="تصفير الحساب">
                  <RotateCcw size={15} /> تصفير الحساب
                </button>
              </div>
            </div>

            {/* Interactive Filters and Inline Search */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none opacity-50">
                  <Search size={14} className="text-slate-500" />
                </div>
                <Input 
                  type="text" 
                  value={historySearchQuery} 
                  onChange={(e: any) => setHistorySearchQuery(e.target.value)} 
                  placeholder="ابحث بالحركة، ملاحظات، أو مبلغ محدد..." 
                  className="w-full pl-3 pr-8 py-1.5 rounded-[6px] text-xs"
                />
              </div>

              <div className="flex rounded-[6px] overflow-hidden border border-slate-200 self-start text-xs font-bold leading-normal shrink-0">
                <button 
                  onClick={() => setHistoryTypeFilter('all')} 
                  className={`px-3 py-1.5 transition-colors ${historyTypeFilter === 'all' ? 'bg-palm-900 text-white bg-palm-900' : 'bg-white hover:bg-slate-100 text-slate-600'}`}
                >
                  الكل
                </button>
                <button 
                  onClick={() => setHistoryTypeFilter('in')} 
                  className={`px-3 py-1.5 transition-colors border-r border-l border-slate-200 ${historyTypeFilter === 'in' ? 'bg-[#17365D] text-white' : 'bg-white hover:bg-slate-100 text-slate-600'}`}
                >
                  الزيادات (+)
                </button>
                <button 
                  onClick={() => setHistoryTypeFilter('out')} 
                  className={`px-3 py-1.5 transition-colors ${historyTypeFilter === 'out' ? 'bg-red-600 text-white' : 'bg-white hover:bg-slate-100 text-slate-600'}`}
                >
                  الخصومات (-)
                </button>
              </div>
            </div>

            {/* Table Container structured scrollable */}
            <div className="border border-slate-200 rounded-[10px] overflow-hidden bg-white shadow-sm max-h-[35vh] overflow-y-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    <th className="p-3 font-semibold text-center w-12">#</th>
                    <th className="p-3 font-semibold w-36">التاريخ والوقت</th>
                    <th className="p-3 font-semibold">تفاصيل الكشف المالي</th>
                    <th className="p-3 font-semibold text-left w-24">عليه (مدين)</th>
                    <th className="p-3 font-semibold text-left w-24">له (دائن)</th>
                    <th className="p-3 font-semibold text-left w-28">الرصيد</th>
                    <th className="p-3 font-semibold text-center w-20">تعديل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...filteredHistory].reverse().map((entry: any, idx: number) => {
                    const isDebit = entry.isDebit;
                    const isCredit = entry.isCredit;
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/50 last:border-0 transition-colors">
                        <td className="p-3 text-center text-xs font-semibold text-slate-400 select-none">
                          {filteredHistory.length - idx}
                        </td>
                        <td className="p-3 text-xs text-slate-500 whitespace-nowrap">
                          {entry.date}
                        </td>
                        <td className="p-3 text-xs">
                          <div className="font-bold text-slate-800">{entry.description}</div>
                          {entry.note ? (
                            <span className="text-slate-500 mt-1 block px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-[4px] max-w-fit font-medium">
                              • {entry.note}
                            </span>
                          ) : null}
                        </td>
                        <td className="p-3 font-semibold text-left whitespace-nowrap" dir="ltr">
                          {editingEntry === entry.id ? (
                            <select 
                              value={editType} 
                              onChange={(e: any) => setEditType(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-[4px] px-2 py-1 text-xs outline-none font-bold text-slate-800"
                            >
                              <option value="add">إضافة (+)</option>
                              <option value="sub">خصم (-)</option>
                            </select>
                          ) : (
                            isDebit ? (
                              <span className="text-emerald-600 font-bold">
                                {formatNum(entry.amount)}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )
                          )}
                        </td>
                        
                        <td className="p-3 font-semibold text-left whitespace-nowrap" dir="ltr">
                          {editingEntry === entry.id ? (
                            <input 
                              type="number" 
                              value={editAmount} 
                              onChange={(e: any) => setEditAmount(e.target.value === '' ? '' : Number(e.target.value))}
                              className="w-20 bg-white border border-slate-200 rounded-[4px] px-1.5 py-1 text-xs outline-none text-left font-bold text-slate-800"
                              placeholder="0.00"
                            />
                          ) : (
                            isCredit ? (
                              <span className="text-rose-600 font-bold">
                                {formatNum(entry.amount)}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )
                          )}
                        </td>

                        <td className="p-3 font-bold text-left text-xs whitespace-nowrap text-blue-600" dir="ltr">
                          {editingEntry === entry.id ? (
                            <span className="text-slate-400">-</span>
                          ) : (
                            formatNum(entry.runningBalance)
                          )}
                        </td>

                        {/* Actions */}
                        <td className="p-3 text-center whitespace-nowrap">
                          {editingEntry === entry.id ? (
                            <div className="flex items-center gap-1.5 justify-center">
                              <button 
                                onClick={() => {
                                  if (editAmount && Number(editAmount) > 0) {
                                    onEditHistory(field, fund.id, entry.id, Number(editAmount), editType, editNote);
                                    setEditingEntry(null);
                                    showToast('تم تعديل الحركة وحفظ البيانات المحدثة', 'success');
                                  }
                                }}
                                className="text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 p-1 rounded-[4px] transition-colors"
                                title="حفظ"
                              >
                                <Check size={14} />
                              </button>
                              <button 
                                onClick={() => setEditingEntry(null)}
                                className="text-slate-400 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 p-1 rounded-[4px] transition-colors"
                                title="إلغاء التعديل"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ) : (
                            (!entry.isLegacy && !entry.isOpening) ? (
                              <div className="flex items-center gap-1.5 justify-center opacity-40 group-hover:opacity-100 hover:opacity-100 transition-opacity">
                                <button 
                                  onClick={() => {
                                    setEditingEntry(entry.id);
                                    setEditAmount(entry.amount);
                                    setEditType(entry.type === 'in' ? 'add' : 'sub');
                                    setEditNote(entry.note || '');
                                  }}
                                  className="text-blue-600 hover:text-blue-800 p-1 hover:bg-blue-50 rounded"
                                  title="تعديل هذا القيد"
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button 
                                  onClick={() => {
                                    if(window.confirm('هل أنت متأكد من حذف هذه الحركة؟')) {
                                      onDeleteHistory(field, fund.id, entry.id);
                                      showToast('تمت إزالة الحركة بالكامل بنجاح', 'success');
                                    }
                                  }}
                                  className="text-rose-500 hover:text-rose-700 p-1 hover:bg-rose-50 rounded"
                                  title="حذف القيد"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-bold">-</span>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  
                  {filteredHistory.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center p-8 bg-slate-50/50">
                        <div className="flex flex-col items-center justify-center text-slate-400 gap-2">
                          <History size={36} className="opacity-40" />
                          <span className="font-bold text-slate-500">لم يتم العثور على أي حركات متطابقة للبحث بالتفصيل</span>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

          </div>

        </div>

        {/* Left column: Live A4 PDF preview (45% width) */}
          <div className="hidden lg:flex lg:w-[45%] h-full bg-slate-100 p-6 overflow-y-auto flex-col items-center gap-4 print:hidden shrink-0">
             <div className="w-full max-w-[500px] flex justify-between items-center bg-transparent shrink-0">
               <span className="text-xs font-black text-palm-900 flex items-center gap-1.5 uppercase tracking-wider">
                 <span>📄 معاينة كشف الحساب المباشر المعتمد (A4)</span>
               </span>
               <button 
                 onClick={handleExportPDF}
                 disabled={isGeneratingPdf}
                 className="bg-emerald-600 hover:bg-[#24466E] bg-[#17365D] text-white border-none py-1.5 px-3.5 rounded-[6px] text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-sm"
               >
                 {isGeneratingPdf ? 'جاري تصدير PDF...' : <><Download size={13} /> تحميل كـ PDF معتمد</>}
               </button>
             </div>
             
             {/* Scaled viewport container */}
             <div className="w-full flex justify-center items-start overflow-y-auto overflow-x-hidden flex-1 py-4">
               <div className="origin-top shrink-0" style={{ transform: 'scale(0.60)', width: '794px', height: `${1123 * 0.60}px`, marginBottom: `${-1123 * 0.40}px` }}>
                 <div className="w-[794px] min-h-[1123px] bg-white text-slate-950 p-10 relative flex flex-col justify-between border border-slate-300 text-right shrink-0" style={{ direction: 'rtl' }} id="account-statement-pdf-target">
                   <div>
                     {/* Company Banner & Letterhead */}
                     <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5 mb-6">
                       <div className="flex items-center gap-3">
                         {/* Modern elegant geometric badge */}
                         <div className="w-12 h-12 bg-slate-900 text-white flex items-center justify-center rounded-[4px] shadow-sm select-none">
                           <Layers size={22} className="text-gold-500" />
                         </div>
                         <div>
                           <div className="text-lg font-black text-slate-900 tracking-tight leading-none">{companyName || 'مؤسسة أعمالي التجارية'}</div>
                           <div className="text-[10px] text-slate-500 font-extrabold mt-1">قسم التدقيق والمراجعة المالية للذمم</div>
                         </div>
                       </div>
                       <div className="text-left">
                         <h2 className="text-xl font-black text-slate-900 leading-none">كشف حساب مالي تفصيلي</h2>
                         <div className="text-[10px] text-slate-500 font-bold mt-2">تاريخ الإصدار: {new Date().toLocaleDateString('ar-EG')}</div>
                         <div className="text-[10px] text-slate-500 font-mono mt-1">REF-ID: REF-{fund.id.slice(0, 6).toUpperCase()}</div>
                       </div>
                     </div>

                     {/* Customer Information Cards */}
                     <div className="grid grid-cols-2 gap-4 mb-6">
                       <div className="bg-slate-50 p-4 rounded-[4px] border border-slate-200">
                         <span className="text-[10px] font-black text-slate-400 block mb-1">بيانات صاحب الحساب / العميل</span>
                         <div className="text-sm font-black text-slate-800">{fund.name}</div>
                         <span className="text-[10px] text-slate-500 mt-1 block">الحالة الحالية: {isToUs ? 'ذمم مدينة (لنا)' : 'ذمم دائنة (علينا)'}</span>
                       </div>
                       <div className="bg-slate-50 p-4 rounded-[4px] border border-slate-200 text-left">
                         <span className="text-[10px] font-black text-slate-400 block mb-1">فترة تصفية الحساب</span>
                         <div className="text-xs font-bold text-slate-800">
                           {startDateFilter ? `من: ${startDateFilter}` : 'من: بداية القيد الأول'}
                         </div>
                         <div className="text-xs font-bold text-slate-800 mt-1">
                           {endDateFilter ? `إلى: ${endDateFilter}` : 'إلى: تاريخ اليوم'}
                         </div>
                       </div>
                     </div>

                     {/* Key Period Financial Totals Grid */}
                     <div className="grid grid-cols-4 gap-3 mb-6 bg-slate-900 text-white p-4 rounded-[4px] shadow-sm">
                       <div className="text-center">
                         <span className="text-[9px] text-slate-400 font-bold block mb-1">رصيد أول المدة</span>
                         <span className="text-sm font-black" dir="ltr">{formatNum(startingPeriodBalance)}</span>
                       </div>
                       <div className="text-center border-r border-slate-700">
                         <span className="text-[9px] text-slate-400 font-bold block mb-1">مضاف الفترة (+)</span>
                         <span className="text-sm font-black text-emerald-400" dir="ltr">{formatNum(periodInflow)}</span>
                       </div>
                       <div className="text-center border-r border-slate-700">
                         <span className="text-[9px] text-slate-400 font-bold block mb-1">مسدد الفترة (-)</span>
                         <span className="text-sm font-black text-rose-400" dir="ltr">{formatNum(periodOutflow)}</span>
                       </div>
                       <div className="text-center border-r border-slate-700">
                         <span className="text-[9px] text-gold-400 font-black block mb-1">الرصيد الختامي</span>
                         <span className="text-sm font-black text-gold-400" dir="ltr">{formatNum(periodEndingBalance)}</span>
                       </div>
                     </div>

                     {/* Statement Movements Table */}
                     <div className="border border-slate-300 rounded-[4px] overflow-hidden">
                       <table className="w-full text-[11px] text-right">
                         <thead className="bg-slate-100 text-slate-700 border-b border-slate-300 font-black">
                           <tr>
                             <th className="p-2 text-center w-8">#</th>
                             <th className="p-2 w-28">التاريخ والوقت</th>
                             <th className="p-2">تفاصيل الحركة المالية والبيان</th>
                             <th className="p-2 text-left w-20">عليه (مدين)</th>
                             <th className="p-2 text-left w-20">له (دائن)</th>
                             <th className="p-2 text-left w-24">الرصيد المتبقي</th>
                           </tr>
                         </thead>
                         <tbody className="divide-y divide-slate-200">
                           {filteredHistory.map((entry: any, index: number) => {
                             const isDebit = entry.isDebit;
                             const isCredit = entry.isCredit;
                             return (
                               <tr key={entry.id} className="hover:bg-slate-50 transition-colors">
                                 <td className="p-2 text-center text-slate-400 font-bold">{filteredHistory.length - index}</td>
                                 <td className="p-2 text-slate-500 font-medium whitespace-nowrap">{entry.date}</td>
                                 <td className="p-2">
                                   <div className="font-bold text-slate-800">{entry.description}</div>
                                   {entry.note ? <span className="text-slate-500 text-[9px] font-medium block mt-0.5">• {entry.note}</span> : null}
                                 </td>
                                 <td className="p-2 font-black text-left text-rose-600 whitespace-nowrap" dir="ltr">{isCredit ? formatNum(entry.amount) : '-'}</td>
                                 <td className="p-2 font-black text-left text-emerald-600 whitespace-nowrap" dir="ltr">{isDebit ? formatNum(entry.amount) : '-'}</td>
                                 <td className="p-2 font-black text-left text-slate-900 whitespace-nowrap" dir="ltr">{formatNum(entry.runningBalance)}</td>
                                </tr>
                             );
                           })}
                         </tbody>
                       </table>
                     </div>
                   </div>

                   {/* Statement Footer: Digital stamp & Signatures */}
                   <div className="flex justify-between items-end mt-12 pt-6 border-t border-slate-200">
                     <div className="flex flex-col gap-1 items-center">
                       <span className="text-[10px] text-slate-400 font-black mb-1">الختم والاعتماد الرقمي الرسمي</span>
                       <SecurityStamp />
                     </div>
                     <div className="flex gap-16">
                       <div className="text-center">
                         <span className="text-[10px] text-slate-500 font-black block mb-12">توقيع مسؤول المراجعة والتدقيق</span>
                         <div className="w-36 border-b border-slate-400 border-dashed"></div>
                       </div>
                       <div className="text-center">
                         <span className="text-[10px] text-slate-500 font-black block mb-12">توقيع الطرف الثاني المستلم</span>
                         <div className="w-36 border-b border-slate-400 border-dashed"></div>
                       </div>
                     </div>
                   </div>
                 </div>
               </div>
             </div>
          </div>

        </div>
      </div>
    </motion.div>
  );
};
