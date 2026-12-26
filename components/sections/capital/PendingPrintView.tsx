// Extracted from Ai-khazena (Rezora capital) — screen/logic copied as-is;
// only imports and identity colors adapted to the unified app (palm/gold/ivory).
import React from 'react';

export const PendingPrintView = ({ companyName, pendingOwedToUs, pendingOwedByUs, formatNum, isPdfMode = false, id, printLogoUrl, appLogoUrl, showPrintLogo = true }: any) => {
  const printLogo = showPrintLogo ? (printLogoUrl || appLogoUrl || '') : '';
  const sumOwedToUs = pendingOwedToUs.reduce((a: number, b: any) => a + b.amount, 0);
  const sumOwedByUs = pendingOwedByUs.reduce((a: number, b: any) => a + b.amount, 0);

  return (
    <div id={id} dir="rtl" className={isPdfMode ? "rtl bg-white text-black font-sans w-[800px] mx-auto p-10 box-border" : "hidden print:block rtl w-full bg-white text-black font-sans py-8 px-6 box-border print:!m-0"}>
      
      {/* Header aligned perfectly */}
      <div className="flex justify-between items-start mb-4 pb-3 border-b-4 border-double border-gray-400">
        <div className="flex-[1.5] text-right flex items-center gap-3">
          {printLogo && (
            <img src={printLogo} alt="Logo" className="h-10 w-auto object-contain shrink-0" referrerPolicy="no-referrer" />
          )}
          <div>
            <h2 className="text-xl font-bold text-slate-900 print:text-black">{companyName}</h2>
          </div>
        </div>
        <div className="flex-[2] text-center">
          <h1 className="text-2xl font-black text-slate-900 print:text-black border-2 border-slate-900 print:border-slate-800 inline-block px-5 py-1.5 rounded-[4px] shadow-[2px_2px_0_0_rgba(17,24,39,1)] print:shadow-[2px_2px_0_0_rgba(17,24,39,1)]">تقرير الأموال المعلقة</h1>
        </div>
        <div className="flex-1 text-left flex flex-col items-end gap-1">
           <p className="text-sm font-bold text-slate-700 print:text-slate-700 border border-slate-200 bg-slate-50 print:border-slate-200 print:bg-slate-50 px-2 rounded-[4px]">التاريخ: <span dir="ltr" className="font-mono">{new Date().toLocaleDateString('en-GB')}</span></p>
           <p className="text-sm font-bold text-slate-700 print:text-slate-700 border border-slate-200 bg-slate-50 print:border-slate-200 print:bg-slate-50 px-2 rounded-[4px]">الوقت: <span dir="ltr" className="font-mono">{new Date().toLocaleTimeString('ar-EG', {hour: '2-digit', minute:'2-digit'})}</span></p>
        </div>
      </div>

      <div className="columns-1 print:columns-2 gap-8 items-start" style={{ columnRule: '1px solid #cbd5e1' }}>
        
        {/* Us Column */}
        <div className="flex flex-col border border-slate-300 rounded-[4px] mb-8">
          <div className="bg-slate-100 p-3 flex justify-between items-center border-b border-slate-300 break-inside-avoid">
             <h3 className="text-lg font-bold text-slate-800">لنا (سلف / عهد)</h3>
             <span dir="ltr" className="font-mono font-black text-lg text-slate-900">{formatNum(sumOwedToUs)}</span>
          </div>
          <div className="bg-white">
            <table className="w-full text-right border-collapse">
              <thead className="break-inside-avoid">
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="p-2 font-bold text-slate-600 text-xs w-10 text-center">#</th>
                  <th className="p-2 font-bold text-slate-600 text-[13px]">الاسم</th>
                  <th className="p-2 font-bold text-slate-600 text-[13px] text-left">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {pendingOwedToUs.length > 0 ? pendingOwedToUs.map((item: any, idx: number) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0 break-inside-avoid">
                    <td className="p-2 text-center text-slate-500 font-bold text-sm">{idx + 1}</td>
                    <td className="p-2 font-bold text-slate-800 text-[15px]">{item.name}</td>
                    <td className="p-2 font-mono font-bold text-slate-900 text-[15px] text-left" dir="ltr">{formatNum(item.amount)}</td>
                  </tr>
                )) : (
                  <tr className="break-inside-avoid">
                    <td colSpan={3} className="p-6 text-center text-slate-400 font-bold text-sm">لا توجد أموال معلقة لنا</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Them Column */}
        <div className="flex flex-col border border-slate-300 rounded-[4px] mb-8">
          <div className="bg-slate-100 p-3 flex justify-between items-center border-b border-slate-300 break-inside-avoid">
             <h3 className="text-lg font-bold text-slate-800">علينا (أمانات / مستحقات)</h3>
             <span dir="ltr" className="font-mono font-black text-lg text-slate-900">{formatNum(sumOwedByUs)}</span>
          </div>
          <div className="bg-white">
            <table className="w-full text-right border-collapse">
              <thead className="break-inside-avoid">
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="p-2 font-bold text-slate-600 text-xs w-10 text-center">#</th>
                  <th className="p-2 font-bold text-slate-600 text-[13px]">الاسم</th>
                  <th className="p-2 font-bold text-slate-600 text-[13px] text-left">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {pendingOwedByUs.length > 0 ? pendingOwedByUs.map((item: any, idx: number) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0 break-inside-avoid">
                    <td className="p-2 text-center text-slate-500 font-bold text-sm">{idx + 1}</td>
                    <td className="p-2 font-bold text-slate-800 text-[15px]">{item.name}</td>
                    <td className="p-2 font-mono font-bold text-slate-900 text-[15px] text-left" dir="ltr">{formatNum(item.amount)}</td>
                  </tr>
                )) : (
                  <tr className="break-inside-avoid">
                    <td colSpan={3} className="p-6 text-center text-slate-400 font-bold text-sm">لا توجد أموال معلقة علينا</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>


      <div className="mt-8 p-4 border-2 border-slate-300 bg-slate-50 rounded-[4px] flex justify-between items-center">
         <div className="text-lg font-bold text-slate-800">إجمالي لنا: <span dir="ltr" className="mx-2 font-mono text-xl">{formatNum(sumOwedToUs)}</span> · إجمالي علينا: <span dir="ltr" className="mx-2 font-mono text-xl">{formatNum(sumOwedByUs)}</span> <span className="text-sm text-slate-500">(منفصلان، لا مقاصة)</span></div>
         <div className="text-[15px] font-bold text-slate-500">
            توقيع المراجع: ..............................
         </div>
      </div>
      
    </div>
  );
};
