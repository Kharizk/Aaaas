import React from 'react';
import {
  Building2,
  GitBranch,
  Package,
  ClipboardList,
  ClipboardCheck,
  Scale,
  TrendingUp,
  Sparkles,
  Tag,
  Printer,
  Layers,
  Snowflake,
  BookOpen,
  ShoppingCart,
  ReceiptText,
  Calculator,
  RotateCcw,
  Users,
  ShieldCheck,
  Truck,
  FilePlus2,
  Vault,
  Wallet,
  Clock,
  Banknote,
  CalendarCheck,
  LayoutDashboard,
  FileBarChart2,
  PieChart,
  BarChart3,
  FolderOpen,
  Trash2,
  UserCircle2,
  UserCog,
  SlidersHorizontal,
  Settings,
  Database,
  History,
  FileText,
  StickyNote,
  Folder,
  LucideIcon,
} from 'lucide-react';

interface RichAppIconProps {
  appId: string;
  size?: number;
  className?: string;
}

interface PastelIconSpec {
  icon: LucideIcon;
  bg: string;
  fg: string;
  border: string;
}

/**
 * Muse-style soft pastel icon tile palette — crisp, calm, high-legibility glyphs
 * set inside soft pastel rounded tiles with subtle borders.
 */
const APP_SPECS: Record<string, PastelIconSpec> = {
  // 1. Companies & Branches (Soft Sky / Ice Blue)
  companies: { icon: Building2, bg: '#EEF4FF', fg: '#2563EB', border: '#DCE8FF' },
  branches: { icon: GitBranch, bg: '#F0F7FF', fg: '#0284C7', border: '#DCEEFF' },

  // 2. Products, Inventory & Pricing (Soft Mint / Sage / Peach / Amber)
  products: { icon: Package, bg: '#ECFDF5', fg: '#059669', border: '#D1FAE5' },
  list: { icon: ClipboardList, bg: '#F0FDFA', fg: '#0D9488', border: '#CCFBF1' },
  inventory_audit: { icon: ClipboardCheck, bg: '#ECFDF5', fg: '#16A34A', border: '#D1FAE5' },
  units: { icon: Scale, bg: '#FFFBEB', fg: '#D97706', border: '#FEF3C7' },
  market_prices: { icon: TrendingUp, bg: '#ECFEFF', fg: '#0891B2', border: '#CFFAFE' },
  promotions: { icon: Sparkles, bg: '#FFF1F2', fg: '#E11D48', border: '#FFE4E6' },
  offers: { icon: Tag, bg: '#FFF4ED', fg: '#EA580C', border: '#FFEDD5' },
  price_tags: { icon: Printer, bg: '#FEFCE8', fg: '#CA8A04', border: '#FEF9C3' },
  price_groups: { icon: Layers, bg: '#EFF6FF', fg: '#2563EB', border: '#DBEAFE' },
  chicken_prices: { icon: Snowflake, bg: '#F0F9FF', fg: '#0284C7', border: '#E0F2FE' },
  catalog: { icon: BookOpen, bg: '#F5F3FF', fg: '#7C3AED', border: '#EDE9FE' },

  // 3. Sales, POS & Customers (Soft Peach / Warm Sand / Rose / Sky)
  pos: { icon: ShoppingCart, bg: '#FFF4ED', fg: '#EA580C', border: '#FFEDD5' },
  sales_entry: { icon: ReceiptText, bg: '#FFFBEB', fg: '#D97706', border: '#FEF3C7' },
  pos_settlement: { icon: Calculator, bg: '#FEFCE8', fg: '#B45309', border: '#FEF08A' },
  returns: { icon: RotateCcw, bg: '#FFF1F2', fg: '#DC2626', border: '#FFE4E6' },
  customers: { icon: Users, bg: '#EFF6FF', fg: '#2563EB', border: '#DBEAFE' },
  customer_trusts: { icon: ShieldCheck, bg: '#FFF7ED', fg: '#C2410C', border: '#FFEDD5' },

  // 4. Purchases & Suppliers (Soft Cyan / Mist Blue)
  suppliers: { icon: Truck, bg: '#ECFEFF', fg: '#0891B2', border: '#CFFAFE' },
  purchase_orders: { icon: FilePlus2, bg: '#F0F9FF', fg: '#0284C7', border: '#E0F2FE' },

  // 5. Finance, Treasury & Capital (Soft Rose / Mint / Warm Amber)
  treasury: { icon: Vault, bg: '#FFF1F2', fg: '#BE123C', border: '#FFE4E6' },
  expenses: { icon: Wallet, bg: '#FFF1F2', fg: '#E11D48', border: '#FECDD3' },
  pending_funds: { icon: Clock, bg: '#FFFBEB', fg: '#D97706', border: '#FEF3C7' },
  payroll: { icon: Banknote, bg: '#ECFDF5', fg: '#15803D', border: '#D1FAE5' },
  attendance: { icon: CalendarCheck, bg: '#FDF2F8', fg: '#BE185D', border: '#FCE7F3' },

  // 6. Reports & Analytics (Soft Indigo / Periwinkle / Sky)
  dashboard: { icon: LayoutDashboard, bg: '#EEF2FF', fg: '#4338CA', border: '#E0E7FF' },
  reports_center: { icon: FileBarChart2, bg: '#F5F3FF', fg: '#6D28D9', border: '#EDE9FE' },
  advanced_reports: { icon: PieChart, bg: '#FAF5FF', fg: '#7E22CE', border: '#F3E8FF' },
  sales_reports: { icon: BarChart3, bg: '#EFF6FF', fg: '#1D4ED8', border: '#DBEAFE' },

  // 7. System & Settings (Soft Neutral / Stone / Slate)
  file_manager: { icon: FolderOpen, bg: '#FFFBEB', fg: '#D97706', border: '#FEF3C7' },
  recycle_bin: { icon: Trash2, bg: '#F4F4F6', fg: '#52525B', border: '#E5E7EB' },
  user_profile: { icon: UserCircle2, bg: '#EEF2FF', fg: '#4F46E5', border: '#E0E7FF' },
  users: { icon: UserCog, bg: '#EFF6FF', fg: '#2563EB', border: '#DBEAFE' },
  pos_setup: { icon: SlidersHorizontal, bg: '#F4F4F6', fg: '#334155', border: '#E5E7EB' },
  settings: { icon: Settings, bg: '#F4F4F6', fg: '#3F3F46', border: '#E5E7EB' },
  database: { icon: Database, bg: '#F0F9FF', fg: '#0369A1', border: '#E0F2FE' },
  activity_log: { icon: History, bg: '#F4F4F6', fg: '#4338CA', border: '#E5E7EB' },
};

