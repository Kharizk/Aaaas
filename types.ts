
export interface PriceGroupStyles {
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  priceColor: string; 
  secondaryColor: string;
  borderColor?: string;
  titleFontSize: number;
  itemFontSize: number;
  priceFontSize: number;
  currencyFontSize: number;
  titleWeight: string;
  itemWeight: string;
  priceWeight: string;
  columns: number;
  borderWidth: number;
  padding: number;
  boardsPerPage: 1 | 2;
  showGeometricPattern: boolean;
  currencySymbolType?: CurrencySymbolType;
  currencySymbolImage?: string | null;
  aspectMode?: 'a4_landscape' | 'a4_portrait' | 'screen_16_9' | 'screen_9_16';
  showClock?: boolean;
  showTicker?: boolean;
  tickerText?: string;
  slideDurationSec?: number;
  showBoardFooter?: boolean;
  brandName?: string;
  brandArabicName?: string;
  brandSubName?: string;
  posterTopBadge?: string;
  posterFooterText?: string;
  brandGoldColor?: string;
  showBrandRibbon?: boolean;
  posterShowImages?: boolean;
  posterColumns?: 0 | 2 | 3 | 4;
}

export interface Unit {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  unitId: string;
  price?: string;
  cartonPrice?: string; // Carton selling price
  piecesPerCarton?: number; // Number of pieces inside one carton
  costPrice?: string; 
  color?: string;
  category?: string;
  description?: string;
  supplierId?: string; // New field for supplier linking
  lowStockThreshold?: number; // New field for alerts
  stock?: number; // New field for inventory tracking
  isFavorite?: boolean; // New field for POS favorites
  taxRate?: number; // New field for product-specific tax
  expiryDate?: string; // New field for smart expiry management
  originalPrice?: string; // New field for auto-markdown original price
}

export interface KeyboardShortcut {
  keys: string[];
  description: string;
  action?: () => void;
}

export type ListType = 'inventory' | 'receipt';

export interface ListRow {
  id: string;
  code: string;
  name: string;
  unitId: string;
  qty: number | '';
  cartonQty?: number | '';
  expiryDate: string;
  note: string;
  isDismissed?: boolean;
  customFields?: Record<string, string>;
}

export interface SavedList {
  id: string;
  name: string;
  date: string;
  type: ListType;
  rows: ListRow[];
}

export interface Branch {
  id: string;
  name: string;
  location?: string;
}

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'credit';
export type TransactionType = 'sale' | 'return' | 'collection'; 

export interface CartItem {
  productId: string;
  quantity: number;
  price: number;
  name?: string;
  discount?: number;
  note?: string; // New field for item-specific notes
  taxRate?: number; // New field for item-specific tax
}

export interface DailySales {
  id: string;
  branchId?: string;
  date: string;
  
  totalAmount: number;      
  paidAmount: number;       
  remainingAmount: number;  
  
  paymentMethod: PaymentMethod | 'split';
  cashAmount?: number;
  cardAmount?: number;

  transactionType: TransactionType;
  
  isPending: boolean;       
  isClosed: boolean;        
  
  linkedSaleId?: string;    
  customerName?: string;
  customerId?: string;
  
  posPointId?: string;      
  networkId?: string;       
  cashierId?: string;
  changeAmount?: number;
  
  amount: number; 
  notes?: string;
  returnReason?: string;
  discount?: number;
  pointsRedeemed?: number;
  
  cart?: CartItem[];
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  date: string;
  category: string;
  notes?: string;
  posPointId?: string;
}

export type PromotionType = 'bogo' | 'discount_percentage' | 'discount_amount';

