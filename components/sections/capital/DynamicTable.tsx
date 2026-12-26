// Extracted from Ai-khazena (Rezora capital) — screen/logic copied as-is;
// only imports and identity colors adapted to the unified app (palm/gold/ivory).
import React, { useState, useEffect, useRef, useMemo, useDeferredValue } from 'react';
import { Plus, Trash2, Pin, Eye, EyeOff, Search, ChevronUp, ChevronDown, CheckCircle2, PlusCircle } from 'lucide-react';

export const Input = ({ value, onChange, onBlur, type = "text", className = "", dir = "rtl", placeholder = "", list, ...props }: any) => {
  return (
    <input
      type={type}
      value={value === 0 && type === 'number' ? '' : value}
      onChange={onChange}
      onBlur={onBlur}
      onFocus={e => e.target.select()}
      placeholder={placeholder}
      dir={dir}
      list={list}
      className={`w-full bg-slate-50 hover:bg-slate-100 border text-slate-800 border-slate-200 rounded-[4px] px-3 py-2 outline-none focus:ring-[3px] focus:ring-palm-800/5 focus:border-slate-400 focus:bg-white print:bg-white transition-all text-[14px] placeholder-slate-400 ${type === 'number' ? '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none' : ''} ${className}`}
      {...props}
    />
  );
};

const AddNameInput = ({ onAdd }: { onAdd: (name: string) => void }) => {
  const [val, setVal] = useState('');
  return (
    <div className="flex gap-2">
      <Input 
        value={val} 
        onChange={(e: any) => setVal(e.target.value)} 
        onKeyDown={(e: any) => {
          if (e.key === 'Enter') {
            e.stopPropagation();
            if (val.trim()) {
              onAdd(val.trim());
              setVal('');
            }
          }
        }} 
        placeholder="إضافة اسم جديد..." 
      />
      <button 
        onClick={() => {
          if (val.trim()) {
            onAdd(val.trim());
            setVal('');
          }
        }} 
        className="bg-palm-800 text-white border-none hover:bg-blue-700 text-white px-3 py-2 rounded-[4px] border border-slate-800 shadow-sm hover:shadow active:scale-95 hover:bg-slate-800 transition-all flex items-center justify-center shrink-0"
      >
        <Plus size={18} />
      </button>
    </div>
  );
};

const EditableTextInput = ({ value, onSave, ...props }: any) => {
  const [localVal, setLocalVal] = useState<string>(value || '');

  const stateRef = useRef({ localVal, value, onSave });
  stateRef.current = { localVal, value, onSave };

  useEffect(() => {
    if (value !== localVal) {
      setLocalVal(value || '');
    }
  }, [value]);

  useEffect(() => {
    return () => {
      const { localVal: finalVal, value: origVal, onSave: saveFn } = stateRef.current;
      if (finalVal !== origVal) {
        saveFn(finalVal);
      }
    };
  }, []);

  const handleChange = (e: any) => {
    const val = e.target.value;
    setLocalVal(val);
    onSave(val);
  };

  const handleBlur = (e: any) => {
    const val = localVal;
    if (val !== value) {
      onSave(val);
    }
    if (props.onBlur) {
      props.onBlur(e);
    }
  };

  const handleKeyDown = (e: any) => {
    if (e.key === 'Enter') {
      const val = localVal;
      if (val !== value) {
        onSave(val);
      }
      e.target.blur();
    }
    if (props.onKeyDown) {
      props.onKeyDown(e);
    }
  };

  return (
    <Input 
      value={localVal} 
      onChange={handleChange} 
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      {...props}
    />
  );
};