const DEFAULT_APP_SPEC: PastelIconSpec = {
  icon: Package,
  bg: '#F4F4F6',
  fg: '#111111',
  border: '#EEEEEE',
};

const FOLDER_SPECS: Record<string, PastelIconSpec> = {
  folder_companies: { icon: Building2, bg: '#EEF4FF', fg: '#2563EB', border: '#DCE8FF' },
  folder_inventory: { icon: Package, bg: '#ECFDF5', fg: '#059669', border: '#D1FAE5' },
  folder_sales: { icon: ShoppingCart, bg: '#FFF4ED', fg: '#EA580C', border: '#FFEDD5' },
  folder_purchases: { icon: Truck, bg: '#ECFEFF', fg: '#0891B2', border: '#CFFAFE' },
  folder_finance: { icon: Vault, bg: '#FFF1F2', fg: '#BE123C', border: '#FFE4E6' },
  folder_reports: { icon: BarChart3, bg: '#EEF2FF', fg: '#4338CA', border: '#E0E7FF' },
  folder_system: { icon: Settings, bg: '#F4F4F6', fg: '#334155', border: '#E5E7EB' },
};

const DEFAULT_FOLDER_SPEC: PastelIconSpec = FOLDER_SPECS.folder_companies;

/**
 * Muse-style pastel rounded icon tile for every StoreFlow program.
 */
