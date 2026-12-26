// Data model of Rezora capital (Ai-khazena), copied from its App.tsx types.
// Firestore layout (capitalDb, ai-studio-daef197e-…):
//   branches/{branchId}                          branch/company branding doc
//   branches/{branchId}/treasury/state           the whole AppState below (one doc)
//   branches/{branchId}/treasury_history/{id}    DailySnapshot per closed day
//   branches/{branchId}/employees/{empId}        Employee (VouchersManager)
//   branches/{branchId}/salary_vouchers/{vId}    SalaryVoucher (VouchersManager)
//   users/{uid}                                  UserProfile
// Saving writes the full AppState back to treasury/state exactly like the
// original saveStateToFirebase, so unknown/extra fields survive untouched.

export type FundHistoryEntry = {
  id: string;
  date: string;
  amount: number;
  type: 'add' | 'sub' | 'init';
  note?: string;
};

export type Transaction = {
  id: string;
  name: string;
  amount: number;
  isPinned?: boolean;
  showInSummary?: boolean;
  history?: FundHistoryEntry[];
  attachmentUrl?: string;
  attachmentName?: string;
  bankName?: string;
  status?: 'pending' | 'confirmed';
  referenceNo?: string;
  createdAt?: number;
  [key: string]: any;
};

export type ArchivedFund = Transaction & { type: 'toUs' | 'byUs'; dateSettled: string };
export type POSData = { id: string; name: string; sales: number; returns: number; networks: number[]; physicalCash?: number; isPinned?: boolean; invoiceCount?: number };

export type UserRole = 'admin' | 'manager' | 'cashier';
export type UserStatus = 'pending' | 'active' | 'suspended';

export type UserProfile = {
  uid: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  branchId: string | null;
  createdAt: number;
};

export type Branch = {
  id: string;
  name: string;
  companyName?: string;
  createdAt: number;
  deleted?: boolean;
  appLogoUrl?: string;
  printLogoUrl?: string;
  showPrintLogo?: boolean;
  [key: string]: any;
};

export type AppState = {
  date: string;
  openingCash?: number;
  maxVarianceThreshold?: number;
  previousBalance: number;
  posData: POSData[];
  expenseRefunds: Transaction[];
  companyPayments: Transaction[];
  expenses: Transaction[];
  customerTransfers: Transaction[];
  pendingFundsOwedToUs: Transaction[];
  pendingFundsOwedByUs: Transaction[];
  archivedPendingFunds: ArchivedFund[];
  cashDeposits: Transaction[];
  cashDenominations: { [key: string]: number };
  customCashAmounts: Transaction[];
  savedNames: {
    expenseRefunds: string[];
    companyPayments: string[];
    expenses: string[];
    customerTransfers: string[];
    pendingFundsOwedToUs: string[];
    pendingFundsOwedByUs: string[];
    cashDeposits: string[];
    customCashAmounts: string[];
    posData: string[];
  };
  historicalMonths?: { monthYear: string; netSales: number }[];
  historicalSales?: { id: string; type: string; dateStr: string; netSales: number }[];
  auditLogs?: any[];
  ledgerAccounts?: any[];
  goodsReceipts?: any[];
  [key: string]: any;
};

export const generateId = () => Math.random().toString(36).substr(2, 9);

const defaultPOS: POSData[] = [
  { id: generateId(), name: 'نقطة بيع 501', sales: 0, returns: 0, networks: [] },
  { id: generateId(), name: 'نقطة بيع 502', sales: 0, returns: 0, networks: [] },
  { id: generateId(), name: 'نقطة بيع 500', sales: 0, returns: 0, networks: [] },
];

const defaultDenominations = {
  '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0, '5': 0, '1': 0,
};