export interface Promotion {
  id: string;
  name: string;
  type: PromotionType;
  value: number; // e.g., 20 for 20%, or 10 for 10 SAR, or 1 for buy 1 get 1
  targetType: 'all' | 'category' | 'product';
  targetId?: string; // category name or product id
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface ReturnItem {
  productId: string;
  quantity: number;
  price: number;
  reason: string;
}

export interface ReturnRecord {
  id: string;
  originalSaleId?: string;
  date: string;
  items: ReturnItem[];
  totalAmount: number;
  branchId: string;
  userId: string;
  status: 'completed' | 'pending';
  notes?: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  description?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  notes?: string;
  lastVisit?: string;
  balance?: number; // Positive = Customer owes us
  totalPurchases?: number;
  loyaltyPoints?: number;
  creditLimit?: number; // New field for credit limit
}

export interface CustomerTransaction {
  id: string;
  customerId: string;
  date: string;
  type: 'invoice' | 'payment' | 'note' | 'partial_delivery';
  amount: number; // Positive = increases customer debt, Negative = decreases customer debt
  referenceId?: string;
  notes?: string;
}

export interface Network {
  id: string;
  name: string;
  branchId?: string;
}

export type Permission = 
  | 'manage_users' 
  | 'view_dashboard' 
  | 'view_products' 
  | 'manage_products' 
  | 'manage_branches' 
  | 'record_sales' 
  | 'view_reports' 
  | 'manage_settlements' 
  | 'print_labels' 
  | 'manage_settings' 
  | 'manage_database'
  | 'manage_returns'
  | 'manage_expenses'
  | 'manage_customers'
  | 'manage_suppliers'
  | 'manage_purchase_orders'
  | 'view_advanced_reports';

export interface User {
  id: string;
  username: string;
  email?: string;
  password?: string;
  fullName: string;
  role: 'admin' | 'user';
  isOwner?: boolean;
  branchId?: string;
  permissions: Permission[];
  isActive: boolean;
  lastLogin?: string;
}

export type OfferTemplate = 'modern_clean' | 'industrial' | 'vibrant_red' | 'discount' | '1plus1' | 'luxury' | 'mega_sale_50' | 'yellow_red_banner' | 'bw_banner' | 'saudi_fire_offer' | 'saudi_national_day' | 'saudi_royal_crest' | 'saudi_nd_95_ezna' | 'special_offer_poster';

export interface OfferTagVisibility {
  showLogo?: boolean;
  showTopBanner?: boolean;
  showProductName?: boolean;
  showBarcode?: boolean;
  showOfferPrice?: boolean;
  showOriginalPrice?: boolean;
  showCartonPrice?: boolean;
  showUnit?: boolean;
  showDiscountBadge?: boolean;
  showCurrency?: boolean;
  showTaxText?: boolean;
  showFooter?: boolean;
  showPriceBox?: boolean;
}

export interface OfferTag {
  id: string;
  productId: string;
  name: string;
  originalPrice: string;
  offerPrice: string;
  cartonPrice?: string;
  showCartonPrice?: boolean;
  template: OfferTemplate;
  discountText: string;
  topBannerText?: string;
  showLogo: boolean;
  hideOriginalPrice: boolean;
  offerQuantity?: string;
  unitName?: string;
  customCurrencyImage?: string | null;
  customBackgroundImage?: string | null;
  bgOpacity?: number;
  bgOverlayDarkness?: number;
  customLogoImage?: string | null;
  brandName?: string;
  brandSubtitle?: string;
  productSubtitle?: string;
  specialPriceLabel?: string;
  perPiecePrice?: string;
  perPieceLabel?: string;
  weightBadgeValue?: string;
  weightBadgeUnit?: string;
  customProductImage?: string | null;
  customPlatterImage?: string | null;
  visibility?: OfferTagVisibility;
  customColors?: {
    primary?: string;
    background?: string;
    text?: string;
    accent?: string;
    price?: string;
    bgImage?: string | null;
    nameFontSize?: number;
    priceFontSize?: number;
    cartonPriceFontSize?: number;
    decimalFontSize?: number;
    discountFontSize?: number;
    originalPriceFontSize?: number;
    taxFontSize?: number;
    currencySize?: number;
    currencyColor?: string;
    taxColor?: string;
  };
}

export interface SavedOfferList {
  id: string;
  name: string;
  date: string;
  tags: OfferTag[];
  styles: {
    labelsPerPage: number;
    logoUrl: string | null;
    logoSize: number;
    orientation: 'portrait' | 'landscape';
    showUnit: boolean;
    currencySymbolType?: CurrencySymbolType;
    currencySymbolImage?: string | null;
  };
}

export type PriceGroupTheme = 
  | 'geometric_luxe' 
  | 'modern_grid' 
  | 'royal_minimal' 
  | 'digital_punch' 
  | 'abstract_gradient'
  | 'ramadan_vibes'
  | 'super_market'
  | 'elegant_gold'
  | 'fresh_nature'
  | 'dark_menu_board'
  | 'neon_promo_tv'
  | 'minimal_kiosk'
  | 'butcher_frozen'
  | 'cafe_artisan'
  | 'wholesale_ledger'
  | 'electronics_sleek'
  | 'brand_promo_poster';

export interface PriceGroupItem {
  id: string;
  label: string;
  price: string;
  originalPrice?: string;
  unit?: string;
  badgeText?: string;
  isOffer?: boolean;
  imageUrl?: string;
  posterSection?: 'top' | 'bottom';
  topMiniTag?: string;
}

export interface PriceGroupBoard {
  id: string;
  title: string;
  subtitle?: string;
  items: PriceGroupItem[];
  isActive: boolean;
}

export interface PriceGroup {
  id: string;
  name: string;
  date: string;
  boards: PriceGroupBoard[];
  showLogo: boolean;
  logoUrl?: string | null;
  themeId: PriceGroupTheme;
  styles: PriceGroupStyles;
}

export interface POSPoint {
  id: string;
  name: string;
  branchId?: string;
}

export interface Cashier {
  id: string;
  name: string;
  user_id?: string;
}

export interface SettlementEntry {
  id: string;
  name: string;
  amount: number;
}

export interface Settlement {
  id: string;
  date: string;
  posId: string;
  branchId: string;
  cashierId: string;
  