const EditableAmountInput = ({ value, onSave, ...props }: any) => {
  const [localVal, setLocalVal] = useState<string>(value !== undefined && value !== 0 ? value.toString() : value === 0 ? '0' : '');

  const stateRef = useRef({ localVal, value, onSave });
  stateRef.current = { localVal, value, onSave };

  useEffect(() => {
    const currentNumeric = localVal === '' ? 0 : Number(localVal);
    if (value !== currentNumeric) {
      setLocalVal(value !== undefined && value !== 0 ? value.toString() : value === 0 ? '0' : '');
    }
  }, [value]);

  useEffect(() => {
    return () => {
      const { localVal: finalVal, value: origVal, onSave: saveFn } = stateRef.current;
      const numeric = finalVal === '' ? '' : Number(finalVal);
      if (numeric !== origVal && !isNaN(numeric as any)) {
        saveFn(numeric);
      }
    };
  }, []);

  const handleChange = (e: any) => {
    const val = e.target.value;
    setLocalVal(val);
    
    if (val === '') {
      onSave('');
    } else {
      const numeric = Number(val);
      if (!isNaN(numeric)) {
        onSave(numeric);
      }
    }
  };

  const handleBlur = () => {
    const numeric = localVal === '' ? '' : Number(localVal);
    if (numeric !== value && !isNaN(numeric as any)) {
      onSave(numeric);
    }
  };

  const handleKeyDown = (e: any) => {
    if (e.key === 'Enter') {
      const numeric = localVal === '' ? '' : Number(localVal);
      if (numeric !== value && !isNaN(numeric as any)) {
        onSave(numeric);
      }
      e.target.blur();
    }
  };

  return (
    <Input 
      type="number" 
      value={localVal} 
      onChange={handleChange} 
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      placeholder="المبلغ" 
      className="text-left font-semibold group-hover/row:border-slate-300 !rounded-[4px]" 
      dir="ltr" 
      {...props}
    />
  );
};