export const getInitialState = (): AppState => ({
  date: new Date().toLocaleDateString('en-GB'),
  openingCash: 0,
  maxVarianceThreshold: 50,
  previousBalance: 0,
  posData: defaultPOS,
  expenseRefunds: [],
  companyPayments: [],
  expenses: [],
  customerTransfers: [],
  pendingFundsOwedToUs: [{ id: generateId(), name: 'رصيد مستخدم 19 (نقطة 500)', amount: 0, isPinned: true }],
  pendingFundsOwedByUs: [],
  archivedPendingFunds: [],
  cashDeposits: [],
  cashDenominations: { ...defaultDenominations },
  customCashAmounts: [],
  savedNames: {
    expenseRefunds: ['مردود مصروف صيانة', 'مردود عهدة'],
    companyPayments: [],
    expenses: ['خصم خارج الفاتورة', 'صيانة', 'رواتب', 'نثريات', 'بوفيه', 'كهرباء'],
    customerTransfers: [],
    pendingFundsOwedToUs: ['رصيد مستخدم 19 (نقطة 500)', 'سلفة موظف'],
    pendingFundsOwedByUs: ['مبلغ زائد لعميل'],
    cashDeposits: [],
    customCashAmounts: ['رزمة 50', 'رزمة 100', 'مبلغ معدود مسبقاً'],
    posData: [],
  },
  historicalMonths: [],
  historicalSales: [],
  auditLogs: [],
  ledgerAccounts: [],
  goodsReceipts: [],
});

export const round2 = (num: number) => Math.round(num * 100) / 100;
export const sumTransactions = (arr: Transaction[]) => round2((arr || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0));
export const sumNetworks = (networks: number[]) => round2(networks.reduce((sum, val) => sum + (Number(val) || 0), 0));

export const getSummary = (s: AppState) => {
  const safePosData = s.posData || [];
  const safeExpenses = s.expenses || [];
  const openingCash = Number(s.openingCash) || 0;

  const totalSales = round2(safePosData.reduce((sum, item) => sum + (Number(item.sales) || 0), 0));
  const totalReturns = round2(safePosData.reduce((sum, item) => sum + (Number(item.returns) || 0), 0));
  const netSales = round2(totalSales - totalReturns);
  const totalExpenseRefunds = sumTransactions(s.expenseRefunds);
  const totalCashIn = round2(netSales + totalExpenseRefunds);

  const totalNetworks = round2(safePosData.reduce((sum, item) => sum + sumNetworks(item.networks || []), 0));
  const totalCustomerTransfers = sumTransactions(s.customerTransfers);
  const totalCompanyPayments = sumTransactions(s.companyPayments);

  const separatedExpenses = safeExpenses.filter(e => e.showInSummary && e.amount > 0);
  const separatedExpensesTotal = sumTransactions(separatedExpenses);
  const generalExpensesTotal = sumTransactions(safeExpenses.filter(e => !e.showInSummary));
  const totalExpenses = round2(generalExpensesTotal + separatedExpensesTotal);

  const totalCashDeposits = sumTransactions(s.cashDeposits);
  const totalCashOut = round2(totalNetworks + totalCustomerTransfers + totalCompanyPayments + totalExpenses + totalCashDeposits);

  const expectedCash = round2(openingCash + (s.previousBalance || 0) + totalCashIn - totalCashOut);

  const physicalDenominations = round2(Object.entries(s.cashDenominations || {}).reduce((sum, [denom, count]) => sum + (Number(denom) * (Number(count) || 0)), 0));
  const physicalCustomCash = sumTransactions(s.customCashAmounts);
  const physicalCash = round2(physicalDenominations + physicalCustomCash);

  const totalPendingOwedToUs = sumTransactions(s.pendingFundsOwedToUs);
  const totalPendingOwedByUs = sumTransactions(s.pendingFundsOwedByUs);

  const actualCash = round2(physicalCash + totalPendingOwedToUs - totalPendingOwedByUs);
  const difference = round2(actualCash - expectedCash);
  const totalInvoices = safePosData.reduce((sum, item) => sum + (Number(item.invoiceCount) || 0), 0);

  return {
    openingCash,
    totalSales, totalReturns, netSales, totalExpenseRefunds, totalCashIn,
    totalNetworks, totalCustomerTransfers, totalCompanyPayments,
    separatedExpenses, separatedExpensesTotal, generalExpensesTotal, totalExpenses, totalCashDeposits, totalCashOut,
    expectedCash, physicalDenominations, physicalCustomCash, physicalCash,
    totalPendingOwedToUs, totalPendingOwedByUs, actualCash, difference,
    totalInvoices,
  };
};

export type DailySnapshot = {
  id: string;
  timestamp: number;
  state: AppState;
  summary: ReturnType<typeof getSummary>;
};

export const formatNum = (num: number) => num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type PendingField = 'pendingFundsOwedToUs' | 'pendingFundsOwedByUs';