  openingBalance: number;
  totalCashSales: number;
  totalCollections: number; 
  totalExpenses: number;
  bankDeposit: number; 
  
  theoreticalCash: number;
  actualCash: number;
  variance: number;
  
  totalSales: number; 
  
  networks: SettlementEntry[];
  transfers: SettlementEntry[];
  
  notes?: string;
  createdAt: string;
  status: 'open' | 'closed';
}

export type CatalogLayoutType = 'app_modern' | 'geometric_grid' | 'restaurant_menu' | 'luxury_cards' | 'ramadan_special';
export type CatalogBadgeType = 'none' | 'sale' | 'new' | 'best_seller' | 'limited' | '1plus1' | 'organic';

export interface CatalogStyleConfig {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  fontFamily: string;
  borderRadius: number;
  layoutType: CatalogLayoutType;
  showHeader: boolean;
  currencySymbolType?: CurrencySymbolType;
  currencySymbolImage?: string | null;
  cardSize?: 'compact' | 'normal';
  columnsCount?: number;
  companyName?: string;
  companyLogo?: string | null;
  companyPhone?: string;
  companyEmail?: string;
  companyAddress?: string;
  companyTaxNumber?: string;
  showCompanyFooter?: boolean;
  isQuotationMode?: boolean;
  footerTerms?: string;
}

export interface CatalogItem {
  id: string;
  productId: string;
  name: string;
  price: string;
  originalPrice?: string;
  cartonPrice?: string;
  originalCartonPrice?: string;
  sectionName: string;
  unitName: string;
  badge: CatalogBadgeType;
  description?: string;
  image?: string;
  discountPercent?: number;
}

export interface CatalogProject {
  id: string;
  name: string;
  date: string;
  title: string;
  subtitle?: string;
  items: CatalogItem[];
  whatsappNumber?: string;
  styleConfig: CatalogStyleConfig;
}

export type TagTemplate = 'classic_vertical' | 'side_horizontal' | 'industrial_grid' | 'big_impact' | 'discount_red' | 'yellow_shelf_label';

export type CurrencySymbolType = 'text' | 'icon' | 'custom_image';

export interface TagStyleOverrides {
  nameFontSize?: number;
  priceFontSize?: number;
  unitFontSize?: number;
  cartonPriceFontSize?: number;
  pieceFontSize?: number;
  codeFontSize?: number;
  dateFontSize?: number;
  nameColor?: string;
  priceColor?: string;
  unitColor?: string;
  currencyColor?: string;
  originalPriceColor?: string;
  nameWeight?: string;
  priceWeight?: string;
  textAlign?: 'center' | 'right' | 'left';
  showLogo?: boolean;
  showBorder?: boolean;
  showUnit?: boolean;
  showOriginalPrice?: boolean;
  template?: TagTemplate;
  backgroundColor?: string;
  currencySymbolType?: CurrencySymbolType;
  currencySymbolImage?: string | null;
  currencySymbolSize?: number;
  currencySymbolPosition?: 'before' | 'after' | 'superscript_before' | 'superscript_after';
  currencySymbolMargin?: number;
  nameBackgroundColor?: string;
  nameOffsetX?: number;
  nameOffsetY?: number;
  priceOffsetX?: number;
  priceOffsetY?: number;
  cartonPriceOffsetX?: number;
  cartonPriceOffsetY?: number;
  logoOffsetX?: number;
  logoOffsetY?: number;
}

export interface SelectedTag {
  id: string;
  productId: string;
  name: string;
  price: string;
  originalPrice?: string;
  cartonPrice?: string;
  showCartonPrice?: boolean;
  unitName?: string;
  styles?: TagStyleOverrides;
}

export interface TagStyles {
  nameFontSize: number;
  priceFontSize: number;
  unitFontSize: number;
  cartonPriceFontSize?: number;
  pieceFontSize?: number;
  codeFontSize?: number;
  dateFontSize?: number;
  nameColor: string;
  priceColor: string;
  unitColor: string;
  currencyColor: string;
  originalPriceColor: string;
  previewZoom: number;
  showLogo: boolean;
  logoUrl: string | null;
  logoSize: number;
  topMargin: number;
  bottomMargin: number;
  leftMargin: number;
  rightMargin: number;
  tagHeight: number;
  showBorder: boolean;
  showUnit: boolean;
  showOriginalPrice: boolean;
  template: TagTemplate;
  backgroundColor: string;
  nameBackgroundColor?: string;
  currencySymbolType: CurrencySymbolType;
  currencySymbolImage: string | null;
  currencySymbolSize: number;
  currencySymbolPosition: 'before' | 'after' | 'superscript_before' | 'superscript_after';
  currencySymbolMargin: number;
  nameOffsetX?: number;
  nameOffsetY?: number;
  priceOffsetX?: number;
  priceOffsetY?: number;
  cartonPriceOffsetX?: number;
  cartonPriceOffsetY?: number;
  logoOffsetX?: number;
  logoOffsetY?: number;
}

export interface SavedTagList {
  id: string;
  name: string;
  date: string;
  tags: SelectedTag[];
  styles: Omit<TagStyles, 'previewZoom'>;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  balance?: number; // Positive = We owe supplier
}

export interface SupplierTransaction {
  id: string;
  supplierId: string;
  date: string;
  type: 'bill' | 'payment'; // bill = we owe more, payment = we paid
  amount: number;
  notes?: string;
  reference?: string;
}

export interface Shift {
  id: string;
  userId: string;
  userName: string;
  startTime: string;
  endTime?: string;
  startCash: number;
  endCash?: number;
  expectedCash?: number;
  difference?: number;
  status: 'open' | 'closed';
  notes?: string;
}

export interface PurchaseOrder {
  id: string;
  supplierId: string;
  date: string;
  status: 'pending' | 'received' | 'cancelled';
  totalAmount: number;
  items: {
    productId: string;
    quantity: number;
    costPrice: number;
  }[];
  notes?: string;
}

export interface Settings {
  orgName: string;
  taxNumber?: string;
  invoiceTerms?: string;
  taxRate?: number; // VAT %
  receiptHeader?: string;
  receiptFooter?: string;
  receiptLogo?: string | null;
  currency?: string;
  enableLowStockAlerts?: boolean;
  showLogoOnReceipt?: boolean;
  showHeaderOnReceipt?: boolean;
  showFooterOnReceipt?: boolean;
  enableSoundEffects?: boolean;
  themeColor?: string;
  expiryAlertDays: number;
  currencySymbolType: CurrencySymbolType;
  currencySymbolImage: string | null;
  defaultPaymentMethod?: 'cash' | 'card';
}

// --- NEW TYPES FOR UPGRADES ---

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

export interface HeldOrder {
  id: string;
  date: string;
  customerName?: string;
  amount: number;
  note?: string;
  cart: CartItem[]; 
}

export interface CustomerTrust {
  id: string;
  customerId: string;
  customerName: string;
  productId: string;
  productName: string;
  totalQty: number;
  takenQty: number;
  remainingQty: number;
  date: string;
  lastUpdate: string;
  notes: string;
  status: 'active' | 'completed';
  history: {
      id: string;
      date: string;
      qty: number;
      type: 'add' | 'withdraw';
      note: string;
  }[];
}

export interface ActivityLog {
  id: string;
  action: string;
  details?: string;
  timestamp: string;
  user?: string;
  type: 'info' | 'warning' | 'error' | 'success';
}

export type FrozenChickenThemeId = 'frost' | 'classic' | 'dark_tv' | 'fresh';

export interface FrozenChickenPriceItem {
  id: string;
  weightLabel: string;
  unitLabel?: string;
  price: string;
  oldPrice?: string;
  productId?: string;
  note?: string;
  isAvailable?: boolean;
}

export interface FrozenChickenCompany {
  id: string;
  name: string;
  subtitle?: string;
  accentColor: string;
  logoUrl?: string | null;
  items: FrozenChickenPriceItem[];
  isVisible?: boolean;
}

export interface FrozenChickenBoardConfig {
  columns: 1 | 2 | 3 | 4;
  theme: FrozenChickenThemeId;
  showHeader: boolean;
  showDate: boolean;
  showTaxNote: boolean;
  showOldPrices: boolean;
  showUnits: boolean;
  titleSize: number;
  itemSize: number;
  priceSize: number;
  printOrientation?: 'auto' | 'portrait' | 'landscape';
  printSinglePage?: boolean;
}

export interface FrozenChickenBoard {
  id: string;
  name: string;
  title: string;
  subtitle?: string;
  date: string;
  companies: FrozenChickenCompany[];
  config: FrozenChickenBoardConfig;
}