export const DynamicTable = ({ title, field, data, icon: Icon, colorClass, onAdd, onUpdate, onRemove, onArchive, onTogglePin, onToggleSummary, onManage, onReorder, sumTransactions, formatNum, savedNames, onSaveName }: any) => {
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const safeData = data || [];
  const total = sumTransactions(safeData);
  const listId = `list-${field}`;
  
  const filteredData = useMemo(() => safeData.filter((item: any) => 
    item.name?.toString().toLowerCase().includes(deferredSearchQuery.toLowerCase()) || 
    item.amount?.toString().includes(deferredSearchQuery)
  ), [safeData, deferredSearchQuery]);

  return (
    <div className="bg-white print:bg-white rounded-[1rem] shadow-sm border border-slate-200 overflow-hidden mb-6 transition-all">
      <datalist id={listId}>
        {savedNames?.map((name: string) => <option key={name} value={name} />)}
      </datalist>
      
      <div className={`flex justify-between items-center px-4 md:px-5 py-3 md:py-4 border-b border-slate-100 bg-transparent text-slate-800`}>
        <div className="flex items-center gap-2 font-bold text-base md:text-lg">
          <Icon size={22} className="opacity-80" />
          {title}
        </div>
        <div className="font-bold bg-white print:bg-white/60 px-3 md:px-4 py-1 md:py-1.5 rounded-[4px] shadow-sm text-[15px] md:text-base cursor-default" dir="ltr">{formatNum(total)}</div>
      </div>
      
      {data.length > 0 && (
        <div className="px-4 md:px-5 pt-4 md:pt-5 pb-2 md:pb-3">
          <div className="relative group">
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none transition-opacity opacity-50 group-hover:opacity-100">
              <Search size={16} className="text-slate-500" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم أو المبلغ..."
              className="w-full pl-3 pr-10 py-2 bg-white border border-ivory-300 shadow-sm rounded-[4px] text-[13px] focus:outline-none focus:ring-[3px] focus:ring-palm-800/5 focus:border-slate-400 focus:bg-white print:bg-white transition-all placeholder-slate-400"
            />
          </div>
        </div>
      )}

      <div className="p-5 pt-2">
        
        {filteredData.map((item: any, index: number) => {
          const actualIndex = safeData.findIndex((d: any) => d.id === item.id);
          return (
          <div
key={item.id} 
            className="flex gap-2.5 mb-2.5 items-center group/row"
          >
            {onReorder && searchQuery === '' && (
              <div className="flex flex-col opacity-0 group-hover/row:opacity-100 transition-opacity gap-0.5">
                <button onClick={() => onReorder(item.id, 'up')} disabled={actualIndex === 0} className="text-slate-400 hover:text-slate-900 tracking-tight disabled:opacity-0 disabled:cursor-not-allowed hover:bg-slate-100 rounded">
                  <ChevronUp size={14} />
                </button>
                <button onClick={() => onReorder(item.id, 'down')} disabled={actualIndex === safeData.length - 1} className="text-slate-400 hover:text-slate-900 tracking-tight disabled:opacity-0 disabled:cursor-not-allowed hover:bg-slate-100 rounded">
                  <ChevronDown size={14} />
                </button>
              </div>
            )}
            <span className={`text-slate-300 text-xs font-bold select-none text-center ${onReorder && searchQuery === '' ? 'w-2' : 'w-4'}`}>{actualIndex + 1}</span>
            <div className="flex-1">
              <EditableTextInput 
                id={`input-${field}-name-${item.id}`}
                list={listId}
                value={item.name} 
                onSave={(val: any) => onUpdate(item.id, 'name', val)} 
                onBlur={(e: any) => onSaveName(field, e.target.value)}
                placeholder="البيان (اختر من القائمة أو اكتب)" 
                className="group-hover/row:border-slate-300 !rounded-[4px]"
              />
            </div>
            <div className="w-1/3">
              <EditableAmountInput 
                id={`input-${field}-amount-${item.id}`}
                value={item.amount} 
                onSave={(val: any) => onUpdate(item.id, 'amount', val)} 
              />
            </div>
            {onManage && (
              <button onClick={() => onManage(item)} title="إدارة الحساب وكشف الحساب" className="p-2.5 text-slate-900 tracking-tight hover:text-slate-900 hover:bg-slate-100 rounded-[4px] transition-all hover:scale-105 active:scale-95">
                <PlusCircle size={20} />
              </button>
            )}
            {onToggleSummary && (
              <button 
                onClick={() => onToggleSummary(item.id)} 
                title="إظهار منفصل في الملخص"
                className={`p-2.5 rounded-[4px] transition-all hover:scale-105 active:scale-95 ${item.showInSummary ? 'text-gold-600 bg-gold-50 shadow-sm' : 'text-white/70 hover:text-white hover:bg-slate-50'}`}
              >
                {item.showInSummary ? <Eye size={20} /> : <EyeOff size={20} />}
              </button>
            )}
            {onTogglePin && (
              <button 
                onClick={() => onTogglePin(item.id)} 
                title="تثبيت البند ليظهر يومياً"
                className={`p-2.5 rounded-[4px] transition-all hover:scale-105 active:scale-95 ${item.isPinned ? 'text-slate-900 tracking-tight bg-slate-100 shadow-sm' : 'text-white/70 hover:text-white hover:bg-slate-50'}`}
              >
                <Pin size={20} className={item.isPinned ? "fill-current" : ""} />
              </button>
            )}
            {onArchive && (
              <button onClick={() => onArchive(item.id)} title="تسوية وترحيل للأرشيف" className="p-2.5 text-[#245A8C] text-palm-700 hover:text-emerald-700 hover:bg-emerald-50 rounded-[4px] transition-all hover:scale-105 active:scale-95">
                <CheckCircle2 size={20} />
              </button>
            )}
            <button onClick={() => onRemove(item.id)} title={onArchive ? "حذف بالخطأ (بدون أرشفة)" : "حذف البند"} className="p-2.5 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-[4px] transition-all hover:scale-105 active:scale-95 opacity-50 group-hover/row:opacity-100">
              <Trash2 size={20} />
            </button>
          </div>
        )})}
        
        {data.length === 0 && (
          <div className="text-center py-10 px-4 flex flex-col items-center gap-3 bg-slate-50 rounded-[4px] mx-5 mb-5 border border-dashed border-slate-200">
            <div className="bg-white print:bg-white p-4 rounded-full shadow-sm border border-slate-100 text-slate-300">
              <Icon size={32} strokeWidth={1.5} />
            </div>
            <div className="space-y-1">
              <p className="font-bold text-slate-600">لا يوجد بيانات حالياً</p>
              <p className="text-[15px] text-slate-400">لم تقم بإضافة أي بنود في هذا القسم بعد.</p>
            </div>
            <button onClick={onAdd} className="mt-2 text-[15px] font-bold text-slate-900 tracking-tight bg-slate-100 px-4 py-2 hover:bg-slate-100 rounded-[4px] transition-colors flex items-center gap-2">
              <Plus size={16} /> أضف أول بند <kbd className="mr-1 px-1 py-0.5 text-[9px] font-mono bg-white border border-slate-200 rounded text-slate-400 select-none">F9</kbd>
            </button>
          </div>
        )}
        {data.length > 0 && (
          <div className="px-5 pb-5">
            <button onClick={onAdd} className="flex items-center justify-center gap-2 w-full text-slate-600 hover:text-slate-900 text-[14px] font-medium px-4 py-2.5 rounded-[4px] border border-dashed border-slate-300 hover:border-slate-400 hover:bg-slate-50 transition-all active:scale-95 group/btn">
              <Plus size={18} className="group-hover/btn:rotate-90 transition-transform" /> إضافة بند جديد <kbd className="mr-2 px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 border border-slate-200 rounded text-slate-400 select-none">F9</kbd>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