// generateLedgerEntries below is copied from Ai-khazena App.tsx; only its
// closure over (state, history) became parameters.
export const generateLedgerEntries = (state: AppState, history: DailySnapshot[]) => {
  const entries: { id: string; date: string; description: string; type: 'in' | 'out' | 'neutral'; amount: number; category: string }[] = [];
  
  const prevPendingToUs: Record<string, number> = {};
  const prevPendingByUs: Record<string, number> = {};
  const processedHistoryIds = new Set<string>();

  // Process chronological snapshots
  const chronologicalHistory = [...history].reverse();

  // 1. Determine and insert the oldest initial/opening balance (رصيد أول المدة) as the first entry
  let openingBalance = 0;
  let openingDate = '';
  if (chronologicalHistory.length > 0) {
    openingBalance = chronologicalHistory[0].state.previousBalance || 0;
    openingDate = chronologicalHistory[0].state.date;
  } else {
    openingBalance = state.previousBalance || 0;
    openingDate = state.date;
  }

  if (openingBalance >= 0) {
    entries.push({
      id: 'opening-balance-initial',
      date: openingDate,
      description: 'رصيد أول المدة (الرصيد الافتتاحي للخزينة)',
      type: 'in', // Debit entry representing initial company cash asset
      amount: openingBalance,
      category: 'رصيد أول المدة'
    });
  }

  const processState = (s: AppState, dateStr: string) => {
    s.posData.forEach(pos => {
      if (pos.sales > 0) entries.push({ id: generateId(), date: dateStr, description: `مبيعات - ${pos.name}`, type: 'in', amount: pos.sales, category: 'مبيعات' });
      if (pos.returns > 0) entries.push({ id: generateId(), date: dateStr, description: `مرتجعات - ${pos.name}`, type: 'out', amount: pos.returns, category: 'مرتجعات' });
      const networksTotal = sumNetworks(pos.networks);
      if (networksTotal > 0) entries.push({ id: generateId(), date: dateStr, description: `شبكات - ${pos.name}`, type: 'out', amount: networksTotal, category: 'شبكات' });
    });

    s.expenseRefunds.forEach(t => t.amount > 0 && entries.push({ id: generateId(), date: dateStr, description: t.name || 'مردود مصروف', type: 'in', amount: t.amount, category: 'مردود مصروفات' }));
    s.companyPayments.forEach(t => t.amount > 0 && entries.push({ id: generateId(), date: dateStr, description: t.name || 'سداد شركة', type: 'out', amount: t.amount, category: 'سداد شركات' }));
    s.expenses.forEach(t => t.amount > 0 && entries.push({ id: generateId(), date: dateStr, description: t.name || 'مصروف', type: 'out', amount: t.amount, category: 'مصروفات' }));
    s.customerTransfers.forEach(t => t.amount > 0 && entries.push({ id: generateId(), date: dateStr, description: t.name || 'تحويل عميل', type: 'out', amount: t.amount, category: 'تحويلات عملاء' }));
    s.cashDeposits.forEach(t => t.amount > 0 && entries.push({ id: generateId(), date: dateStr, description: t.name || 'إيداع', type: 'out', amount: t.amount, category: 'إيداعات بنكية' }));
    
    s.pendingFundsOwedToUs.forEach(t => {
      const prevAmount = prevPendingToUs[t.id] || 0;
      const delta = t.amount - prevAmount;
      
      let historyNetEffect = 0;
      if (t.history) {
        t.history.forEach(h => {
          if (!processedHistoryIds.has(h.id)) {
            processedHistoryIds.add(h.id);
            historyNetEffect += (h.type === 'add' ? h.amount : -h.amount);
            
            // Owed to Us (Receivables): add increases receivable Asset (Debit), sub decreases Asset (Credit)
            entries.push({
              id: h.id,
              date: h.date,
              description: `${t.name || 'معلق لنا'} - ${h.type === 'add' ? 'إضافة' : h.type === 'sub' ? 'خصم' : 'رصيد افتتاحي'}`,
              type: h.type === 'add' ? 'in' : h.type === 'sub' ? 'out' : 'in',
              amount: h.amount,
              category: 'أموال معلقة لنا'
            });
          }
        });
      }

      const remainingDelta = delta - historyNetEffect;
      if (remainingDelta !== 0) {
        const descSuffix = prevAmount === 0 ? '' : (remainingDelta > 0 ? ' (إضافة)' : ' (خصم)');
        entries.push({ 
          id: generateId(), 
          date: dateStr, 
          description: `${t.name || 'معلق لنا'}${descSuffix}`, 
          type: remainingDelta > 0 ? 'in' : 'out', 
          amount: Math.abs(remainingDelta), 
          category: 'أموال معلقة لنا' 
        });
      }
      prevPendingToUs[t.id] = t.amount;
    });
    
    s.pendingFundsOwedByUs.forEach(t => {
      const prevAmount = prevPendingByUs[t.id] || 0;
      const delta = t.amount - prevAmount;
      
      let historyNetEffect = 0;
      if (t.history) {
        t.history.forEach(h => {
          if (!processedHistoryIds.has(h.id)) {
            processedHistoryIds.add(h.id);
            historyNetEffect += (h.type === 'add' ? h.amount : -h.amount);
            
            // Owed by Us (Supplier Payables): add increases Payable liability (Credit), sub decreases Payable liability (Debit)
            entries.push({
              id: h.id,
              date: h.date,
              description: `${t.name || 'معلق علينا'} - ${h.type === 'add' ? 'إضافة' : h.type === 'sub' ? 'خصم' : 'رصيد افتتاحي'}`,
              type: h.type === 'add' ? 'out' : h.type === 'sub' ? 'in' : 'out',
              amount: h.amount,
              category: 'أموال معلقة علينا'
            });
          }
        });
      }

      const remainingDelta = delta - historyNetEffect;
      if (remainingDelta !== 0) {
        const descSuffix = prevAmount === 0 ? '' : (remainingDelta > 0 ? ' (إضافة)' : ' (خصم)');
        entries.push({ 
          id: generateId(), 
          date: dateStr, 
          description: `${t.name || 'معلق علينا'}${descSuffix}`, 
          type: remainingDelta > 0 ? 'out' : 'in', 
          amount: Math.abs(remainingDelta), 
          category: 'أموال معلقة علينا' 
        });
      }
      prevPendingByUs[t.id] = t.amount;
    });

    s.archivedPendingFunds?.forEach(t => {
      if (t.dateSettled === dateStr) {
         let historyNetEffect = 0;
         if (t.history) {
           t.history.forEach(h => {
             if (!processedHistoryIds.has(h.id)) {
               processedHistoryIds.add(h.id);
               historyNetEffect += (h.type === 'add' ? h.amount : -h.amount);
               entries.push({
                 id: h.id,
                 date: h.date,
                 description: `${t.name || (t.type === 'toUs' ? 'معلق لنا' : 'معلق علينا')} - ${h.type === 'add' ? 'إضافة' : h.type === 'sub' ? 'خصم' : 'رصيد افتتاحي'}`,
                 type: t.type === 'toUs'
                   ? (h.type === 'add' ? 'in' : h.type === 'sub' ? 'out' : 'in')
                   : (h.type === 'add' ? 'out' : h.type === 'sub' ? 'in' : 'out'),
                 amount: h.amount,
                 category: t.type === 'toUs' ? 'أموال معلقة لنا' : 'أموال معلقة علينا'
               });
             }
           });
         }

         const prevToUs = prevPendingToUs[t.id];
         if (prevToUs !== undefined && prevToUs > 0 && t.type === 'toUs') {
           const remainingDelta = 0 - prevToUs - historyNetEffect;
           if (remainingDelta !== 0) {
              entries.push({ 
                id: generateId(), 
                date: dateStr, 
                description: `${t.name || 'معلق لنا'} (تسوية/أرشيف)`, 
                type: remainingDelta > 0 ? 'in' : 'out', 
                amount: Math.abs(remainingDelta), 
                category: 'أموال معلقة لنا' 
              });
           }
           prevPendingToUs[t.id] = 0;
         }
         const prevByUs = prevPendingByUs[t.id];
         if (prevByUs !== undefined && prevByUs > 0 && t.type === 'byUs') {
           const remainingDelta = 0 - prevByUs - historyNetEffect;
           if (remainingDelta !== 0) {
              entries.push({ 
                id: generateId(), 
                date: dateStr, 
                description: `${t.name || 'معلق علينا'} (تسوية/أرشيف)`, 
                type: remainingDelta > 0 ? 'out' : 'in', 
                amount: Math.abs(remainingDelta), 
                category: 'أموال معلقة علينا' 
              });
           }
           prevPendingByUs[t.id] = 0;
         }
      }
    });
  };

  chronologicalHistory.forEach(snap => processState(snap.state, snap.state.date));
  processState(state, state.date);

  return entries;
};