export const RichAppIcon: React.FC<RichAppIconProps> = ({
  appId,
  size = 56,
  className = '',
}) => {
  const spec = APP_SPECS[appId] || DEFAULT_APP_SPEC;
  const Icon = spec.icon;
  const radius = Math.max(7, Math.round(size * 0.28));
  const glyphSize = Math.max(12, Math.round(size * 0.48));

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none transition-transform duration-150 ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
        backgroundColor: spec.bg,
        color: spec.fg,
        border: `1px solid ${spec.border}`,
      }}
      aria-hidden="true"
    >
      <Icon size={glyphSize} strokeWidth={2} />
    </span>
  );
};

/**
 * Muse-style compact pastel folder tile shown when a desktop folder is collapsed to an icon.
 */
export const RichFolderIcon: React.FC<{
  folderId: string;
  count: number;
  previewAppIds: string[];
  size?: 'sm' | 'md' | 'lg';
}> = ({ folderId, count, previewAppIds, size = 'md' }) => {
  const spec = FOLDER_SPECS[folderId] || DEFAULT_FOLDER_SPEC;
  const box = size === 'sm' ? 62 : size === 'lg' ? 78 : 70;
  const miniSize = size === 'sm' ? 22 : size === 'lg' ? 28 : 25;
  const peekApps = previewAppIds.slice(0, 4);

  return (
    <div
      className="relative select-none pointer-events-none flex items-center justify-center p-1.5 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.08)]"
      style={{
        width: `${box}px`,
        height: `${box}px`,
        borderRadius: '20px',
        backgroundColor: '#FFFFFF',
        border: `1px solid ${spec.border}`,
      }}
    >
      <div className="grid grid-cols-2 gap-1">
        {peekApps.map((aid) => (
          <RichAppIcon key={aid} appId={aid} size={miniSize} />
        ))}
      </div>

      <span
        className="absolute -top-1.5 -left-1.5 z-20 min-w-[21px] h-[21px] px-1.5 rounded-full text-[10px] font-bold shadow-xs flex items-center justify-center tabular-nums border border-white"
        style={{ backgroundColor: spec.fg, color: '#FFFFFF' }}
      >
        {count}
      </span>
    </div>
  );
};

/**
 * Compact pastel folder badge for glass widget headers, taskbar, window titlebars & modals.
 */
export const RichFolderGlyph: React.FC<{
  folderId: string;
  size?: number;
  className?: string;
}> = ({ folderId, size = 24, className = '' }) => {
  const spec = FOLDER_SPECS[folderId] || DEFAULT_FOLDER_SPEC;
  const Icon = spec.icon;
  const radius = Math.max(7, Math.round(size * 0.3));
  const glyphSize = Math.max(12, Math.round(size * 0.52));

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
        backgroundColor: spec.bg,
        color: spec.fg,
        border: `1px solid ${spec.border}`,
      }}
      aria-hidden="true"
    >
      <Icon size={glyphSize} strokeWidth={2.1} />
    </span>
  );
};

/**
 * Muse-style pastel VFS folder, note, or document icon for pinned desktop files.
 */
export const RichVfsIcon: React.FC<{ kind: 'folder' | 'file' | 'note'; size?: number }> = ({
  kind,
  size = 54,
}) => {
  const spec: PastelIconSpec =
    kind === 'folder'
      ? { icon: Folder, bg: '#FFFBEB', fg: '#D97706', border: '#FEF3C7' }
      : kind === 'note'
      ? { icon: StickyNote, bg: '#FEFCE8', fg: '#CA8A04', border: '#FEF08A' }
      : { icon: FileText, bg: '#F0F9FF', fg: '#0284C7', border: '#E0F2FE' };
  const Icon = spec.icon;
  const radius = Math.max(8, Math.round(size * 0.28));
  const glyphSize = Math.max(14, Math.round(size * 0.48));

  return (
    <span
      className="inline-flex items-center justify-center shrink-0 select-none"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
        backgroundColor: spec.bg,
        color: spec.fg,
        border: `1px solid ${spec.border}`,
      }}
      aria-hidden="true"
    >
      <Icon size={glyphSize} strokeWidth={2} />
    </span>
  );
};
