import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  PriceGroup,
  PriceGroupBoard,
  PriceGroupItem,
  Product,
  Unit,
  PriceGroupStyles,
  PriceGroupTheme,
} from '../types';
import { db } from '../services/supabase';
import { useSystemSettings } from './SystemSettingsContext';
import { CurrencySymbolRenderer } from './CurrencySymbolRenderer';
import { toPng } from 'html-to-image';
import {
  Plus,
  Trash2,
  Save,
  Printer,
  FolderOpen,
  Loader2,
  Download,
  X,
  ZoomIn,
  ZoomOut,
  Search,
  Copy,
  LayoutGrid,
  Star,
  FilePlus,
  Layers,
  Smartphone,
  Monitor,
  Layout,
  Zap,
  Flame,
  Crown,
  Boxes,
  Type,
  Paintbrush,
  Check,
  Grid,
  Diamond,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Trash,
  Sparkles,
  Moon,
  Calendar,
  Leaf,
  ShoppingBag,
  Play,
  Pause,
  Maximize2,
  Minimize2,
  Tv,
  Clock,
  Megaphone,
  Upload,
  CheckSquare,
  Square,
  SlidersHorizontal,
  Eye,
  EyeOff,
  RotateCcw,
  Snowflake,
  Coffee,
  Table2,
  Cpu,
  Edit3,
  ShieldCheck,
  Package,
  Building2,
  Image as ImageIcon,
  Award,
} from 'lucide-react';

type AspectMode = 'a4_landscape' | 'a4_portrait' | 'screen_16_9' | 'screen_9_16';

const ASPECT_DIMENSIONS: Record<
  AspectMode,
  { width: number; height: number; cssWidth: string; cssHeight: string; label: string }
> = {
  a4_landscape: {
    width: 1122,
    height: 794,
    cssWidth: '297mm',
    cssHeight: '210mm',
    label: 'A4 عرضي (طباعة)',
  },
  a4_portrait: {
    width: 794,
    height: 1122,
    cssWidth: '210mm',
    cssHeight: '297mm',
    label: 'A4 طولي (بوستر)',
  },
  screen_16_9: {
    width: 1280,
    height: 720,
    cssWidth: '1280px',
    cssHeight: '720px',
    label: 'شاشة عرضية 16:9',
  },
  screen_9_16: {
    width: 720,
    height: 1280,
    cssWidth: '720px',
    cssHeight: '1280px',
    label: 'شاشة طولية 9:16',
  },
};

const POSTER_COLOR_PALETTES = [
  {
    id: 'emerald_gold',
    label: 'أخضر فاخر',
    primaryColor: '#1f5f41',
    brandGoldColor: '#c29947',
    borderColor: '#273830',
    backgroundColor: '#e9edf0',
  },
  {
    id: 'royal_blue',
    label: 'أزرق ملكي',
    primaryColor: '#1d4ed8',
    brandGoldColor: '#c89d45',
    borderColor: '#1e3a5f',
    backgroundColor: '#edf1f7',
  },
  {
    id: 'crimson_promo',
    label: 'أحمر عروض',
    primaryColor: '#b91c1c',
    brandGoldColor: '#d97706',
    borderColor: '#451a1a',
    backgroundColor: '#f4efef',
  },
  {
    id: 'navy_gold',
    label: 'كحلي وذهبي',
    primaryColor: '#1e293b',
    brandGoldColor: '#d4a84f',
    borderColor: '#1e293b',
    backgroundColor: '#eef0f4',
  },
  {
    id: 'burgundy_classic',
    label: 'عنابي كلاسيكي',
    primaryColor: '#7f1d1d',
    brandGoldColor: '#d4a84f',
    borderColor: '#3f1d1d',
    backgroundColor: '#f3efef',
  },
  {
    id: 'teal_modern',
    label: 'تيل عصري',
    primaryColor: '#0f766e',
    brandGoldColor: '#c29947',
    borderColor: '#164e63',
    backgroundColor: '#ebf2f2',
  },
];

const createBrandPosterStarterItems = (): PriceGroupItem[] => [
  { id: crypto.randomUUID(), label: 'الصنف الأول', price: '14.00', unit: 'حبة', posterSection: 'top' },
  { id: crypto.randomUUID(), label: 'الصنف الثاني', price: '18.50', unit: 'حبة', posterSection: 'top' },
  { id: crypto.randomUUID(), label: 'الصنف الثالث', price: '22.00', unit: 'عبوة', posterSection: 'top' },
  { id: crypto.randomUUID(), label: 'الصنف الرابع', price: '25.50', unit: 'عبوة', posterSection: 'top' },
  { id: crypto.randomUUID(), label: 'عرض مميز 1', price: '39.95', unit: 'كرتون', posterSection: 'bottom' },
  { id: crypto.randomUUID(), label: 'عرض مميز 2', price: '49.00', unit: 'كرتون', posterSection: 'bottom', topMiniTag: 'عرض خاص' },
];

const DEFAULT_STYLES: PriceGroupStyles = {
  primaryColor: '#006C35',
  backgroundColor: '#ffffff',
  textColor: '#0f172a',
  priceColor: '#006C35',
  secondaryColor: '#C5A059',
  borderColor: '#006C35',
  titleFontSize: 48,
  itemFontSize: 22,
  priceFontSize: 38,
  currencyFontSize: 16,
  titleWeight: '900',
  itemWeight: '700',
  priceWeight: '900',
  columns: 1,
  borderWidth: 8,
  padding: 32,
  boardsPerPage: 2,
  showGeometricPattern: true,
  currencySymbolType: 'icon',
  currencySymbolImage: null,
  aspectMode: 'a4_landscape',
  showClock: true,
  showTicker: false,
  tickerText: 'أهلاً بكم — عروض وتخفيضات طازجة يومياً، الأسعار شاملة ضريبة القيمة المضافة 15%',
  slideDurationSec: 10,
  showBoardFooter: true,
  brandName: 'اسم الشركة',
  brandArabicName: 'اسم الشركة',
  brandSubName: '',
  posterTopBadge: 'عروض خاصة حصرية',
  posterFooterText: 'جودة مضمونة وأسعار مميزة - الخيار الأمثل لعائلتك',
  brandGoldColor: '#C29947',
  showBrandRibbon: true,
  posterShowImages: false,
  posterColumns: 0,
};

const compressImageToDataUrl = (file: File, maxDim = 360): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png', 0.85));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

const calcDiscountPercent = (priceStr?: string, originalStr?: string): number | null => {
  const p = parseFloat(String(priceStr || '').replace(/[^\d.]/g, ''));
  const o = parseFloat(String(originalStr || '').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(p) || !Number.isFinite(o) || o <= p || o <= 0) return null;
  const pct = Math.round(((o - p) / o) * 100);
  return pct > 0 && pct < 100 ? pct : null;
};

export const PriceGroupManager: React.FC = () => {
  const { settings } = useSystemSettings();
  const [products, setProducts] = useState<Product[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [projects, setProjects] = useState<PriceGroup[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  // Project State
  const [projectName, setProjectName] = useState('شاشة عروض الأسعار');
  const [boards, setBoards] = useState<PriceGroupBoard[]>([
    {
      id: 'board_a',
      title: 'قائمة الأصناف المختارة',
      subtitle: 'الأسعار شاملة ضريبة القيمة المضافة',
      items: [],
      isActive: true,
    },
    {
      id: 'board_b',
      title: 'عروض اليوم المميزة',
      subtitle: 'سارية حتى نفاد الكمية',
      items: [],
      isActive: true,
    },
  ]);
  const [activeBoardIdx, setActiveBoardIdx] = useState(0);

  const [showLogo, setShowLogo] = useState(true);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [themeId, setThemeId] = useState<PriceGroupTheme>('geometric_luxe');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(55);
  const [autoFitEnabled, setAutoFitEnabled] = useState(true);

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const isProgrammaticChange = useRef(true);

  // UI / Modals
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());
  const [archiveSearch, setArchiveSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'content' | 'styling' | 'display'>('content');
  const [boardsPerPage, setBoardsPerPage] = useState<1 | 2>(2);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title?: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [downloadDialog, setDownloadDialog] = useState<{
    isOpen: boolean;
    fileName: string;
    targetId?: string;
  } | null>(null);
  const [saveProjectDialog, setSaveProjectDialog] = useState<{
    isOpen: boolean;
    projectName: string;
  } | null>(null);
  const [showAdvancedColors, setShowAdvancedColors] = useState(false);
  const [themeCategory, setThemeCategory] = useState<'all' | 'tv_dark' | 'retail_promo' | 'editorial'>('all');
  const [showBoardFloatingBar, setShowBoardFloatingBar] = useState(false);
  const [inlineEditEnabled, setInlineEditEnabled] = useState(true);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Live Presentation / Digital Signage Mode
  const [isPresenting, setIsPresenting] = useState(false);
  const [presentSlideIdx, setPresentSlideIdx] = useState(0);
  const [isSlidePlaying, setIsSlidePlaying] = useState(true);
  const [hudVisible, setHudVisible] = useState(true);
  const [liveTime, setLiveTime] = useState(() => new Date());
  const [presentScale, setPresentScale] = useState(1);

  const canvasViewportRef = useRef<HTMLDivElement>(null);
  const presentationRef = useRef<HTMLDivElement>(null);
  const hudTimeoutRef = useRef<number | null>(null);

  const [styles, setStyles] = useState<PriceGroupStyles>({
    ...DEFAULT_STYLES,
    currencySymbolType: settings.currencySymbolType || 'icon',
    currencySymbolImage: settings.currencySymbolImage || null,
  });

  const aspectMode: AspectMode = styles.aspectMode || 'a4_landscape';
  const currentAspect = ASPECT_DIMENSIONS[aspectMode];
  const effectiveBoardsPerPage: 1 | 2 = aspectMode === 'a4_landscape' ? boardsPerPage : 1;

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  // Track unsaved changes
  useEffect(() => {
    if (isProgrammaticChange.current) {
      isProgrammaticChange.current = false;
      return;
    }
    setHasUnsavedChanges(true);
  }, [boards, styles, themeId, projectName, showLogo, logoUrl, boardsPerPage]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!(window as any).sf_unsaved_changes) {
      (window as any).sf_unsaved_changes = {};
    }
    (window as any).sf_unsaved_changes['price_groups'] = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  useEffect(() => {
    setStyles((prev) => ({
      ...prev,
      currencySymbolType: settings.currencySymbolType || prev.currencySymbolType,
      currencySymbolImage: settings.currencySymbolImage || prev.currencySymbolImage,
    }));
  }, [settings.currencySymbolType, settings.currencySymbolImage]);

  useEffect(() => {
    fetchData();
  }, []);

  // Live clock tick (used in TV clock & preview)
  useEffect(() => {
    const timer = window.setInterval(() => setLiveTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-Fit canvas zoom to viewport
  const computeFitZoom = useCallback(() => {
    const el = canvasViewportRef.current;
    if (!el) return;
    const availW = Math.max(240, el.clientWidth - 64);
    const availH = Math.max(200, el.clientHeight - 88);
    const scaleX = availW / currentAspect.width;
    const scaleY = availH / currentAspect.height;
    const fitPct = Math.max(20, Math.min(130, Math.floor(Math.min(scaleX, scaleY) * 100)));
    setPreviewZoom(fitPct);
  }, [currentAspect.width, currentAspect.height]);

  useEffect(() => {
    if (!autoFitEnabled) return;
    computeFitZoom();
    const el = canvasViewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => computeFitZoom());
    obs.observe(el);
    return () => obs.disconnect();
  }, [autoFitEnabled, computeFitZoom]);

  // Active boards for live slideshow
  const activeSlides = useMemo(() => {
    const filtered = boards.filter((b) => b.isActive !== false);
    return filtered.length > 0 ? filtered : boards;
  }, [boards]);

  // Auto-advance slideshow in presentation mode
  useEffect(() => {
    if (!isPresenting || !isSlidePlaying || activeSlides.length <= 1) return;
    const sec = Math.max(3, styles.slideDurationSec || 10);
    const timer = window.setInterval(() => {
      setPresentSlideIdx((prev) => (prev + 1) % activeSlides.length);
    }, sec * 1000);
    return () => window.clearInterval(timer);
  }, [isPresenting, isSlidePlaying, activeSlides.length, styles.slideDurationSec]);

  // Scale presentation screen to fit full viewport
  useEffect(() => {
    if (!isPresenting) return;
    const calcScale = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const s = Math.min(vw / currentAspect.width, vh / currentAspect.height);
      setPresentScale(s);
    };
    calcScale();
    window.addEventListener('resize', calcScale);
    return () => window.removeEventListener('resize', calcScale);
  }, [isPresenting, currentAspect.width, currentAspect.height]);

  // Keyboard shortcuts in presentation mode
  useEffect(() => {
    if (!isPresenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        exitPresentation();
      } else if (e.key === 'ArrowLeft') {
        setPresentSlideIdx((p) => (p + 1) % activeSlides.length);
      } else if (e.key === 'ArrowRight') {
        setPresentSlideIdx((p) => (p - 1 + activeSlides.length) % activeSlides.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsSlidePlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPresenting, activeSlides.length]);

  const wakeHud = () => {
    setHudVisible(true);
    if (hudTimeoutRef.current) window.clearTimeout(hudTimeoutRef.current);
    hudTimeoutRef.current = window.setTimeout(() => setHudVisible(false), 3200);
  };

  const enterPresentation = () => {
    const activeIdxInSlides = activeSlides.findIndex((b) => b.id === boards[activeBoardIdx]?.id);
    setPresentSlideIdx(activeIdxInSlides >= 0 ? activeIdxInSlides : 0);
    setIsSlidePlaying(activeSlides.length > 1);
    setIsPresenting(true);
    wakeHud();
    if (presentationRef.current?.requestFullscreen) {
      presentationRef.current.requestFullscreen().catch(() => {});
    }
  };

  const exitPresentation = () => {
    setIsPresenting(false);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [pjs, p, u] = await Promise.all([
        db.priceGroups.getAll(),
        db.products.getAll(),
        db.units.getAll(),
      ]);
      setProjects(pjs as PriceGroup[]);
      setProducts(p);
      setUnits(u);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const unitMap = useMemo(() => {
    const m = new Map<string, string>();
    units.forEach((u) => m.set(u.id, u.name));
    return m;
  }, [units]);

  const executeSave = async (finalName: string) => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      // Keep small compressed logo (<120KB) safely; strip oversized strings to respect Firestore limits
      const safeLogo = logoUrl && logoUrl.length < 140000 ? logoUrl : null;
      const safeCurrencyImg =
        styles.currencySymbolImage && styles.currencySymbolImage.length < 120000
          ? styles.currencySymbolImage
          : null;

      const projectData: PriceGroup = {
        id: activeProjectId || crypto.randomUUID(),
        name: finalName.trim() || 'مشروع شاشات',
        date: new Date().toISOString(),
        boards,
        showLogo,
        logoUrl: safeLogo,
        themeId,
        styles: {
          ...styles,
          boardsPerPage,
          currencySymbolImage: safeCurrencyImg,
        },
      };
      await db.priceGroups.upsert(projectData);

      isProgrammaticChange.current = true;
      setActiveProjectId(projectData.id);
      setProjectName(projectData.name);
      setHasUnsavedChanges(false);

      fetchData();
      setSaveSuccess(true);
      showToast('تم حفظ مشروع الشاشات بنجاح');
      setTimeout(() => setSaveSuccess(false), 2600);
    } catch (e) {
      console.error(e);
      showToast('حدث خطأ أثناء حفظ المشروع', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = () => {
    if (!activeProjectId) {
      setSaveProjectDialog({ isOpen: true, projectName });
    } else {
      executeSave(projectName);
    }
  };

  // Board Operations
  const safeBoardIdx = Math.min(activeBoardIdx, Math.max(0, boards.length - 1));
  const currentBoard = boards[safeBoardIdx] || boards[0];

  const addNewBoard = () => {
    const nextNum = boards.length + 1;
    const newBoard: PriceGroupBoard = {
      id: crypto.randomUUID(),
      title: `شاشة العرض ${nextNum}`,
      subtitle: 'الأسعار شاملة ضريبة القيمة المضافة',
      items: [],
      isActive: true,
    };
    setBoards((prev) => [...prev, newBoard]);
    setActiveBoardIdx(boards.length);
    showToast(`تمت إضافة ${newBoard.title}`);
  };

  const duplicateCurrentBoard = () => {
    if (!currentBoard) return;
    const copyBoard: PriceGroupBoard = {
      ...currentBoard,
      id: crypto.randomUUID(),
      title: `${currentBoard.title} (نسخة)`,
      items: currentBoard.items.map((item) => ({ ...item, id: crypto.randomUUID() })),
    };
    setBoards((prev) => {
      const next = [...prev];
      next.splice(safeBoardIdx + 1, 0, copyBoard);
      return next;
    });
    setActiveBoardIdx(safeBoardIdx + 1);
    showToast('تم نسخ الشاشة بنجاح');
  };

  const deleteBoard = (idx: number) => {
    if (boards.length <= 1) return;
    setConfirmDialog({
      isOpen: true,
      title: 'حذف الشاشة',
      message: `هل تريد حذف "${boards[idx].title}" وجميع الأصناف بداخلها؟`,
      onConfirm: () => {
        setBoards((prev) => prev.filter((_, i) => i !== idx));
        setActiveBoardIdx((prevIdx) => Math.max(0, prevIdx >= idx ? prevIdx - 1 : prevIdx));
        setConfirmDialog(null);
      },
    });
  };

  const moveBoardOrder = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= boards.length) return;
    setBoards((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
    setActiveBoardIdx(target);
  };

  // Item Operations (active-board & boardId-scoped for inline canvas editing)
  const updateBoardField = (
    boardId: string,
    patch: Partial<Pick<PriceGroupBoard, 'title' | 'subtitle'>>
  ) => {
    setBoards((prev) => prev.map((b) => (b.id === boardId ? { ...b, ...patch } : b)));
  };

  const updateBoardItem = (
    boardId: string,
    itemId: string,
    patch: Partial<PriceGroupItem>
  ) => {
    setBoards((prev) =>
      prev.map((b) =>
        b.id === boardId
          ? {
              ...b,
              items: b.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
            }
          : b
      )
    );
  };

  const addManualItemToBoard = (boardId: string) => {
    const idx = boards.findIndex((b) => b.id === boardId);
    if (idx >= 0) setActiveBoardIdx(idx);
    const newItem: PriceGroupItem = {
      id: crypto.randomUUID(),
      label: 'صنف جديد',
      price: '0.00',
      originalPrice: '',
      unit: '',
      isOffer: false,
    };
    setBoards((prev) =>
      prev.map((b) => (b.id === boardId ? { ...b, items: [...b.items, newItem] } : b))
    );
  };

  const removeBoardItem = (boardId: string, itemId: string) => {
    setBoards((prev) =>
      prev.map((b) =>
        b.id === boardId ? { ...b, items: b.items.filter((it) => it.id !== itemId) } : b
      )
    );
  };

  const moveBoardItem = (boardId: string, itemId: string, dir: -1 | 1) => {
    setBoards((prev) =>
      prev.map((b) => {
        if (b.id !== boardId) return b;
        const idx = b.items.findIndex((it) => it.id === itemId);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= b.items.length) return b;
        const next = [...b.items];
        [next[idx], next[target]] = [next[target], next[idx]];
        return { ...b, items: next };
      })
    );
  };

  const openCatalogForBoard = (boardId: string) => {
    const idx = boards.findIndex((b) => b.id === boardId);
    if (idx >= 0) setActiveBoardIdx(idx);
    setSelectedProductIds(new Set());
    setShowProductPicker(true);
  };

  const addManualItem = () => {
    const targetBoard = boards[safeBoardIdx];
    if (targetBoard) {
      addManualItemToBoard(targetBoard.id);
    }
  };

  const addProductsToBoard = (itemsToAdd: Product[]) => {
    if (itemsToAdd.length === 0) return;
    const mapped: PriceGroupItem[] = itemsToAdd.map((product) => {
      const unitName = product.unitId ? unitMap.get(product.unitId) || '' : '';
      const hasDiscount =
        product.originalPrice &&
        parseFloat(product.originalPrice) > parseFloat(product.price || '0');
      return {
        id: crypto.randomUUID(),
        label: product.name,
        price: product.price || '0.00',
        originalPrice: product.originalPrice || '',
        unit: unitName,
        isOffer: Boolean(hasDiscount),
      };
    });
    setBoards((prev) =>
      prev.map((b, i) =>
        i === safeBoardIdx ? { ...b, items: [...b.items, ...mapped] } : b
      )
    );
    setSelectedProductIds(new Set());
    setShowProductPicker(false);
    showToast(`تمت إضافة ${mapped.length} صنف إلى الشاشة`);
  };

  const executeSaveAsImage = async (
    fileName: string,
    targetId: string = 'board-preview-container'
  ) => {
    const element = document.getElementById(targetId);
    if (!element) return;
    setIsExportingPng(true);
    try {
      await new Promise((r) => setTimeout(r, 90));
      const dataUrl = await toPng(element, {
        quality: 1,
        pixelRatio: 2,
        skipFonts: true,
      });
      const link = document.createElement('a');
      link.download = `${fileName}.png`;
      link.href = dataUrl;
      link.click();
      showToast('تم تصدير الصورة بنجاح');
    } catch (err) {
      console.error('Error saving image:', err);
      showToast('حدث خطأ أثناء تصدير الصورة', 'error');
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDuplicateProject = async (e: React.MouseEvent, pj: PriceGroup) => {
    e.stopPropagation();
    const newProject: PriceGroup = {
      ...pj,
      id: crypto.randomUUID(),
      name: `${pj.name} (نسخة)`,
      date: new Date().toISOString(),
    };
    try {
      await db.priceGroups.upsert(newProject);
      setProjects([newProject, ...projects]);
      loadProject(newProject);
      showToast('تم نسخ المشروع');
    } catch (err) {
      showToast('حدث خطأ أثناء النسخ', 'error');
    }
  };

  const loadProject = (pj: PriceGroup) => {
    isProgrammaticChange.current = true;
    setActiveProjectId(pj.id);
    setProjectName(pj.name);
    const legacyItems = (pj as any).items || [];
    const migratedBoards: PriceGroupBoard[] =
      pj.boards && pj.boards.length > 0
        ? pj.boards.map((b) => ({ ...b, isActive: b.isActive !== false }))
        : [
            {
              id: 'board_a',
              title: pj.name || 'الشاشة الأولى',
              items: legacyItems,
              isActive: true,
            },
            { id: 'board_b', title: 'الشاشة الثانية', items: [], isActive: true },
          ];
    setBoards(migratedBoards);
    setActiveBoardIdx(0);
    setShowLogo(pj.showLogo ?? true);
    setLogoUrl(pj.logoUrl || null);
    setThemeId(pj.themeId || 'geometric_luxe');
    if (pj.styles) {
      setStyles({
        ...DEFAULT_STYLES,
        ...pj.styles,
        currencySymbolImage:
          pj.styles.currencySymbolImage || settings.currencySymbolImage || null,
      });
      setBoardsPerPage(pj.styles.boardsPerPage || 2);
    }
    setActiveTab('content');
    setHasUnsavedChanges(false);
  };

  const createNew = () => {
    isProgrammaticChange.current = true;
    setActiveProjectId(null);
    setProjectName('شاشة عروض جديدة');
    setBoards([
      {
        id: 'board_a',
        title: 'قائمة الأصناف - 1',
        subtitle: 'الأسعار شاملة ضريبة القيمة المضافة',
        items: [],
        isActive: true,
      },
      {
        id: 'board_b',
        title: 'عروض اليوم - 2',
        subtitle: 'تخفيضات مميزة',
        items: [],
        isActive: true,
      },
    ]);
    setActiveBoardIdx(0);
    setActiveTab('content');
    setHasUnsavedChanges(false);
  };

  // Categories & Filtered Products for Picker
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return products
      .filter((p) => {
        if (selectedCategory !== 'ALL' && (p.category || '').trim() !== selectedCategory) {
          return false;
        }
        if (!term) return true;
        return (
          p.name.toLowerCase().includes(term) || p.code.toLowerCase().includes(term)
        );
      })
      .slice(0, 60);
  }, [searchTerm, products, selectedCategory]);

  const filteredProjects = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => p.name.toLowerCase().includes(q));
  }, [projects, archiveSearch]);

  const themesList: Array<{
    id: PriceGroupTheme;
    name: string;
    subtitle: string;
    category: 'tv_dark' | 'retail_promo' | 'editorial';
    icon: React.ComponentType<{ size?: number | string; className?: string }>;
    previewBg: string;
    previewHeader: string;
    previewCardBg: string;
    previewAccent: string;
    previewLayout: 'rows' | 'grid' | 'ledger' | 'poster' | 'framed';
    isDark?: boolean;
  }> = [
    {
      id: 'dark_menu_board',
      name: 'منيو شاشات فاخر',
      subtitle: 'أوبسيديان ونحاس دافئ للـ TV',
      category: 'tv_dark',
      icon: Tv,
      previewBg: '#0c1220',
      previewHeader: '#d99b38',
      previewCardBg: '#161f33',
      previewAccent: '#f5c26b',
      previewLayout: 'rows',
      isDark: true,
    },
    {
      id: 'neon_promo_tv',
      name: 'عروض التلفاز الكبرى',
      subtitle: 'بث عالي التباين للعروض',
      category: 'tv_dark',
      icon: Flame,
      previewBg: '#090d16',
      previewHeader: '#c81e1e',
      previewCardBg: '#141b2d',
      previewAccent: '#f5b82e',
      previewLayout: 'grid',
      isDark: true,
    },
    {
      id: 'cafe_artisan',
      name: 'مقهى ومخبوزات راقية',
      subtitle: 'إسبريسو محمص وكريم دافئ',
      category: 'tv_dark',
      icon: Coffee,
      previewBg: '#181412',
      previewHeader: '#c88a4b',
      previewCardBg: '#241e1b',
      previewAccent: '#e6b87d',
      previewLayout: 'framed',
      isDark: true,
    },
    {
      id: 'electronics_sleek',
      name: 'إلكترونيات ومعارض تقنية',
      subtitle: 'تيتانيوم داكن ودقة هندسية',
      category: 'tv_dark',
      icon: Cpu,
      previewBg: '#09090b',
      previewHeader: '#0ea5e9',
      previewCardBg: '#141418',
      previewAccent: '#38bdf8',
      previewLayout: 'grid',
      isDark: true,
    },
    {
      id: 'elegant_gold',
      name: 'الملكي الذهبي الفاخر',
      subtitle: 'كحلي ليلي وإطار ذهبي مزدوج',
      category: 'tv_dark',
      icon: Diamond,
      previewBg: '#0b1324',
      previewHeader: '#c9a252',
      previewCardBg: '#131f38',
      previewAccent: '#e3c073',
      previewLayout: 'framed',
      isDark: true,
    },
    {
      id: 'brand_promo_poster',
      name: 'بوستر عروض الشركات',
      subtitle: 'قالب عروض فاخر يناسب جميع الشركات',
      category: 'retail_promo',
      icon: Award,
      previewBg: '#e9edf0',
      previewHeader: '#1f5f41',
      previewCardBg: '#ffffff',
      previewAccent: '#c29947',
      previewLayout: 'poster',
    },
    {
      id: 'super_market',
      name: 'سوبر ماركت عصري',
      subtitle: 'بطاقات عروض فاخرة وواضحة',
      category: 'retail_promo',
      icon: ShoppingBag,
      previewBg: '#faf7f2',
      previewHeader: '#c2410c',
      previewCardBg: '#ffffff',
      previewAccent: '#b91c1c',
      previewLayout: 'grid',
    },
    {
      id: 'digital_punch',
      name: 'العروض القوية',
      subtitle: 'أشرطة أسعار بارزة للعرض الفوري',
      category: 'retail_promo',
      icon: Zap,
      previewBg: '#f8fafc',
      previewHeader: '#b91c1c',
      previewCardBg: '#ffffff',
      previewAccent: '#b91c1c',
      previewLayout: 'rows',
    },
    {
      id: 'butcher_frozen',
      name: 'مبردات ولحوم وطازج',
      subtitle: 'أزرق بحري ولمسة تبريد نقية',
      category: 'retail_promo',
      icon: Snowflake,
      previewBg: '#f2f7fb',
      previewHeader: '#0c2340',
      previewCardBg: '#ffffff',
      previewAccent: '#0369a1',
      previewLayout: 'rows',
    },
    {
      id: 'wholesale_ledger',
      name: 'قائمة الجملة والمستودعات',
      subtitle: 'جدول مؤسسي سويسري منسق',
      category: 'retail_promo',
      icon: Table2,
      previewBg: '#ffffff',
      previewHeader: '#0f172a',
      previewCardBg: '#f8fafc',
      previewAccent: '#0f766e',
      previewLayout: 'ledger',
    },
    {
      id: 'minimal_kiosk',
      name: 'كيوسك الخدمة الذكي',
      subtitle: 'بساطة اسكندنافية فائقة الوضوح',
      category: 'editorial',
      icon: Monitor,
      previewBg: '#f6f8fb',
      previewHeader: '#0369a1',
      previewCardBg: '#ffffff',
      previewAccent: '#0369a1',
      previewLayout: 'rows',
    },
    {
      id: 'geometric_luxe',
      name: 'المعماري الفاخر',
      subtitle: 'إطار مزدوج وتوازن تحريري راقٍ',
      category: 'editorial',
      icon: Layout,
      previewBg: '#fdfdfb',
      previewHeader: '#14532d',
      previewCardBg: '#ffffff',
      previewAccent: '#c29947',
      previewLayout: 'framed',
    },
    {
      id: 'modern_grid',
      name: 'الشبكة السويسرية',
      subtitle: 'بطاقات مواصفات وأسعار دقيقة',
      category: 'editorial',
      icon: Grid,
      previewBg: '#f5f7fa',
      previewHeader: '#1d4ed8',
      previewCardBg: '#ffffff',
      previewAccent: '#1d4ed8',
      previewLayout: 'grid',
    },
    {
      id: 'royal_minimal',
      name: 'الكلاسيكي الملكي',
      subtitle: 'ورق عاجي وزخرفة برونزية راقية',
      category: 'editorial',
      icon: Crown,
      previewBg: '#fbf7ee',
      previewHeader: '#7c4a15',
      previewCardBg: '#fffdf8',
      previewAccent: '#9a6b2f',
      previewLayout: 'framed',
    },
    {
      id: 'fresh_nature',
      name: 'الأسواق الطازجة',
      subtitle: 'أخضر عضوي للخضار والمخبوزات',
      category: 'editorial',
      icon: Leaf,
      previewBg: '#f4f8f4',
      previewHeader: '#166534',
      previewCardBg: '#ffffff',
      previewAccent: '#15803d',
      previewLayout: 'rows',
    },
    {
      id: 'abstract_gradient',
      name: 'الهدوء العصري الناعم',
      subtitle: 'بطاقات زجاجية وتدرج لؤلؤي هادئ',
      category: 'editorial',
      icon: Sparkles,
      previewBg: '#eef6f3',
      previewHeader: '#047857',
      previewCardBg: '#ffffff',
      previewAccent: '#0f766e',
      previewLayout: 'rows',
    },
    {
      id: 'ramadan_vibes',
      name: 'المواسم والأعياد الملكية',
      subtitle: 'زخرفة هندسية وهلال ذهبي فاخر',
      category: 'editorial',
      icon: Moon,
      previewBg: '#fcf9f0',
      previewHeader: '#7c4d12',
      previewCardBg: '#ffffff',
      previewAccent: '#b8862d',
      previewLayout: 'framed',
    },
  ];

  const DARK_THEME_IDS: PriceGroupTheme[] = [
    'dark_menu_board',
    'neon_promo_tv',
    'elegant_gold',
    'cafe_artisan',
    'electronics_sleek',
  ];

  const applyThemeWithRecommendedColors = (newThemeId: PriceGroupTheme) => {
    setThemeId(newThemeId);
    const themeColorMap: Partial<Record<PriceGroupTheme, Partial<PriceGroupStyles>>> = {
      dark_menu_board: {
        backgroundColor: '#0c1220',
        textColor: '#f8fafc',
        primaryColor: '#d99b38',
        secondaryColor: '#334155',
        priceColor: '#f5c26b',
        borderColor: '#25324a',
      },
      neon_promo_tv: {
        backgroundColor: '#090d16',
        textColor: '#f8fafc',
        primaryColor: '#c81e1e',
        secondaryColor: '#f5b82e',
        priceColor: '#f5b82e',
        borderColor: '#991b1b',
      },
      cafe_artisan: {
        backgroundColor: '#181412',
        textColor: '#f5ebd8',
        primaryColor: '#c88a4b',
        secondaryColor: '#8c5a2b',
        priceColor: '#e6b87d',
        borderColor: '#3e332c',
      },
      electronics_sleek: {
        backgroundColor: '#09090b',
        textColor: '#f4f4f5',
        primaryColor: '#0ea5e9',
        secondaryColor: '#38bdf8',
        priceColor: '#38bdf8',
        borderColor: '#27272a',
      },
      elegant_gold: {
        backgroundColor: '#0b1324',
        textColor: '#f8f5ec',
        primaryColor: '#c9a252',
        secondaryColor: '#d8b76a',
        priceColor: '#e3c073',
        borderColor: '#c9a252',
      },
      butcher_frozen: {
        backgroundColor: '#f2f7fb',
        textColor: '#0c2340',
        primaryColor: '#0c2340',
        secondaryColor: '#0284c7',
        priceColor: '#0369a1',
        borderColor: '#bae6fd',
      },
      wholesale_ledger: {
        backgroundColor: '#ffffff',
        textColor: '#0f172a',
        primaryColor: '#0f172a',
        secondaryColor: '#0f766e',
        priceColor: '#0f766e',
        borderColor: '#cbd5e1',
      },
      super_market: {
        backgroundColor: '#faf7f2',
        textColor: '#1e293b',
        primaryColor: '#c2410c',
        secondaryColor: '#ea580c',
        priceColor: '#b91c1c',
        borderColor: '#fed7aa',
      },
      digital_punch: {
        backgroundColor: '#f8fafc',
        textColor: '#0f172a',
        primaryColor: '#b91c1c',
        secondaryColor: '#d97706',
        priceColor: '#b91c1c',
        borderColor: '#cbd5e1',
      },
      minimal_kiosk: {
        backgroundColor: '#f6f8fb',
        textColor: '#0f172a',
        primaryColor: '#0369a1',
        secondaryColor: '#0ea5e9',
        priceColor: '#0369a1',
        borderColor: '#e2e8f0',
      },
      modern_grid: {
        backgroundColor: '#f5f7fa',
        textColor: '#0f172a',
        primaryColor: '#1d4ed8',
        secondaryColor: '#64748b',
        priceColor: '#1d4ed8',
        borderColor: '#cbd5e1',
      },
      royal_minimal: {
        backgroundColor: '#fbf7ee',
        textColor: '#3b2410',
        primaryColor: '#7c4a15',
        secondaryColor: '#b8862d',
        priceColor: '#7c4a15',
        borderColor: '#9a6b2f',
      },
      fresh_nature: {
        backgroundColor: '#f4f8f4',
        textColor: '#14331d',
        primaryColor: '#166534',
        secondaryColor: '#65a30d',
        priceColor: '#15803d',
        borderColor: '#bbf7d0',
      },
      abstract_gradient: {
        backgroundColor: '#eef6f3',
        textColor: '#0f2922',
        primaryColor: '#047857',
        secondaryColor: '#0f766e',
        priceColor: '#047857',
        borderColor: '#a7f3d0',
      },
      ramadan_vibes: {
        backgroundColor: '#fcf9f0',
        textColor: '#3b240c',
        primaryColor: '#7c4d12',
        secondaryColor: '#b8862d',
        priceColor: '#7c4d12',
        borderColor: '#b8862d',
      },
      geometric_luxe: {
        backgroundColor: '#fdfdfb',
        textColor: '#0f172a',
        primaryColor: '#14532d',
        secondaryColor: '#c29947',
        priceColor: '#14532d',
        borderColor: '#14532d',
      },
      brand_promo_poster: {
        backgroundColor: '#e9edf0',
        textColor: '#1f2937',
        primaryColor: '#1f5f41',
        secondaryColor: '#c29947',
        priceColor: '#1f2937',
        borderColor: '#273830',
        aspectMode: 'a4_portrait',
      },
    };

    const nextColors = themeColorMap[newThemeId];
    if (nextColors) {
      setStyles((prev) => ({
        ...prev,
        ...nextColors,
        ...(newThemeId === 'brand_promo_poster'
          ? {
              brandName:
                prev.brandName && prev.brandName !== 'Tanmiah'
                  ? prev.brandName
                  : currentBoard?.title || 'اسم الشركة',
              brandArabicName:
                prev.brandArabicName && prev.brandArabicName !== 'التنمية'
                  ? prev.brandArabicName
                  : 'اسم الشركة',
              brandSubName:
                prev.brandSubName && prev.brandSubName !== 'TANMIAH'
                  ? prev.brandSubName
                  : '',
              posterTopBadge: prev.posterTopBadge || 'عروض خاصة حصرية',
              posterFooterText:
                prev.posterFooterText && !prev.posterFooterText.includes('التنمية')
                  ? prev.posterFooterText
                  : 'جودة مضمونة وأسعار مميزة - الخيار الأمثل لعائلتك',
              brandGoldColor: prev.brandGoldColor || '#c29947',
              showBrandRibbon: prev.showBrandRibbon ?? true,
              posterShowImages: prev.posterShowImages ?? false,
              posterColumns: prev.posterColumns ?? 0,
            }
          : {}),
      }));
    } else if (DARK_THEME_IDS.includes(themeId)) {
      setStyles((prev) => ({
        ...prev,
        backgroundColor: '#ffffff',
        textColor: '#0f172a',
        primaryColor: '#14532d',
        secondaryColor: '#c29947',
        priceColor: '#14532d',
        borderColor: '#14532d',
      }));
    }

    if (newThemeId === 'brand_promo_poster') {
      setBoardsPerPage(1);
      setAutoFitEnabled(true);
      setBoards((prev) =>
        prev.map((b, idx) =>
          idx === safeBoardIdx && b.items.length === 0
            ? {
                ...b,
                title: b.title || 'عروض خاصة حصرية',
                subtitle: b.subtitle || 'جودة مضمونة وأسعار مميزة - الخيار الأمثل لعائلتك',
                items: createBrandPosterStarterItems(),
              }
            : b
        )
      );
    }
  };

  const colorPresets = [
    {
      name: 'زمردي وذهبي',
      colors: {
        primaryColor: '#14532d',
        secondaryColor: '#c29947',
        backgroundColor: '#fdfdfb',
        textColor: '#0f172a',
        priceColor: '#14532d',
        borderColor: '#14532d',
      },
    },
    {
      name: 'ليلي فاخر ذهبي',
      colors: {
        primaryColor: '#c9a252',
        secondaryColor: '#d8b76a',
        backgroundColor: '#0b1324',
        textColor: '#f8f5ec',
        priceColor: '#e3c073',
        borderColor: '#c9a252',
      },
    },
    {
      name: 'بحري وجليدي',
      colors: {
        primaryColor: '#0c2340',
        secondaryColor: '#0284c7',
        backgroundColor: '#f2f7fb',
        textColor: '#0c2340',
        priceColor: '#0369a1',
        borderColor: '#bae6fd',
      },
    },
    {
      name: 'إسبريسو وبرونز',
      colors: {
        primaryColor: '#c88a4b',
        secondaryColor: '#8c5a2b',
        backgroundColor: '#181412',
        textColor: '#f5ebd8',
        priceColor: '#e6b87d',
        borderColor: '#3e332c',
      },
    },
    {
      name: 'قرمزي عروض',
      colors: {
        primaryColor: '#b91c1c',
        secondaryColor: '#d97706',
        backgroundColor: '#faf7f2',
        textColor: '#1e293b',
        priceColor: '#b91c1c',
        borderColor: '#fecaca',
      },
    },
    {
      name: 'تيتانيوم وتقني',
      colors: {
        primaryColor: '#0ea5e9',
        secondaryColor: '#38bdf8',
        backgroundColor: '#09090b',
        textColor: '#f4f4f5',
        priceColor: '#38bdf8',
        borderColor: '#27272a',
      },
    },
  ];

  // Shared Price Block Renderer (supports direct inline editing of price & originalPrice)
  const renderPriceBlock = (
    item: PriceGroupItem,
    s: PriceGroupStyles,
    scale: number,
    options?: {
      priceColorOverride?: string;
      currencyColorOverride?: string;
      fontMono?: boolean;
      priceBoost?: number;
      boardId?: string;
      canEdit?: boolean;
      darkSurface?: boolean;
    }
  ) => {
    const discountPct = calcDiscountPercent(item.price, item.originalPrice);
    const pColor =
      options?.priceColorOverride || (item.isOffer ? '#ef4444' : s.priceColor);
    const cColor = options?.currencyColorOverride || s.textColor;
    const boost = options?.priceBoost || 1;
    const isEditable = Boolean(options?.canEdit && options?.boardId);

    return (
      <div className="flex flex-col items-end shrink-0">
        <div className="flex items-baseline gap-1.5 flex-nowrap">
          {isEditable && options?.boardId ? (
            <input
              type="text"
              dir="ltr"
              value={item.originalPrice || ''}
              onChange={(e) =>
                updateBoardItem(options.boardId!, item.id, { originalPrice: e.target.value })
              }
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.target.select()}
              placeholder="قبل"
              title="السعر قبل الخصم"
              className={`bg-transparent text-center line-through font-bold tabular-nums outline-none rounded border border-transparent transition-all ml-0.5 ${
                item.originalPrice
                  ? 'opacity-65 hover:border-dashed'
                  : 'max-w-0 px-0 opacity-0 group-hover/row:max-w-[54px] group-hover/row:px-1 group-hover/row:opacity-65 focus:max-w-[54px] focus:px-1 focus:opacity-95 overflow-hidden'
              } ${
                options?.darkSurface
                  ? 'hover:border-white/35 focus:border-white/75 focus:bg-white/10 placeholder:text-white/40'
                  : 'hover:border-slate-400/50 focus:border-sap-primary focus:bg-white/80 placeholder:text-slate-400'
              }`}
              style={{
                fontSize: `${Math.max(11, s.itemFontSize * scale * 0.72)}px`,
                color: cColor,
                width: item.originalPrice
                  ? `${Math.max(3.5, item.originalPrice.length + 1)}ch`
                  : undefined,
              }}
            />
          ) : (
            item.originalPrice && (
              <span
                className="line-through opacity-55 font-bold tabular-nums ml-1"
                style={{
                  fontSize: `${Math.max(11, s.itemFontSize * scale * 0.72)}px`,
                  color: cColor,
                }}
              >
                {item.originalPrice}
              </span>
            )
          )}

          {isEditable && options?.boardId ? (
            <input
              type="text"
              dir="ltr"
              value={item.price}
              onChange={(e) =>
                updateBoardItem(options.boardId!, item.id, { price: e.target.value })
              }
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.target.select()}
              placeholder="0.00"
              title="اضغط لتعديل السعر"
              className={`bg-transparent text-left font-black tabular-nums leading-none outline-none rounded px-1 -mx-1 border border-transparent hover:border-dashed focus:border-solid transition-colors ${
                options?.fontMono ? 'font-mono' : ''
              } ${
                options?.darkSurface
                  ? 'hover:border-white/40 focus:border-white/80 focus:bg-white/10 placeholder:text-white/35'
                  : 'hover:border-slate-400/60 focus:border-sap-primary focus:bg-white/85 placeholder:text-slate-400'
              }`}
              style={{
                fontSize: `${s.priceFontSize * scale * boost}px`,
                color: pColor,
                width: `${Math.max(3.4, (item.price || '0').length + 0.9)}ch`,
              }}
            />
          ) : (
            <span
              className={`font-black tabular-nums leading-none ${
                options?.fontMono ? 'font-mono' : ''
              }`}
              style={{
                fontSize: `${s.priceFontSize * scale * boost}px`,
                color: pColor,
              }}
            >
              {item.price}
            </span>
          )}

          <CurrencySymbolRenderer
            type={s.currencySymbolType || 'icon'}
            imageUrl={s.currencySymbolImage}
            color={cColor}
            style={{
              width: `${s.currencyFontSize * scale}px`,
              height: `${s.currencyFontSize * scale}px`,
            }}
          />
        </div>
        {discountPct && (
          <span
            className="text-[10px] font-black px-1.5 py-0.5 rounded bg-red-600 text-white mt-1 tabular-nums"
            style={{ fontSize: `${Math.max(9, 10 * scale)}px` }}
          >
            وفر {discountPct}%
          </span>
        )}
      </div>
    );
  };

  // Board Content Render Helper (plain function — preserves input focus on every keystroke)
  const renderBoardContent = ({
    board,
    s,
    isSmall = false,
    editable = false,
  }: {
    board: PriceGroupBoard;
    s: PriceGroupStyles;
    isSmall?: boolean;
    editable?: boolean;
  }) => {
    const canEdit = Boolean(editable && !isExportingPng && inlineEditEnabled);
    const isPortraitScreen = aspectMode === 'screen_9_16' || aspectMode === 'a4_portrait';
    const scale = isSmall ? 0.75 : aspectMode === 'screen_9_16' ? 0.92 : 1;
    const cols = Math.max(1, Math.min(3, s.columns || 1));
    const gridColsClass =
      cols === 3 ? 'grid-cols-3' : cols === 2 ? 'grid-cols-2' : 'grid-cols-1';

    const timeStr = liveTime.toLocaleTimeString('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const renderTitle = (
      className: string,
      style?: React.CSSProperties,
      darkHeader = false,
      extraWidthClass = 'w-full'
    ) => {
      if (!canEdit) {
        return (
          <h1 className={className} style={style}>
            {board.title}
          </h1>
        );
      }
      return (
        <input
          type="text"
          value={board.title}
          onChange={(e) => updateBoardField(board.id, { title: e.target.value })}
          onClick={(e) => e.stopPropagation()}
          placeholder="عنوان القائمة..."
          title="اضغط لتعديل عنوان القائمة"
          className={`${className} ${extraWidthClass} bg-transparent outline-none rounded-md px-1.5 -mx-1.5 border border-transparent hover:border-dashed focus:border-solid transition-colors ${
            darkHeader
              ? 'hover:border-white/40 focus:border-white/85 focus:bg-black/25 placeholder:text-white/45'
              : 'hover:border-slate-400/55 focus:border-sap-primary focus:bg-white/75 placeholder:text-slate-400'
          }`}
          style={style}
        />
      );
    };

    const renderSubtitle = (
      className: string,
      style?: React.CSSProperties,
      darkHeader = false
    ) => {
      if (!canEdit) {
        return board.subtitle ? (
          <p className={className} style={style}>
            {board.subtitle}
          </p>
        ) : null;
      }
      return (
        <input
          type="text"
          value={board.subtitle || ''}
          onChange={(e) => updateBoardField(board.id, { subtitle: e.target.value })}
          onClick={(e) => e.stopPropagation()}
          placeholder="أضف وصفاً فرعياً..."
          title="اضغط لتعديل الوصف الفرعي"
          className={`${className} w-full bg-transparent outline-none rounded px-1.5 -mx-1.5 border border-transparent hover:border-dashed focus:border-solid transition-colors ${
            !board.subtitle ? 'opacity-45 focus:opacity-95' : ''
          } ${
            darkHeader
              ? 'hover:border-white/35 focus:border-white/80 focus:bg-black/25 placeholder:text-white/40'
              : 'hover:border-slate-400/50 focus:border-sap-primary focus:bg-white/75 placeholder:text-slate-400'
          }`}
          style={style}
        />
      );
    };

    const renderItemLabel = (
      item: PriceGroupItem,
      className: string,
      style?: React.CSSProperties,
      darkSurface = false
    ) => {
      if (!canEdit) {
        return (
          <span className={className} style={style}>
            {item.label}
          </span>
        );
      }
      return (
        <textarea
          rows={1}
          value={item.label}
          ref={(el) => {
            if (el) {
              el.style.height = 'auto';
              el.style.height = `${el.scrollHeight}px`;
            }
          }}
          onInput={(e) => {
            const el = e.currentTarget;
            el.style.height = 'auto';
            el.style.height = `${el.scrollHeight}px`;
          }}
          onFocus={(e) => {
            const el = e.currentTarget;
            el.style.height = 'auto';
            el.style.height = `${el.scrollHeight}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          onChange={(e) => updateBoardItem(board.id, item.id, { label: e.target.value })}
          onClick={(e) => e.stopPropagation()}
          placeholder="اسم الصنف..."
          title="اضغط لتعديل اسم الصنف"
          className={`${className} block w-full min-w-0 resize-none overflow-hidden bg-transparent outline-none rounded-md px-1.5 py-0.5 -mx-1.5 border border-transparent hover:border-dashed focus:border-solid transition-all leading-snug ${
            darkSurface
              ? 'hover:border-white/35 focus:border-amber-400 focus:bg-slate-900/95 focus:text-white focus:ring-2 focus:ring-amber-400/35 focus:px-2 focus:py-1 placeholder:text-white/35'
              : 'hover:border-slate-400/55 focus:border-sap-primary focus:bg-white focus:text-slate-900 focus:ring-2 focus:ring-sap-primary/25 focus:px-2 focus:py-1 focus:shadow-sm placeholder:text-slate-400'
          }`}
          style={{ ...style, color: undefined }}
        />
      );
    };

    const renderItemUnit = (
      item: PriceGroupItem,
      className: string,
      style?: React.CSSProperties,
      darkSurface = false,
      inlineMode = false
    ) => {
      if (!canEdit) {
        if (!item.unit) return null;
        return inlineMode ? (
          <span className={className} style={style}>
            · {item.unit}
          </span>
        ) : (
          <div className={className} style={style}>
            {item.unit}
          </div>
        );
      }
      if (inlineMode) {
        return (
          <input
            type="text"
            value={item.unit || ''}
            onChange={(e) => updateBoardItem(board.id, item.id, { unit: e.target.value })}
            onClick={(e) => e.stopPropagation()}
            placeholder="الوحدة..."
            title="اضغط لتعديل الوحدة أو الوزن"
            style={{
              ...style,
              width: item.unit ? `${Math.max(4, item.unit.length + 1.5)}ch` : undefined,
            }}
            className={`${className} bg-transparent outline-none rounded px-1 border border-transparent hover:border-dashed focus:border-solid transition-all ${
              !item.unit
                ? 'max-w-0 px-0 opacity-0 group-hover/row:max-w-[110px] group-hover/row:px-1 group-hover/row:opacity-80 focus:max-w-[110px] focus:px-1 focus:opacity-100 overflow-hidden'
                : ''
            } ${
              darkSurface
                ? 'hover:border-white/35 focus:border-white/75 focus:bg-white/10 placeholder:text-white/35'
                : 'hover:border-slate-400/50 focus:border-sap-primary focus:bg-white/85 placeholder:text-slate-400'
            }`}
          />
        );
      }
      return (
        <input
          type="text"
          value={item.unit || ''}
          onChange={(e) => updateBoardItem(board.id, item.id, { unit: e.target.value })}
          onClick={(e) => e.stopPropagation()}
          placeholder="الوحدة / الوزن..."
          title="اضغط لتعديل الوحدة أو الوزن"
          style={style}
          className={`${className} w-full min-w-0 bg-transparent outline-none rounded px-1 -mx-1 border border-transparent hover:border-dashed focus:border-solid transition-all ${
            !item.unit
              ? 'max-h-0 opacity-0 group-hover/row:max-h-7 group-hover/row:opacity-85 focus:max-h-7 focus:opacity-100 overflow-hidden'
              : ''
          } ${
            darkSurface
              ? 'hover:border-white/35 focus:border-white/75 focus:bg-white/10 placeholder:text-white/35'
              : 'hover:border-slate-400/50 focus:border-sap-primary focus:bg-white/85 placeholder:text-slate-400'
          }`}
        />
      );
    };

    const renderItemBadge = (
      item: PriceGroupItem,
      className: string,
      style?: React.CSSProperties,
      fallbackText = 'عرض'
    ) => {
      if (!(item.isOffer || item.badgeText)) return null;
      if (!canEdit) {
        return (
          <span className={className} style={style}>
            {item.badgeText || fallbackText}
          </span>
        );
      }
      return (
        <input
          type="text"
          value={item.badgeText ?? ''}
          placeholder={fallbackText}
          onChange={(e) => updateBoardItem(board.id, item.id, { badgeText: e.target.value })}
          onClick={(e) => e.stopPropagation()}
          title="اضغط لتعديل نص الشارة"
          style={{
            ...style,
            width: `${Math.max(4.5, (item.badgeText || fallbackText).length + 1.5)}ch`,
          }}
          className={`${className} text-center outline-none border border-transparent focus:border-white/85 cursor-text`}
        />
      );
    };

    const renderRowHoverActions = (
      item: PriceGroupItem,
      idx: number,
      total: number,
      darkSurface = false
    ) => {
      if (!canEdit) return null;
      return (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`hidden group-hover/row:flex group-focus-within/row:flex items-center gap-0.5 rounded-md border px-1 py-0.5 shrink-0 ${
            darkSurface
              ? 'bg-slate-900/95 border-white/20 text-white/85'
              : 'bg-white border-slate-200 text-slate-600 shadow-xs'
          }`}
        >
          <button
            type="button"
            onClick={() => updateBoardItem(board.id, item.id, { isOffer: !item.isOffer })}
            className={`p-1 rounded transition-colors ${
              item.isOffer
                ? 'bg-amber-500 text-slate-950'
                : darkSurface
                ? 'hover:bg-white/15 text-amber-300'
                : 'hover:bg-amber-50 text-amber-600'
            }`}
            title={item.isOffer ? 'إلغاء تمييز العرض' : 'تمييز كعرض'}
          >
            <Zap size={12} fill={item.isOffer ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => moveBoardItem(board.id, item.id, -1)}
            className={`p-1 rounded disabled:opacity-25 transition-colors ${
              darkSurface ? 'hover:bg-white/15' : 'hover:bg-slate-100'
            }`}
            title="تحريك لأعلى"
          >
            <ChevronUp size={12} />
          </button>
          <button
            type="button"
            disabled={idx === total - 1}
            onClick={() => moveBoardItem(board.id, item.id, 1)}
            className={`p-1 rounded disabled:opacity-25 transition-colors ${
              darkSurface ? 'hover:bg-white/15' : 'hover:bg-slate-100'
            }`}
            title="تحريك لأسفل"
          >
            <ChevronDown size={12} />
          </button>
          <button
            type="button"
            onClick={() => removeBoardItem(board.id, item.id)}
            className={`p-1 rounded transition-colors ${
              darkSurface ? 'text-red-400 hover:bg-red-500/20' : 'text-red-500 hover:bg-red-50'
            }`}
            title="حذف الصنف"
          >
            <Trash2 size={12} />
          </button>
        </div>
      );
    };

    const renderInlineAddFooter = (darkSurface = false) => {
      if (!canEdit || board.items.length === 0) return null;
      return (
        <div
          onClick={(e) => e.stopPropagation()}
          className="pt-2.5 mt-1 flex items-center justify-center gap-2 relative z-10 shrink-0"
        >
          <button
            type="button"
            onClick={() => addManualItemToBoard(board.id)}
            className={`px-3 py-1 rounded-lg border border-dashed text-[11px] font-black flex items-center gap-1.5 transition-colors ${
              darkSurface
                ? 'border-white/25 text-white/85 hover:border-white/65 hover:bg-white/10'
                : 'border-slate-300 text-slate-600 hover:border-sap-primary hover:text-sap-primary hover:bg-white/90'
            }`}
          >
            <Plus size={13} />
            <span>إضافة صنف يدوي</span>
          </button>
          <button
            type="button"
            onClick={() => openCatalogForBoard(board.id)}
            className={`px-3 py-1 rounded-lg border text-[11px] font-black flex items-center gap-1.5 transition-colors ${
              darkSurface
                ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                : 'border-slate-200 bg-white/95 text-slate-700 hover:border-sap-primary hover:text-sap-primary'
            }`}
          >
            <ShoppingBag size={12} />
            <span>من المتجر</span>
          </button>
        </div>
      );
    };

    const renderEmptyState = (darkSurface = false) => (
      <div className="h-full min-h-[240px] flex flex-col items-center justify-center col-span-full">
        <Boxes
          size={52}
          className="mb-3 opacity-35"
          style={{ color: s.primaryColor }}
        />
        <p className="font-black text-xl opacity-55" style={{ color: s.textColor }}>
          الشاشة فارغة حالياً
        </p>
        <p className="font-bold text-xs mt-1 opacity-45" style={{ color: s.textColor }}>
          {canEdit
            ? 'أضف أول صنف مباشرة من هنا أو استورد منتجاتك من المتجر'
            : 'أضف منتجات من المتجر أو أنشئ أصنافاً يدوية'}
        </p>
        {canEdit && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-2.5 mt-4"
          >
            <button
              type="button"
              onClick={() => addManualItemToBoard(board.id)}
              className="px-3.5 py-2 rounded-lg text-white text-xs font-black flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
              style={{ backgroundColor: s.primaryColor }}
            >
              <Plus size={14} />
              <span>إضافة صنف يدوي</span>
            </button>
            <button
              type="button"
              onClick={() => openCatalogForBoard(board.id)}
              className={`px-3.5 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                darkSurface
                  ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-sap-primary hover:text-sap-primary'
              }`}
            >
              <ShoppingBag size={14} />
              <span>استيراد من المتجر</span>
            </button>
          </div>
        )}
      </div>
    );

    const renderTickerAndClockBar = (darkSurface = false) => {
      const showVatNotice = s.showBoardFooter !== false;
      if (!s.showClock && !s.showTicker && !showVatNotice) return null;
      return (
        <div
          className="mt-auto pt-3 border-t flex items-center justify-between gap-4 relative z-10 shrink-0 flex-wrap"
          style={{
            borderColor: darkSurface ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)',
          }}
        >
          {s.showTicker && s.tickerText ? (
            <div className="flex items-center gap-2.5 flex-1 min-w-[180px]">
              <span
                className="px-2 py-0.5 rounded-md text-[10px] font-black text-white shrink-0 tracking-wide"
                style={{ backgroundColor: s.primaryColor }}
              >
                تنويه
              </span>
              <p
                className="font-semibold truncate opacity-90"
                style={{
                  fontSize: `${Math.max(11.5, 13 * scale)}px`,
                  color: s.textColor,
                }}
              >
                {s.tickerText}
              </p>
            </div>
          ) : (
            <div
              className="text-[11px] font-medium opacity-60 truncate flex-1 min-w-0"
              style={{ color: s.textColor }}
            >
              {board.subtitle && !board.subtitle.includes('ضريبة القيمة المضافة')
                ? board.subtitle
                : ''}
            </div>
          )}

          <div className="flex items-center gap-4 shrink-0 mr-auto">
            {showVatNotice && (
              <div
                className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap opacity-80"
                style={{
                  fontSize: `${Math.max(10.5, 11.5 * scale)}px`,
                  color: s.textColor,
                }}
              >
                <ShieldCheck
                  size={Math.max(12, 13 * scale)}
                  style={{ color: s.primaryColor }}
                  className="shrink-0"
                />
                <span>الأسعار شاملة ضريبة القيمة المضافة 15%</span>
              </div>
            )}

            {s.showClock && aspectMode !== 'a4_landscape' && aspectMode !== 'a4_portrait' && (
              <div
                className="flex items-center gap-1.5 font-black tabular-nums font-mono shrink-0 opacity-90"
                style={{
                  fontSize: `${Math.max(13, 14.5 * scale)}px`,
                  color: s.textColor,
                }}
              >
                <Clock size={13.5 * scale} style={{ color: s.primaryColor }} />
                <span>{timeStr}</span>
              </div>
            )}
          </div>
        </div>
      );
    };

    // Theme 1: dark_menu_board (منيو شاشات فاخر - أوبسيديان ونحاس دافئ)
    if (themeId === 'dark_menu_board') {
      const bg = s.backgroundColor || '#0c1220';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
            backgroundImage: `
              radial-gradient(ellipse at 88% 8%, ${s.primaryColor}24 0%, transparent 48%),
              radial-gradient(ellipse at 12% 94%, ${s.primaryColor}12 0%, transparent 45%),
              linear-gradient(160deg, rgba(255,255,255,0.03) 0%, transparent 55%)
            `,
          }}
        >
          {/* Subtle Architectural Brass Inset Frame */}
          <div
            className="absolute inset-3 rounded-2xl pointer-events-none"
            style={{ border: `1px solid ${s.primaryColor}38` }}
          />
          <div
            className="absolute top-0 inset-x-0 h-1.5 pointer-events-none"
            style={{
              background: `linear-gradient(90deg, transparent 5%, ${s.primaryColor} 50%, transparent 95%)`,
            }}
          />

          <div
            className="flex items-center justify-between gap-5 pb-4 mb-5 border-b relative z-10 shrink-0"
            style={{ borderColor: `${s.primaryColor}30` }}
          >
            <div className="min-w-0 flex-1">
              {renderTitle(
                'font-black tracking-tight leading-tight text-balance',
                { fontSize: `${s.titleFontSize * scale}px`, color: s.primaryColor },
                true
              )}
              {renderSubtitle(
                'font-medium mt-1.5 opacity-75',
                {
                  fontSize: `${Math.max(12, s.itemFontSize * scale * 0.65)}px`,
                  color: s.textColor,
                },
                true
              )}
            </div>
            {showLogo && logoUrl && (
              <div className="p-2 rounded-xl bg-white/[0.06] border border-white/10 shrink-0">
                <img
                  src={logoUrl}
                  alt="شعار المتجر"
                  referrerPolicy="no-referrer"
                  className={`${isSmall ? 'h-11' : 'h-14'} object-contain`}
                />
              </div>
            )}
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-x-8 gap-y-2.5 content-start overflow-hidden relative z-10`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(true)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-center justify-between gap-3 py-2.5 px-4 rounded-xl border transition-colors"
                  style={{
                    backgroundColor: item.isOffer
                      ? `${s.primaryColor}1a`
                      : 'rgba(255,255,255,0.035)',
                    borderColor: item.isOffer
                      ? `${s.primaryColor}70`
                      : 'rgba(255,255,255,0.08)',
                  }}
                >
                  <span
                    className="font-mono font-bold tabular-nums opacity-45 shrink-0 select-none"
                    style={{
                      fontSize: `${Math.max(11, 12.5 * scale)}px`,
                      color: s.primaryColor,
                    }}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          {
                            fontSize: `${s.itemFontSize * scale}px`,
                            color: s.textColor,
                            lineHeight: 1.32,
                          },
                          true
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-[10px] font-black text-slate-950 shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'عرض'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-60 font-medium',
                          { color: s.textColor },
                          true
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, true)}
                    </div>
                  </div>

                  <div
                    className="hidden sm:block w-8 border-b border-dotted opacity-30 shrink-0"
                    style={{ borderColor: s.primaryColor }}
                  />

                  {renderPriceBlock(item, s, scale, {
                    priceColorOverride: item.isOffer ? '#fb923c' : s.priceColor,
                    currencyColorOverride: s.textColor,
                    fontMono: true,
                    boardId: board.id,
                    canEdit,
                    darkSurface: true,
                  })}
                </div>
              ))
            )}
          </div>

          {renderInlineAddFooter(true)}
          {renderTickerAndClockBar(true)}
        </div>
      );
    }

    // Theme 2: neon_promo_tv (عروض التلفاز الكبرى - بث عالي التباين)
    if (themeId === 'neon_promo_tv') {
      const bg = s.backgroundColor || '#090d16';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
            backgroundImage: `
              radial-gradient(ellipse at 92% 0%, ${s.primaryColor}38 0%, transparent 50%),
              radial-gradient(ellipse at 8% 100%, ${s.secondaryColor || '#f5b82e'}18 0%, transparent 45%)
            `,
          }}
        >
          {/* Broadcast Executive Header Banner */}
          <div
            className="flex items-center justify-between gap-5 px-6 py-4 rounded-2xl mb-5 shrink-0 relative overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
            style={{
              background: `linear-gradient(125deg, ${s.primaryColor} 0%, ${s.primaryColor}cc 68%, #0f172a 100%)`,
              borderBottom: `3px solid ${s.secondaryColor || '#f5b82e'}`,
            }}
          >
            <div className="min-w-0 flex-1 relative z-10">
              {renderTitle(
                'font-black text-white leading-tight tracking-tight text-balance',
                { fontSize: `${s.titleFontSize * scale}px` },
                true
              )}
              {renderSubtitle('text-white/85 font-semibold text-sm mt-1', undefined, true)}
            </div>
            {showLogo && logoUrl && (
              <div className="bg-white/95 p-2 rounded-xl shadow-md shrink-0 relative z-10">
                <img
                  src={logoUrl}
                  alt="شعار المتجر"
                  referrerPolicy="no-referrer"
                  className={`${isSmall ? 'h-11' : 'h-14'} object-contain`}
                />
              </div>
            )}
          </div>

          <div
            className={`flex-1 grid ${
              cols === 1 ? 'grid-cols-2' : gridColsClass
            } gap-4 content-start overflow-hidden relative z-10`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(true)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row rounded-2xl border overflow-hidden flex flex-col justify-between shadow-[0_8px_22px_rgba(0,0,0,0.28)]"
                  style={{
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.025) 100%)',
                    borderColor: item.isOffer
                      ? s.secondaryColor || '#f5b82e'
                      : 'rgba(255,255,255,0.1)',
                  }}
                >
                  <div
                    className="h-1 w-full"
                    style={{
                      background: item.isOffer
                        ? s.secondaryColor || '#f5b82e'
                        : `linear-gradient(90deg, ${s.primaryColor}, transparent)`,
                    }}
                  />
                  <div className="p-4 flex flex-col gap-1.5 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {renderItemLabel(
                          item,
                          'font-black break-words',
                          {
                            fontSize: `${s.itemFontSize * scale}px`,
                            color: s.textColor,
                            lineHeight: 1.3,
                          },
                          true
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2.5 py-0.5 rounded-md text-[10px] font-black text-slate-950 shrink-0',
                        { backgroundColor: s.secondaryColor || '#f5b82e' },
                        'عرض خاص'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-auto">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-65 font-medium',
                          { color: s.textColor },
                          true
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, true)}
                    </div>
                  </div>
                  <div
                    className="px-4 py-2.5 flex justify-end items-center border-t"
                    style={{
                      borderColor: 'rgba(255,255,255,0.08)',
                      backgroundColor: item.isOffer
                        ? `${s.primaryColor}38`
                        : 'rgba(0,0,0,0.34)',
                    }}
                  >
                    {renderPriceBlock(item, s, scale, {
                      priceColorOverride: s.priceColor || '#f5b82e',
                      currencyColorOverride: s.textColor,
                      fontMono: true,
                      priceBoost: 1.04,
                      boardId: board.id,
                      canEdit,
                      darkSurface: true,
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {renderInlineAddFooter(true)}
          {renderTickerAndClockBar(true)}
        </div>
      );
    }

    // Theme 3: cafe_artisan (مقهى ومخبوزات راقية - إسبريسو محمص وكريم دافئ)
    if (themeId === 'cafe_artisan') {
      const bg = s.backgroundColor || '#181412';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${(s.padding + 6) * scale}px`,
            backgroundColor: bg,
            backgroundImage: `
              radial-gradient(ellipse at 50% 0%, ${s.primaryColor}1d 0%, transparent 58%),
              radial-gradient(ellipse at 50% 100%, rgba(0,0,0,0.35) 0%, transparent 60%)
            `,
          }}
        >
          {/* Artisan Double Hairline Frame */}
          <div
            className="absolute inset-3.5 rounded-xl pointer-events-none"
            style={{ border: `1px solid ${s.primaryColor}45` }}
          />
          <div
            className="absolute inset-5 rounded-lg pointer-events-none"
            style={{ border: `1px solid ${s.primaryColor}20` }}
          />

          <div className="flex flex-col items-center text-center pb-4 mb-5 relative z-10 shrink-0">
            {showLogo && logoUrl && (
              <img
                src={logoUrl}
                alt="شعار المتجر"
                referrerPolicy="no-referrer"
                className={`${isSmall ? 'h-11' : 'h-14'} object-contain mb-2.5`}
              />
            )}
            <div className="w-full max-w-[88%]">
              {renderTitle(
                'font-black leading-tight text-center text-balance',
                { fontSize: `${s.titleFontSize * scale}px`, color: s.primaryColor },
                true
              )}
              {renderSubtitle(
                'font-medium opacity-75 mt-1 text-center',
                {
                  fontSize: `${Math.max(12, s.itemFontSize * scale * 0.65)}px`,
                  color: s.textColor,
                },
                true
              )}
            </div>
            <div className="flex items-center gap-3 mt-3 w-48">
              <div
                className="h-px flex-1"
                style={{
                  background: `linear-gradient(90deg, transparent, ${s.primaryColor})`,
                }}
              />
              <Coffee size={16 * scale} style={{ color: s.primaryColor }} className="shrink-0" />
              <div
                className="h-px flex-1"
                style={{
                  background: `linear-gradient(90deg, ${s.primaryColor}, transparent)`,
                }}
              />
            </div>
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-x-10 gap-y-3 px-3 content-start overflow-hidden relative z-10`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(true)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-baseline gap-3 py-2 border-b"
                  style={{ borderColor: 'rgba(245,235,216,0.09)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          { fontSize: `${s.itemFontSize * scale}px`, color: s.textColor },
                          true
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-[10px] font-black text-stone-950 shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'مميز'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-60 font-medium',
                          { color: s.textColor },
                          true
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, true)}
                    </div>
                  </div>
                  <div
                    className="w-8 sm:w-14 border-b border-dotted opacity-40 shrink-0"
                    style={{ borderColor: s.primaryColor }}
                  />
                  {renderPriceBlock(item, s, scale, {
                    priceColorOverride: s.priceColor || '#e6b87d',
                    currencyColorOverride: s.textColor,
                    fontMono: true,
                    boardId: board.id,
                    canEdit,
                    darkSurface: true,
                  })}
                </div>
              ))
            )}
          </div>

          {renderInlineAddFooter(true)}
          {renderTickerAndClockBar(true)}
        </div>
      );
    }

    // Theme 4: electronics_sleek (إلكترونيات ومعارض تقنية - تيتانيوم ودقة هندسية)
    if (themeId === 'electronics_sleek') {
      const bg = s.backgroundColor || '#09090b';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
            backgroundImage: `
              radial-gradient(ellipse at 50% -10%, ${s.primaryColor}22 0%, transparent 55%)
            `,
          }}
        >
          {/* Precision Top Specular Beam */}
          <div
            className="absolute top-0 inset-x-0 h-[2px] pointer-events-none"
            style={{
              background: `linear-gradient(90deg, transparent 8%, ${s.primaryColor} 50%, transparent 92%)`,
            }}
          />
          {s.showGeometricPattern !== false && (
            <div
              className="absolute inset-0 opacity-[0.045] pointer-events-none"
              style={{
                backgroundImage: `linear-gradient(${s.secondaryColor || '#38bdf8'} 1px, transparent 1px), linear-gradient(90deg, ${s.secondaryColor || '#38bdf8'} 1px, transparent 1px)`,
                backgroundSize: '36px 36px',
              }}
            />
          )}

          <div
            className="flex items-center justify-between gap-5 pb-4 mb-5 border-b relative z-10 shrink-0"
            style={{ borderColor: 'rgba(255,255,255,0.1)' }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-3">
                <div
                  className="w-1.5 self-stretch rounded-full shrink-0"
                  style={{ backgroundColor: s.primaryColor }}
                />
                <div className="min-w-0 flex-1">
                  {renderTitle(
                    'font-black tracking-tight leading-tight text-balance',
                    { fontSize: `${s.titleFontSize * scale}px`, color: s.textColor },
                    true
                  )}
                  {renderSubtitle(
                    'font-medium mt-1',
                    {
                      fontSize: `${Math.max(12, s.itemFontSize * scale * 0.65)}px`,
                      color: s.secondaryColor || '#38bdf8',
                    },
                    true
                  )}
                </div>
              </div>
            </div>
            {showLogo && logoUrl && (
              <div className="p-2 rounded-xl bg-white/[0.05] border border-white/10 shrink-0">
                <img
                  src={logoUrl}
                  alt="شعار المتجر"
                  referrerPolicy="no-referrer"
                  className={`${isSmall ? 'h-11' : 'h-14'} object-contain`}
                />
              </div>
            )}
          </div>

          <div
            className={`flex-1 grid ${
              cols === 1 ? 'grid-cols-2' : gridColsClass
            } gap-3.5 relative z-10 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(true)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row rounded-2xl border flex flex-col justify-between overflow-hidden relative"
                  style={{
                    background:
                      'linear-gradient(165deg, rgba(39,39,42,0.75) 0%, rgba(20,20,24,0.92) 100%)',
                    borderColor: item.isOffer ? `${s.primaryColor}bb` : 'rgba(255,255,255,0.09)',
                    boxShadow: item.isOffer
                      ? `0 0 0 1px ${s.primaryColor}35, 0 8px 20px rgba(0,0,0,0.3)`
                      : '0 6px 16px rgba(0,0,0,0.22)',
                  }}
                >
                  <div className="p-4 flex flex-col gap-1.5 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {renderItemLabel(
                          item,
                          'font-bold leading-snug break-words',
                          {
                            fontSize: `${s.itemFontSize * scale * 0.92}px`,
                            color: s.textColor,
                          },
                          true
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-[10px] font-black text-white shrink-0',
                        { backgroundColor: s.primaryColor },
                        'عرض'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-auto">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-[11px] font-mono text-zinc-400',
                          undefined,
                          true
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, true)}
                    </div>
                  </div>
                  <div
                    className="flex justify-end items-center px-4 py-2.5 border-t"
                    style={{
                      borderColor: 'rgba(255,255,255,0.07)',
                      backgroundColor: 'rgba(0,0,0,0.28)',
                    }}
                  >
                    {renderPriceBlock(item, s, scale, {
                      priceColorOverride: s.priceColor || '#38bdf8',
                      currencyColorOverride: s.textColor,
                      fontMono: true,
                      boardId: board.id,
                      canEdit,
                      darkSurface: true,
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {renderInlineAddFooter(true)}
          {renderTickerAndClockBar(true)}
        </div>
      );
    }

    // Theme 5: butcher_frozen (مبردات ولحوم وطازج - أزرق بحري ولمسة تبريد نقية)
    if (themeId === 'butcher_frozen') {
      const bg = s.backgroundColor || '#f2f7fb';
      const accent = s.secondaryColor || '#0284c7';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
            backgroundImage: `
              radial-gradient(ellipse at 10% 10%, rgba(255,255,255,0.9) 0%, transparent 50%),
              radial-gradient(ellipse at 90% 90%, ${accent}14 0%, transparent 50%)
            `,
          }}
        >
          {/* Clean Top Glacial Trim */}
          <div
            className="absolute top-0 inset-x-0 h-1.5 pointer-events-none"
            style={{ background: `linear-gradient(90deg, ${s.primaryColor}, ${accent})` }}
          />

          <div
            className="flex items-center justify-between gap-4 px-6 py-4 rounded-2xl mb-5 shrink-0 text-white shadow-[0_10px_24px_rgba(12,35,64,0.16)]"
            style={{
              background: `linear-gradient(125deg, ${s.primaryColor || '#0c2340'} 0%, #153b63 100%)`,
              borderBottom: `2px solid ${accent}`,
            }}
          >
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-white/10 border border-white/15"
                style={{ color: '#bae6fd' }}
              >
                <Snowflake size={21 * scale} />
              </div>
              <div className="min-w-0 flex-1">
                {renderTitle(
                  'font-black leading-tight tracking-tight text-balance',
                  { fontSize: `${s.titleFontSize * scale}px` },
                  true
                )}
                {renderSubtitle('text-sky-100/80 font-medium text-xs mt-1', undefined, true)}
              </div>
            </div>
            {showLogo && logoUrl && (
              <div className="bg-white p-1.5 rounded-xl shadow-sm shrink-0">
                <img
                  src={logoUrl}
                  alt="شعار المتجر"
                  referrerPolicy="no-referrer"
                  className={`${isSmall ? 'h-10' : 'h-13'} object-contain`}
                />
              </div>
            )}
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-3 content-start overflow-hidden relative z-10`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-stretch justify-between bg-white rounded-2xl border overflow-hidden shadow-[0_3px_12px_rgba(12,35,64,0.05)]"
                  style={{
                    borderColor: item.isOffer ? '#dc2626' : '#d8e9f5',
                  }}
                >
                  <div className="flex-1 min-w-0 px-4 py-3 flex flex-col justify-center">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderItemLabel(
                          item,
                          'font-extrabold break-words',
                          {
                            fontSize: `${s.itemFontSize * scale}px`,
                            color: s.textColor,
                            lineHeight: 1.32,
                          },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black shrink-0 mt-1',
                        undefined,
                        'عرض طازج'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs font-semibold text-sky-700/75',
                          undefined,
                          false
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  <div
                    className="px-4 py-2.5 flex items-center justify-center shrink-0 border-r"
                    style={{
                      backgroundColor: item.isOffer ? '#fef2f2' : '#f0f7fc',
                      borderColor: item.isOffer ? '#fecaca' : '#dcecf7',
                    }}
                  >
                    {renderPriceBlock(item, s, scale, {
                      fontMono: true,
                      boardId: board.id,
                      canEdit,
                      darkSurface: false,
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 6: wholesale_ledger (قائمة الجملة والمستودعات - جدول مؤسسي سويسري)
    if (themeId === 'wholesale_ledger') {
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden bg-white"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: s.backgroundColor || '#ffffff',
          }}
        >
          {/* Authoritative Executive Top Rule */}
          <div
            className="absolute top-0 inset-x-0 h-2 pointer-events-none"
            style={{ backgroundColor: s.primaryColor }}
          />

          <div
            className="flex items-center justify-between gap-5 pb-4 mb-5 border-b relative z-10 shrink-0"
            style={{ borderColor: '#e2e8f0' }}
          >
            <div className="min-w-0 flex-1">
              {renderTitle(
                'font-black leading-tight tracking-tight text-balance',
                { fontSize: `${s.titleFontSize * scale}px`, color: s.primaryColor },
                false
              )}
              {renderSubtitle(
                'font-medium opacity-65 mt-1',
                {
                  fontSize: `${Math.max(12, s.itemFontSize * scale * 0.62)}px`,
                  color: s.textColor,
                },
                false
              )}
            </div>
            {showLogo && logoUrl && (
              <img
                src={logoUrl}
                alt="شعار المتجر"
                referrerPolicy="no-referrer"
                className={`${isSmall ? 'h-11' : 'h-14'} object-contain shrink-0`}
              />
            )}
          </div>

          {board.items.length === 0 ? (
            renderEmptyState(false)
          ) : (
            <div
              className="flex-1 rounded-xl border overflow-hidden flex flex-col shadow-[0_2px_10px_rgba(15,23,42,0.04)]"
              style={{ borderColor: '#cbd5e1' }}
            >
              {cols === 1 && (
                <div
                  className="px-4 py-2.5 text-[11px] font-black text-white flex items-center justify-between shrink-0"
                  style={{ backgroundColor: s.primaryColor }}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 text-center opacity-70">#</span>
                    <span>بيان الصنف والوحدة</span>
                  </div>
                  <span>السعر (شامل الضريبة 15%)</span>
                </div>
              )}
              <div
                className={`flex-1 grid ${gridColsClass} divide-y divide-slate-200/80 content-start overflow-hidden`}
              >
                {board.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`group/row flex items-center justify-between gap-3 px-4 py-2.5 ${
                      idx % 2 === 1 ? 'bg-slate-50/90' : 'bg-white'
                    }`}
                  >
                    <span className="w-6 text-center font-mono text-[11px] font-bold text-slate-400 tabular-nums shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          {renderItemLabel(
                            item,
                            'font-bold break-words',
                            {
                              fontSize: `${s.itemFontSize * scale}px`,
                              color: s.textColor,
                            },
                            false
                          )}
                        </div>
                        {renderItemBadge(
                          item,
                          'px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black shrink-0 mt-1',
                          undefined,
                          'عرض'
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <div>
                          {renderItemUnit(
                            item,
                            'text-xs font-semibold text-slate-500 shrink-0',
                            undefined,
                            false,
                            true
                          )}
                        </div>
                        {renderRowHoverActions(item, idx, board.items.length, false)}
                      </div>
                    </div>
                    {renderPriceBlock(item, s, scale, {
                      fontMono: true,
                      boardId: board.id,
                      canEdit,
                      darkSurface: false,
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 7: minimal_kiosk (كيوسك الخدمة الذكي - بساطة اسكندنافية)
    if (themeId === 'minimal_kiosk') {
      const bg = s.backgroundColor || '#f6f8fb';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
          }}
        >
          {/* Minimalist Hairline Top Accent */}
          <div
            className="absolute top-0 inset-x-0 h-1 pointer-events-none"
            style={{ backgroundColor: s.primaryColor }}
          />

          <div
            className="flex items-center justify-between gap-5 pb-4 mb-5 border-b shrink-0"
            style={{ borderColor: 'rgba(15,23,42,0.08)' }}
          >
            <div className="flex items-center gap-4 min-w-0 flex-1">
              {showLogo && logoUrl && (
                <div className="p-2 rounded-2xl bg-white border border-slate-200/80 shadow-xs shrink-0">
                  <img
                    src={logoUrl}
                    alt="شعار المتجر"
                    referrerPolicy="no-referrer"
                    className={`${isSmall ? 'h-10' : 'h-13'} object-contain`}
                  />
                </div>
              )}
              <div className="min-w-0 flex-1">
                {renderTitle(
                  'font-black tracking-tight leading-tight text-balance',
                  { fontSize: `${s.titleFontSize * scale}px`, color: s.textColor },
                  false
                )}
                {renderSubtitle(
                  'font-medium opacity-60 mt-1',
                  {
                    fontSize: `${Math.max(12, s.itemFontSize * scale * 0.65)}px`,
                    color: s.textColor,
                  },
                  false
                )}
              </div>
            </div>
            {s.showClock && (
              <div
                className="px-4 py-2 rounded-xl font-black tabular-nums font-mono text-white shrink-0 shadow-sm"
                style={{
                  backgroundColor: s.primaryColor,
                  fontSize: `${Math.max(13, 15.5 * scale)}px`,
                }}
              >
                {timeStr}
              </div>
            )}
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-3 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-center justify-between gap-4 bg-white px-5 py-3.5 rounded-2xl border border-slate-200/75 shadow-[0_2px_10px_rgba(15,23,42,0.035)]"
                  style={{
                    borderColor: item.isOffer ? `${s.primaryColor}80` : undefined,
                  }}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          {
                            fontSize: `${s.itemFontSize * scale}px`,
                            color: s.textColor,
                            lineHeight: 1.35,
                          },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-white text-[10px] font-black shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'عرض'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs font-medium text-slate-400',
                          undefined,
                          false
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  {renderPriceBlock(item, s, scale, {
                    fontMono: true,
                    boardId: board.id,
                    canEdit,
                    darkSurface: false,
                  })}
                </div>
              ))
            )}
          </div>

          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 8: geometric_luxe (المعماري الفاخر - إطار مزدوج وتوازن تحريري راقٍ)
    if (themeId === 'geometric_luxe') {
      const bg = s.backgroundColor || '#fdfdfb';
      const accent = s.secondaryColor || '#c29947';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${(s.padding + 8) * scale}px`,
            backgroundColor: bg,
          }}
        >
          {/* Architectural Double Inset Hairline Frame */}
          <div
            className="absolute inset-3 rounded-xl pointer-events-none"
            style={{ border: `1.5px solid ${s.borderColor || s.primaryColor}` }}
          />
          {s.showGeometricPattern !== false && (
            <>
              <div
                className="absolute inset-4.5 rounded-lg pointer-events-none"
                style={{ border: `1px solid ${accent}65` }}
              />
              <div
                className="absolute top-3 right-3 w-3.5 h-3.5 border-t-2 border-r-2 pointer-events-none"
                style={{ borderColor: accent }}
              />
              <div
                className="absolute top-3 left-3 w-3.5 h-3.5 border-t-2 border-l-2 pointer-events-none"
                style={{ borderColor: accent }}
              />
              <div
                className="absolute bottom-3 right-3 w-3.5 h-3.5 border-b-2 border-r-2 pointer-events-none"
                style={{ borderColor: accent }}
              />
              <div
                className="absolute bottom-3 left-3 w-3.5 h-3.5 border-b-2 border-l-2 pointer-events-none"
                style={{ borderColor: accent }}
              />
            </>
          )}

          <div
            className="flex flex-col items-center mb-5 pb-4 border-b relative z-10 shrink-0"
            style={{ borderColor: `${accent}45` }}
          >
            {showLogo && logoUrl ? (
              <img
                src={logoUrl}
                alt="شعار المتجر"
                referrerPolicy="no-referrer"
                className={`${isSmall ? 'h-11' : 'h-15'} object-contain mb-3`}
              />
            ) : null}
            <div className="w-full max-w-[88%]">
              {renderTitle(
                'font-black text-center tracking-tight text-balance',
                { fontSize: `${s.titleFontSize * scale * 1.02}px`, color: s.primaryColor },
                false
              )}
              {renderSubtitle(
                'font-medium opacity-65 mt-1 text-center',
                {
                  fontSize: `${Math.max(12, s.itemFontSize * scale * 0.65)}px`,
                  color: s.textColor,
                },
                false
              )}
            </div>
            <div
              className="w-20 h-[2px] rounded-full mt-3"
              style={{ backgroundColor: accent }}
            />
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-x-10 gap-y-2 px-3 content-start overflow-hidden relative z-10`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-center justify-between py-2.5 px-1 border-b gap-3"
                  style={{ borderColor: 'rgba(15,23,42,0.08)' }}
                >
                  <div className="flex-1 min-w-0 pl-2">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          {
                            fontSize: `${s.itemFontSize * scale}px`,
                            color: s.textColor,
                            lineHeight: 1.35,
                          },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-white text-[10px] font-black shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'عرض خاص'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-55 font-medium block',
                          { color: s.textColor },
                          false
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  {renderPriceBlock(item, s, scale, {
                    fontMono: true,
                    boardId: board.id,
                    canEdit,
                    darkSurface: false,
                  })}
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 9: modern_grid (الشبكة السويسرية - بطاقات مواصفات وأسعار دقيقة)
    if (themeId === 'modern_grid') {
      const bg = s.backgroundColor || '#f5f7fa';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
          }}
        >
          {s.showGeometricPattern !== false && (
            <div
              className="absolute inset-0 opacity-[0.035] pointer-events-none"
              style={{
                backgroundImage: `linear-gradient(${s.primaryColor} 1px, transparent 1px), linear-gradient(90deg, ${s.primaryColor} 1px, transparent 1px)`,
                backgroundSize: '32px 32px',
              }}
            />
          )}

          <div
            className="flex justify-between items-center gap-4 mb-5 border-b pb-4 relative z-10 shrink-0"
            style={{ borderColor: 'rgba(15,23,42,0.1)' }}
          >
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div
                className="w-1.5 self-stretch rounded-full shrink-0"
                style={{ backgroundColor: s.primaryColor }}
              />
              <div className="min-w-0 flex-1">
                {renderTitle(
                  'font-black tracking-tight leading-tight text-balance',
                  { fontSize: `${s.titleFontSize * scale}px`, color: s.textColor },
                  false
                )}
                {renderSubtitle(
                  'text-xs font-semibold opacity-65 mt-1',
                  { color: s.textColor },
                  false
                )}
              </div>
            </div>
            {showLogo && logoUrl ? (
              <div className="p-2 rounded-xl bg-white border border-slate-200/80 shadow-xs shrink-0">
                <img
                  src={logoUrl}
                  alt="شعار المتجر"
                  referrerPolicy="no-referrer"
                  className={`${isSmall ? 'h-10' : 'h-13'} object-contain`}
                />
              </div>
            ) : null}
          </div>

          <div
            className={`flex-1 grid ${
              cols === 1 ? 'grid-cols-2' : gridColsClass
            } gap-3.5 relative z-10 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row border flex flex-col justify-between bg-white rounded-2xl overflow-hidden shadow-[0_4px_14px_rgba(15,23,42,0.04)]"
                  style={{ borderColor: item.isOffer ? '#dc2626' : '#e2e8f0' }}
                >
                  <div
                    className="h-1 w-full"
                    style={{ backgroundColor: item.isOffer ? '#dc2626' : s.primaryColor }}
                  />
                  <div className="p-4 flex flex-col gap-1.5 flex-1">
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0 flex-1">
                        {renderItemLabel(
                          item,
                          'font-bold leading-snug break-words',
                          {
                            fontSize: `${s.itemFontSize * scale * 0.92}px`,
                            color: s.textColor,
                          },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'bg-red-600 text-white text-[10px] font-black px-2 py-0.5 rounded-md shrink-0',
                        undefined,
                        'عرض'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-auto">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-60 font-medium',
                          { color: s.textColor },
                          false
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  <div
                    className="flex justify-end items-center px-4 py-2.5 border-t bg-slate-50/70"
                    style={{ borderColor: 'rgba(15,23,42,0.06)' }}
                  >
                    {renderPriceBlock(item, s, scale, {
                      fontMono: true,
                      boardId: board.id,
                      canEdit,
                      darkSurface: false,
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 10: royal_minimal (الكلاسيكي الملكي - ورق عاجي وزخرفة برونزية راقية)
    if (themeId === 'royal_minimal') {
      const bg = s.backgroundColor || '#fbf7ee';
      const bronze = s.borderColor || s.primaryColor || '#9a6b2f';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${(s.padding + 10) * scale}px`,
            backgroundColor: bg,
            backgroundImage:
              'radial-gradient(ellipse at 50% 0%, rgba(184,134,45,0.08) 0%, transparent 60%)',
          }}
        >
          {/* Classic Double Heritage Frame + Corner Ornaments */}
          <div
            className="absolute inset-3.5 rounded-2xl pointer-events-none"
            style={{ border: `1.5px solid ${bronze}` }}
          />
          <div
            className="absolute inset-5 rounded-xl pointer-events-none"
            style={{ border: `1px solid ${bronze}45` }}
          />

          <div className="flex flex-col items-center mb-6 relative z-10 shrink-0">
            {showLogo && logoUrl ? (
              <img
                src={logoUrl}
                alt="شعار المتجر"
                referrerPolicy="no-referrer"
                className={`${isSmall ? 'h-11' : 'h-15'} object-contain mb-3`}
              />
            ) : null}
            <div className="w-full max-w-[88%]">
              {renderTitle(
                'font-black text-center tracking-wide text-balance',
                { fontSize: `${s.titleFontSize * scale * 1.02}px`, color: s.primaryColor },
                false
              )}
              {renderSubtitle(
                'font-medium opacity-70 mt-1 text-center',
                {
                  fontSize: `${Math.max(12, s.itemFontSize * scale * 0.65)}px`,
                  color: s.textColor,
                },
                false
              )}
            </div>
            <div className="flex items-center gap-3.5 mt-3.5 w-52 mx-auto">
              <div
                className="h-px flex-1"
                style={{ background: `linear-gradient(90deg, transparent, ${bronze})` }}
              />
              <div
                className="w-2.5 h-2.5 rotate-45 shrink-0"
                style={{ backgroundColor: s.primaryColor }}
              />
              <div
                className="h-px flex-1"
                style={{ background: `linear-gradient(90deg, ${bronze}, transparent)` }}
              />
            </div>
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-x-10 gap-y-3.5 px-4 relative z-10 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-baseline w-full gap-3 py-1.5 border-b"
                  style={{ borderColor: `${bronze}20` }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          { fontSize: `${s.itemFontSize * scale}px`, color: s.textColor },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-white text-[10px] font-black shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'مميز'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div>
                        {renderItemUnit(
                          item,
                          'text-xs opacity-60 font-medium shrink-0',
                          { color: s.textColor },
                          false,
                          true
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  <div
                    className="w-8 sm:w-14 border-b border-dotted opacity-45 shrink-0"
                    style={{ borderColor: bronze }}
                  />
                  {renderPriceBlock(item, s, scale, {
                    boardId: board.id,
                    canEdit,
                    darkSurface: false,
                  })}
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 11: digital_punch (العروض القوية - أشرطة أسعار بارزة للعرض الفوري)
    if (themeId === 'digital_punch') {
      const bg = s.backgroundColor || '#f8fafc';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
          }}
        >
          {/* Crisp Top & Bottom Flagship Accent Trim */}
          <div
            className="absolute top-0 inset-x-0 h-2 pointer-events-none"
            style={{ backgroundColor: s.primaryColor }}
          />

          <div
            className="flex justify-between items-center mb-5 px-6 py-4 rounded-2xl shrink-0 gap-4 shadow-[0_10px_24px_rgba(15,23,42,0.12)]"
            style={{
              background: `linear-gradient(125deg, #111827 0%, #1f2937 55%, ${s.primaryColor} 100%)`,
            }}
          >
            <div className="min-w-0 flex-1">
              {renderTitle(
                'font-black text-white leading-tight tracking-tight text-balance',
                { fontSize: `${s.titleFontSize * scale * 1.02}px` },
                true
              )}
              {renderSubtitle('text-white/85 font-semibold text-sm mt-1', undefined, true)}
            </div>
            {showLogo && logoUrl ? (
              <div className="bg-white p-1.5 rounded-xl shadow-sm shrink-0">
                <img
                  src={logoUrl}
                  alt="شعار المتجر"
                  referrerPolicy="no-referrer"
                  className={`${isSmall ? 'h-10' : 'h-14'} object-contain`}
                />
              </div>
            ) : null}
          </div>

          <div className={`flex-1 grid ${gridColsClass} gap-3 content-start overflow-hidden`}>
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-stretch justify-between rounded-2xl overflow-hidden bg-white border shadow-[0_4px_14px_rgba(15,23,42,0.05)]"
                  style={{ borderColor: item.isOffer ? s.primaryColor : '#e2e8f0' }}
                >
                  <div className="flex-1 min-w-0 px-4 py-3 flex flex-col justify-center">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderItemLabel(
                          item,
                          'font-black break-words',
                          {
                            fontSize: `${s.itemFontSize * scale * 1.02}px`,
                            color: s.textColor,
                          },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-white text-[10px] font-black shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'عرض خاص'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs font-semibold text-slate-500',
                          undefined,
                          false
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  <div
                    className="px-5 py-2.5 flex items-center justify-center shrink-0 min-w-[110px]"
                    style={{
                      backgroundColor: item.isOffer ? s.primaryColor : `${s.primaryColor}12`,
                      borderRight: item.isOffer ? 'none' : `1px solid ${s.primaryColor}22`,
                    }}
                  >
                    {renderPriceBlock(item, s, scale, {
                      priceColorOverride: item.isOffer ? '#ffffff' : s.priceColor,
                      currencyColorOverride: item.isOffer ? '#ffffff' : s.textColor,
                      priceBoost: 1.08,
                      fontMono: true,
                      boardId: board.id,
                      canEdit,
                      darkSurface: Boolean(item.isOffer),
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 12: abstract_gradient (الهدوء العصري الناعم - بطاقات زجاجية وتدرج لؤلؤي)
    if (themeId === 'abstract_gradient') {
      const bg = s.backgroundColor || '#eef6f3';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
            backgroundImage: `
              radial-gradient(ellipse at 12% 10%, rgba(255,255,255,0.92) 0%, transparent 52%),
              radial-gradient(ellipse at 88% 18%, ${s.primaryColor}22 0%, transparent 50%),
              radial-gradient(ellipse at 78% 92%, ${s.secondaryColor || s.primaryColor}1a 0%, transparent 50%),
              linear-gradient(145deg, rgba(255,255,255,0.6) 0%, ${s.primaryColor}10 100%)
            `,
          }}
        >
          <div className="flex justify-between items-center mb-5 pb-4 border-b border-black/5 relative z-10 shrink-0 gap-4">
            <div className="min-w-0 flex-1">
              {renderTitle(
                'font-black tracking-tight text-balance',
                { fontSize: `${s.titleFontSize * scale}px`, color: s.textColor },
                false
              )}
              {renderSubtitle(
                'text-xs font-medium opacity-70 mt-1',
                { color: s.textColor },
                false
              )}
              <div
                className="w-20 h-1 rounded-full mt-2.5"
                style={{
                  background: `linear-gradient(90deg, ${s.primaryColor}, transparent)`,
                }}
              />
            </div>
            {showLogo && logoUrl ? (
              <div className="p-2 rounded-2xl bg-white/85 border border-white shadow-sm shrink-0">
                <img
                  src={logoUrl}
                  alt="شعار المتجر"
                  referrerPolicy="no-referrer"
                  className={`${isSmall ? 'h-10' : 'h-14'} object-contain`}
                />
              </div>
            ) : null}
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-3 relative z-10 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-center justify-between gap-4 bg-white/88 backdrop-blur-sm px-5 py-3.5 rounded-2xl border border-white shadow-[0_6px_18px_rgba(15,23,42,0.05)]"
                  style={{
                    borderColor: item.isOffer ? `${s.primaryColor}65` : 'rgba(255,255,255,0.9)',
                  }}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          { fontSize: `${s.itemFontSize * scale}px`, color: s.textColor },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-white text-[10px] font-black shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'عرض'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-60 font-medium',
                          { color: s.textColor },
                          false
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  {renderPriceBlock(item, s, scale, {
                    fontMono: true,
                    boardId: board.id,
                    canEdit,
                    darkSurface: false,
                  })}
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 13: ramadan_vibes (المواسم والأعياد الملكية - زخرفة هندسية وهلال ذهبي فاخر)
    if (themeId === 'ramadan_vibes') {
      const bg = s.backgroundColor || '#fcf9f0';
      const gold = s.secondaryColor || '#b8862d';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${(s.padding + 10) * scale}px`,
            backgroundColor: bg,
            backgroundImage: `radial-gradient(ellipse at 50% 6%, ${gold}1a 0%, transparent 55%)`,
          }}
        >
          {/* Ceremonial Double Gold Frame */}
          <div
            className="absolute inset-3.5 rounded-2xl pointer-events-none"
            style={{ border: `1.5px solid ${gold}` }}
          />
          <div
            className="absolute inset-5 rounded-xl pointer-events-none"
            style={{ border: `1px solid ${gold}45` }}
          />
          {/* Subtle Corner Ornamental Accents */}
          {[
            'top-4 right-4',
            'top-4 left-4 rotate-90',
            'bottom-4 right-4 -rotate-90',
            'bottom-4 left-4 rotate-180',
          ].map((pos, i) => (
            <svg
              key={i}
              width={22 * scale}
              height={22 * scale}
              viewBox="0 0 24 24"
              fill="none"
              className={`absolute ${pos} pointer-events-none`}
            >
              <path
                d="M2 2H18M2 2V18M7 7H14M7 7V14"
                stroke={gold}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          ))}

          <div className="flex flex-col items-center mb-5 relative z-10 shrink-0">
            {showLogo && logoUrl ? (
              <img
                src={logoUrl}
                alt="شعار المتجر"
                referrerPolicy="no-referrer"
                className={`${isSmall ? 'h-11' : 'h-14'} object-contain mb-2.5`}
              />
            ) : null}

            <div className="flex items-center gap-3 mb-2">
              <div className="h-px w-12" style={{ backgroundColor: gold }} />
              <Moon size={19 * scale} fill={gold} color={gold} className="shrink-0" />
              <div className="h-px w-12" style={{ backgroundColor: gold }} />
            </div>

            <div
              className="px-8 py-2 border-y flex items-center justify-center max-w-[88%]"
              style={{ borderColor: `${gold}80` }}
            >
              {renderTitle(
                'font-black text-center text-balance',
                { fontSize: `${s.titleFontSize * scale}px`, color: s.primaryColor },
                false,
                'min-w-[140px] flex-1'
              )}
            </div>
            <div className="w-full max-w-[80%]">
              {renderSubtitle(
                'font-medium opacity-75 mt-1.5 text-center',
                {
                  fontSize: `${Math.max(12, s.itemFontSize * scale * 0.65)}px`,
                  color: s.textColor,
                },
                false
              )}
            </div>
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-x-10 gap-y-2 px-4 relative z-10 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-center justify-between gap-3 py-2.5 px-1 border-b"
                  style={{ borderColor: `${gold}35` }}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          { fontSize: `${s.itemFontSize * scale}px`, color: s.textColor },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-[10px] font-black text-white shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'عرض موسمي'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-60 font-medium',
                          { color: s.textColor },
                          false
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  <div
                    className="w-8 sm:w-12 border-b border-dotted opacity-40 shrink-0"
                    style={{ borderColor: gold }}
                  />
                  {renderPriceBlock(item, s, scale, {
                    boardId: board.id,
                    canEdit,
                    darkSurface: false,
                  })}
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 14: super_market (سوبر ماركت عصري - بطاقات عروض فاخرة وواضحة)
    if (themeId === 'super_market') {
      const bg = s.backgroundColor || '#faf7f2';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
            backgroundImage: `radial-gradient(ellipse at 50% 0%, ${s.primaryColor}10 0%, transparent 55%)`,
          }}
        >
          {/* Modern Hypermarket Editorial Masthead */}
          <div
            className="flex justify-between items-center mb-5 px-6 py-4 rounded-2xl relative z-10 shrink-0 gap-4 shadow-[0_10px_24px_rgba(194,65,12,0.18)]"
            style={{
              background: `linear-gradient(125deg, ${s.primaryColor} 0%, ${s.secondaryColor || '#ea580c'} 100%)`,
            }}
          >
            <div className="min-w-0 flex-1">
              {renderTitle(
                'font-black text-white tracking-tight text-balance',
                { fontSize: `${s.titleFontSize * scale}px` },
                true
              )}
              {renderSubtitle('text-white/90 font-semibold text-xs mt-1', undefined, true)}
            </div>
            {showLogo && logoUrl ? (
              <div className="bg-white p-1.5 rounded-xl shadow-sm shrink-0">
                <img
                  src={logoUrl}
                  alt="شعار المتجر"
                  referrerPolicy="no-referrer"
                  className={`${isSmall ? 'h-10' : 'h-14'} object-contain`}
                />
              </div>
            ) : null}
          </div>

          <div
            className={`flex-1 grid ${
              cols === 1 ? 'grid-cols-2' : gridColsClass
            } gap-3.5 relative z-10 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex flex-col justify-between bg-white border rounded-2xl overflow-hidden relative shadow-[0_6px_18px_rgba(15,23,42,0.05)]"
                  style={{
                    borderColor: item.isOffer ? '#b91c1c' : 'rgba(15,23,42,0.09)',
                  }}
                >
                  <div className="p-3.5 text-center flex-1 flex flex-col justify-center">
                    {(canEdit || item.isOffer || item.badgeText) && (
                      <div className="flex items-center justify-center gap-1.5 mb-1.5 min-h-[20px]">
                        {renderItemBadge(
                          item,
                          'bg-red-700 text-white text-[10px] font-black px-2.5 py-0.5 rounded-md',
                          undefined,
                          'عرض حصري'
                        )}
                        {renderRowHoverActions(item, idx, board.items.length, false)}
                      </div>
                    )}
                    {renderItemLabel(
                      item,
                      'font-black break-words text-center',
                      {
                        fontSize: `${s.itemFontSize * scale}px`,
                        color: s.textColor,
                        lineHeight: 1.32,
                      },
                      false
                    )}
                    {renderItemUnit(
                      item,
                      'text-xs font-semibold text-slate-400 mt-1 text-center',
                      undefined,
                      false
                    )}
                  </div>
                  <div
                    className="flex items-center justify-center py-2.5 px-3 border-t"
                    style={{
                      background: item.isOffer
                        ? 'linear-gradient(90deg, #b91c1c 0%, #dc2626 100%)'
                        : 'linear-gradient(90deg, #fef3c7 0%, #fde68a 100%)',
                      borderColor: item.isOffer ? '#b91c1c' : '#fcd34d',
                    }}
                  >
                    {renderPriceBlock(item, s, scale, {
                      priceColorOverride: item.isOffer ? '#ffffff' : s.priceColor || '#b91c1c',
                      currencyColorOverride: item.isOffer ? '#ffffff' : '#78350f',
                      priceBoost: 1.06,
                      boardId: board.id,
                      canEdit,
                      darkSurface: Boolean(item.isOffer),
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    // Theme 15: elegant_gold (الملكي الذهبي الفاخر - كحلي ليلي وإطار ذهبي مزدوج)
    if (themeId === 'elegant_gold') {
      const bg = s.backgroundColor || '#0b1324';
      const gold = s.secondaryColor || '#c9a252';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${(s.padding + 8) * scale}px`,
            backgroundColor: bg,
            backgroundImage: `
              radial-gradient(ellipse at 50% 8%, ${gold}1f 0%, transparent 56%),
              linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(0,0,0,0.22) 100%)
            `,
          }}
        >
          {/* Double Grand Hotel Gilded Frame + Corner Accents */}
          <div
            className="absolute inset-3.5 rounded-xl pointer-events-none"
            style={{ border: `1.5px solid ${gold}75` }}
          />
          <div
            className="absolute inset-5 rounded-lg pointer-events-none"
            style={{ border: `1px solid ${gold}2b` }}
          />
          <div
            className="absolute top-3.5 right-3.5 w-3 h-3 border-t-2 border-r-2 pointer-events-none"
            style={{ borderColor: gold }}
          />
          <div
            className="absolute top-3.5 left-3.5 w-3 h-3 border-t-2 border-l-2 pointer-events-none"
            style={{ borderColor: gold }}
          />
          <div
            className="absolute bottom-3.5 right-3.5 w-3 h-3 border-b-2 border-r-2 pointer-events-none"
            style={{ borderColor: gold }}
          />
          <div
            className="absolute bottom-3.5 left-3.5 w-3 h-3 border-b-2 border-l-2 pointer-events-none"
            style={{ borderColor: gold }}
          />

          <div className="flex flex-col items-center mb-6 relative z-10 pt-2 shrink-0">
            {showLogo && logoUrl ? (
              <img
                src={logoUrl}
                alt="شعار المتجر"
                referrerPolicy="no-referrer"
                className={`${isSmall ? 'h-11' : 'h-15'} object-contain mb-3`}
              />
            ) : null}
            <div className="w-full max-w-[88%]">
              {renderTitle(
                'font-black tracking-wide text-center text-balance',
                {
                  fontSize: `${s.titleFontSize * scale}px`,
                  color: gold,
                  textShadow: '0 2px 12px rgba(201,162,82,0.22)',
                },
                true
              )}
              {renderSubtitle(
                'font-medium opacity-75 mt-1.5 text-center',
                {
                  fontSize: `${Math.max(12, s.itemFontSize * scale * 0.65)}px`,
                  color: s.textColor,
                },
                true
              )}
            </div>
            <div className="flex items-center gap-4 mt-3.5 w-52">
              <div
                className="h-px flex-1"
                style={{ background: `linear-gradient(90deg, transparent, ${gold})` }}
              />
              <Diamond size={12 * scale} color={gold} fill={gold} className="shrink-0" />
              <div
                className="h-px flex-1"
                style={{ background: `linear-gradient(90deg, ${gold}, transparent)` }}
              />
            </div>
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-x-10 gap-y-2.5 px-5 relative z-10 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(true)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-baseline justify-between py-2.5 gap-3 border-b"
                  style={{ borderColor: `${gold}1f` }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          { fontSize: `${s.itemFontSize * scale}px`, color: s.textColor },
                          true
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-[10px] font-black text-slate-950 shrink-0 mt-1',
                        { backgroundColor: gold },
                        'فاخر'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-60 font-medium',
                          { color: s.textColor },
                          true
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, true)}
                    </div>
                  </div>
                  <div
                    className="w-8 sm:w-14 border-b border-dotted opacity-35 shrink-0"
                    style={{ borderColor: gold }}
                  />
                  {renderPriceBlock(item, s, scale, {
                    priceColorOverride: s.priceColor || gold,
                    currencyColorOverride: gold,
                    boardId: board.id,
                    canEdit,
                    darkSurface: true,
                  })}
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(true)}
          {renderTickerAndClockBar(true)}
        </div>
      );
    }

    // Theme 16: fresh_nature (الأسواق الطازجة - أخضر عضوي للخضار والمخبوزات)
    if (themeId === 'fresh_nature') {
      const bg = s.backgroundColor || '#f4f8f4';
      return (
        <div
          className="w-full h-full flex flex-col relative text-right overflow-hidden"
          style={{
            padding: `${s.padding * scale}px`,
            backgroundColor: bg,
            backgroundImage: `radial-gradient(ellipse at 85% 10%, ${s.primaryColor}12 0%, transparent 50%)`,
          }}
        >
          {/* Subtle Botanical Top Trim */}
          <div
            className="absolute top-0 inset-x-0 h-1.5 pointer-events-none"
            style={{
              background: `linear-gradient(90deg, ${s.primaryColor}, ${s.secondaryColor || '#65a30d'})`,
            }}
          />

          <div
            className="flex justify-between items-center mb-5 bg-white px-5 py-4 rounded-2xl border relative z-10 shrink-0 gap-4 shadow-[0_4px_16px_rgba(22,101,52,0.06)]"
            style={{ borderColor: `${s.primaryColor}20` }}
          >
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${s.primaryColor}14`, color: s.primaryColor }}
              >
                <Leaf size={22 * scale} />
              </div>
              <div className="min-w-0 flex-1">
                {renderTitle(
                  'font-black tracking-tight text-balance',
                  { fontSize: `${s.titleFontSize * scale}px`, color: s.primaryColor },
                  false
                )}
                {renderSubtitle(
                  'text-xs font-medium opacity-65 mt-0.5',
                  { color: s.textColor },
                  false
                )}
              </div>
            </div>
            {showLogo && logoUrl ? (
              <img
                src={logoUrl}
                alt="شعار المتجر"
                referrerPolicy="no-referrer"
                className={`${isSmall ? 'h-10' : 'h-14'} object-contain shrink-0`}
              />
            ) : null}
          </div>

          <div
            className={`flex-1 grid ${gridColsClass} gap-3 relative z-10 content-start overflow-hidden`}
          >
            {board.items.length === 0 ? (
              renderEmptyState(false)
            ) : (
              board.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="group/row flex items-stretch justify-between bg-white rounded-2xl border overflow-hidden shadow-[0_3px_12px_rgba(22,101,52,0.04)]"
                  style={{ borderColor: item.isOffer ? s.primaryColor : `${s.primaryColor}1f` }}
                >
                  <div className="flex-1 min-w-0 px-4 py-3 flex flex-col justify-center">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderItemLabel(
                          item,
                          'font-bold break-words',
                          { fontSize: `${s.itemFontSize * scale}px`, color: s.textColor },
                          false
                        )}
                      </div>
                      {renderItemBadge(
                        item,
                        'px-2 py-0.5 rounded-md text-[10px] font-black text-white shrink-0 mt-1',
                        { backgroundColor: s.primaryColor },
                        'طازج يومياً'
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex-1 min-w-0">
                        {renderItemUnit(
                          item,
                          'text-xs opacity-60 font-medium',
                          undefined,
                          false
                        )}
                      </div>
                      {renderRowHoverActions(item, idx, board.items.length, false)}
                    </div>
                  </div>
                  <div
                    className="px-4 py-2.5 flex items-center shrink-0 border-r"
                    style={{
                      backgroundColor: `${s.primaryColor}0d`,
                      borderColor: `${s.primaryColor}1a`,
                    }}
                  >
                    {renderPriceBlock(item, s, scale, {
                      currencyColorOverride: s.priceColor,
                      fontMono: true,
                      boardId: board.id,
                      canEdit,
                      darkSurface: false,
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
          {renderInlineAddFooter(false)}
          {renderTickerAndClockBar(false)}
        </div>
      );
    }

    if (themeId === 'brand_promo_poster') {
      const brandPrimary = s.primaryColor || '#1f5f41';
      const brandGold = s.brandGoldColor || s.secondaryColor || '#c29947';
      const frameBorder = s.borderColor || '#273830';
      const posterBg = s.backgroundColor || '#e9edf0';
      const brandNameText = s.brandName ?? (board.title || 'اسم الشركة');
      const brandArText = s.brandArabicName ?? 'اسم الشركة';
      const brandSubText = s.brandSubName ?? '';
      const topBadgeText = s.posterTopBadge ?? 'عروض خاصة حصرية';
      const footerTagline =
        s.posterFooterText ?? 'جودة مضمونة وأسعار مميزة - الخيار الأمثل لعائلتك';
      const showRibbon = s.showBrandRibbon !== false;
      const showImageSlots = s.posterShowImages === true;

      const explicitBottom = board.items.filter((it) => it.posterSection === 'bottom');
      const explicitTop = board.items.filter((it) => it.posterSection === 'top');
      const unspecified = board.items.filter((it) => !it.posterSection);

      const topItems: PriceGroupItem[] = [...explicitTop, ...unspecified];
      const bottomItems: PriceGroupItem[] = [...explicitBottom];

      const manualCols = s.posterColumns || 0;
      const autoTopCols =
        topItems.length <= 1
          ? 1
          : topItems.length === 2
          ? 2
          : topItems.length === 3 || topItems.length === 5 || topItems.length === 6
          ? 3
          : 4;
      const topColsCount = manualCols > 0 ? Math.min(manualCols, Math.max(1, topItems.length)) : autoTopCols;
      const topGridClass =
        topColsCount === 4
          ? 'grid-cols-4'
          : topColsCount === 3
          ? 'grid-cols-3'
          : topColsCount === 2
          ? 'grid-cols-2'
          : 'grid-cols-1';

      const bottomColsCount = Math.max(1, Math.min(3, bottomItems.length || 2));
      const bottomGridClass =
        bottomColsCount === 3
          ? 'grid-cols-3'
          : bottomColsCount === 2
          ? 'grid-cols-2'
          : 'grid-cols-1';

      const topRowHasAnyImage = topItems.some((it) => Boolean(it.imageUrl)) || showImageSlots;
      const bottomRowHasAnyImage = bottomItems.some((it) => Boolean(it.imageUrl)) || showImageSlots;
      const totalItemsCount = topItems.length + bottomItems.length;
      const isCompactGrid = totalItemsCount > 8 || (topItems.length > 4 && bottomItems.length > 0);

      const formatPriceParts = (val: string) => {
        const clean = String(val || '0').trim();
        const dotIdx = clean.indexOf('.');
        if (dotIdx === -1) return { whole: clean, dec: '' };
        return { whole: clean.slice(0, dotIdx), dec: clean.slice(dotIdx) };
      };

      const renderPosterPriceValue = (item: PriceGroupItem, isBottomCard = false) => {
        const denseBoost = !topRowHasAnyImage && !isCompactGrid ? 1.12 : isCompactGrid ? 0.86 : 1;
        const baseSize = (isBottomCard ? 46 : 40) * denseBoost * scale;
        const decSize = (isBottomCard ? 28 : 24) * denseBoost * scale;
        const { whole, dec } = formatPriceParts(item.price);

        if (canEdit) {
          return (
            <div className="flex items-baseline justify-center gap-1.5" dir="rtl">
              <input
                type="text"
                dir="ltr"
                value={item.price}
                onChange={(e) => updateBoardItem(board.id, item.id, { price: e.target.value })}
                onClick={(e) => e.stopPropagation()}
                onFocus={(e) => e.target.select()}
                placeholder="0.00"
                title="اضغط لتعديل السعر"
                className="bg-transparent text-center font-black tabular-nums leading-none outline-none rounded border border-transparent hover:border-dashed hover:border-slate-400 focus:border-solid focus:border-emerald-700 focus:bg-emerald-50/40 transition-colors"
                style={{
                  fontSize: `${baseSize * 0.88}px`,
                  color: s.priceColor || '#1f2937',
                  width: `${Math.max(3.6, (item.price || '0').length + 0.8)}ch`,
                }}
              />
              {s.currencySymbolType === 'text' ? (
                <span
                  className="font-black leading-none shrink-0"
                  style={{ fontSize: `${18 * scale}px`, color: s.priceColor || '#1f2937' }}
                >
                  ريال
                </span>
              ) : (
                <CurrencySymbolRenderer
                  type={s.currencySymbolType || 'icon'}
                  imageUrl={s.currencySymbolImage}
                  color={s.priceColor || '#1f2937'}
                  style={{
                    width: `${Math.max(16, (s.currencyFontSize || 18) * scale)}px`,
                    height: `${Math.max(16, (s.currencyFontSize || 18) * scale)}px`,
                  }}
                />
              )}
            </div>
          );
        }

        return (
          <div className="flex items-baseline justify-center gap-1.5" dir="rtl">
            <span
              className="font-black tabular-nums leading-none tracking-tight inline-flex items-baseline"
              dir="ltr"
              style={{ color: s.priceColor || '#1f2937' }}
            >
              <span style={{ fontSize: `${baseSize}px` }}>{whole}</span>
              {dec && <span style={{ fontSize: `${decSize}px` }}>{dec}</span>}
            </span>
            {s.currencySymbolType === 'text' ? (
              <span
                className="font-black leading-none shrink-0"
                style={{ fontSize: `${18 * scale}px`, color: s.priceColor || '#1f2937' }}
              >
                ريال
              </span>
            ) : (
              <CurrencySymbolRenderer
                type={s.currencySymbolType || 'icon'}
                imageUrl={s.currencySymbolImage}
                color={s.priceColor || '#1f2937'}
                style={{
                  width: `${Math.max(16, (s.currencyFontSize || 18) * scale)}px`,
                  height: `${Math.max(16, (s.currencyFontSize || 18) * scale)}px`,
                }}
              />
            )}
          </div>
        );
      };

      const renderPosterItemVisual = (
        item: PriceGroupItem,
        isBottomCard: boolean,
        rowHasImages: boolean
      ) => {
        if (!rowHasImages) return null;

        const imgHeight = (isBottomCard ? 168 : isCompactGrid ? 120 : 162) * scale;
        const hasPhoto = Boolean(item.imageUrl);

        if (!hasPhoto && !canEdit) {
          return <div style={{ height: `${Math.round(imgHeight * 0.25)}px` }} />;
        }

        return (
          <div
            className="relative w-full flex items-center justify-center group/img mb-1"
            style={{ height: `${imgHeight}px` }}
          >
            {hasPhoto ? (
              <>
                <img
                  src={item.imageUrl}
                  alt={item.label}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain select-none rounded-xl drop-shadow-[0_8px_12px_rgba(15,23,42,0.14)]"
                />
                {canEdit && (
                  <div className="no-print absolute top-1.5 left-1.5 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center gap-1">
                    <label
                      onClick={(e) => e.stopPropagation()}
                      title="تغيير صورة المنتج"
                      className="cursor-pointer bg-slate-900/85 hover:bg-slate-900 text-white rounded-lg px-2 py-1 text-[10px] font-bold flex items-center gap-1 shadow-md"
                    >
                      <Upload size={10} />
                      <span>تغيير</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await compressImageToDataUrl(file, 480);
                            updateBoardItem(board.id, item.id, { imageUrl: dataUrl });
                          } catch {
                            showToast('تعذر تحميل الصورة', 'error');
                          } finally {
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateBoardItem(board.id, item.id, { imageUrl: undefined });
                      }}
                      title="حذف الصورة"
                      className="bg-red-600/90 hover:bg-red-700 text-white rounded-lg p-1 shadow-md"
                    >
                      <X size={11} />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <label
                onClick={(e) => e.stopPropagation()}
                className="no-print w-[84%] h-[86%] rounded-2xl border-2 border-dashed border-slate-400/60 hover:border-slate-600 bg-white/50 hover:bg-white/80 transition-colors cursor-pointer flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-slate-700"
              >
                <ImageIcon size={Math.max(16, 22 * scale)} />
                <span className="font-bold" style={{ fontSize: `${11 * scale}px` }}>
                  رفع صورة المنتج
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await compressImageToDataUrl(file, 480);
                      updateBoardItem(board.id, item.id, { imageUrl: dataUrl });
                    } catch {
                      showToast('تعذر تحميل الصورة', 'error');
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            )}
          </div>
        );
      };

      const renderPosterCard = (
        item: PriceGroupItem,
        isBottomCard: boolean,
        rowHasImages: boolean
      ) => {
        const tabFontSize = (isBottomCard ? 20 : isCompactGrid ? 17 : topColsCount <= 3 ? 21 : 18) * scale;
        const cardVerticalPad = (!rowHasImages ? (isBottomCard ? 18 : isCompactGrid ? 11 : 16) : 9) * scale;

        return (
          <div
            key={item.id}
            className="group/row flex flex-col items-center relative h-full justify-end"
          >
            {/* Optional top mini tag (e.g. "عرض خاص" / "جديد") */}
            {(item.topMiniTag || item.badgeText) && (
              <div
                className="px-4 py-0.5 rounded-t-lg text-white font-black text-center shadow-xs mb-0.5"
                style={{
                  backgroundColor: brandPrimary,
                  fontSize: `${15 * scale}px`,
                  minWidth: `${68 * scale}px`,
                }}
              >
                {canEdit ? (
                  <input
                    type="text"
                    value={item.topMiniTag || item.badgeText || ''}
                    onChange={(e) =>
                      updateBoardItem(board.id, item.id, {
                        topMiniTag: e.target.value,
                      })
                    }
                    onClick={(e) => e.stopPropagation()}
                    className="w-24 bg-transparent text-white font-black text-center outline-none"
                  />
                ) : (
                  item.topMiniTag || item.badgeText
                )}
              </div>
            )}

            {renderPosterItemVisual(item, isBottomCard, rowHasImages)}

            {/* Colored Product Label Tab + White Bordered Price Card */}
            <div
              className="w-full flex flex-col items-center relative"
              style={{
                maxWidth: isBottomCard && rowHasImages ? `${Math.min(280, 240 * scale)}px` : '100%',
              }}
            >
              <div
                className="px-3 flex items-center justify-center rounded-t-xl shadow-xs relative"
                style={{
                  backgroundColor: brandPrimary,
                  minWidth: '82%',
                  maxWidth: '94%',
                  paddingTop: `${(rowHasImages ? 5 : 7) * scale}px`,
                  paddingBottom: `${(rowHasImages ? 5 : 7) * scale}px`,
                }}
              >
                {canEdit ? (
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) =>
                      updateBoardItem(board.id, item.id, { label: e.target.value })
                    }
                    onClick={(e) => e.stopPropagation()}
                    placeholder="اسم الصنف..."
                    className="w-full bg-transparent text-white font-black text-center outline-none leading-tight"
                    style={{ fontSize: `${tabFontSize}px` }}
                  />
                ) : (
                  <span
                    className="text-white font-black text-center leading-snug line-clamp-2"
                    style={{ fontSize: `${tabFontSize}px` }}
                  >
                    {item.label}
                  </span>
                )}
              </div>

              <div
                className="w-full bg-white rounded-2xl shadow-[0_4px_12px_rgba(15,23,42,0.1)] flex flex-col items-center justify-center relative"
                style={{
                  border: `${Math.max(1.5, 1.8 * scale)}px solid ${frameBorder}`,
                  padding: `${cardVerticalPad}px ${8 * scale}px`,
                }}
              >
                {/* Subtle hover photo button when cards are in clean text-only mode */}
                {canEdit && !rowHasImages && (
                  <label
                    onClick={(e) => e.stopPropagation()}
                    title="إرفاق صورة لهذا المنتج"
                    className="no-print absolute top-1.5 left-1.5 opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer bg-slate-800/85 hover:bg-slate-900 text-white rounded-md px-1.5 py-0.5 text-[9px] font-bold flex items-center gap-1 shadow-sm"
                  >
                    <ImageIcon size={9} />
                    <span>صورة</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressImageToDataUrl(file, 480);
                          updateBoardItem(board.id, item.id, { imageUrl: dataUrl });
                        } catch {
                          showToast('تعذر تحميل الصورة', 'error');
                        } finally {
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                )}

                {item.originalPrice && (
                  <span
                    className="font-bold text-slate-400 line-through tabular-nums -mb-0.5"
                    dir="ltr"
                    style={{ fontSize: `${12 * scale}px` }}
                  >
                    {item.originalPrice}
                  </span>
                )}
                {renderPosterPriceValue(item, isBottomCard)}
                {item.unit && !rowHasImages && (
                  <span
                    className="font-bold text-slate-500 mt-1"
                    style={{ fontSize: `${12 * scale}px` }}
                  >
                    {item.unit}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      };

      return (
        <div
          className="w-full h-full flex flex-col relative overflow-hidden select-none"
          dir="rtl"
          style={{
            backgroundColor: posterBg,
            backgroundImage: `
              radial-gradient(ellipse at 18% 15%, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0) 48%),
              radial-gradient(ellipse at 82% 28%, rgba(203,213,225,0.45) 0%, rgba(203,213,225,0) 52%),
              radial-gradient(ellipse at 32% 76%, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0) 50%),
              radial-gradient(ellipse at 78% 84%, rgba(148,163,184,0.28) 0%, rgba(148,163,184,0) 48%),
              linear-gradient(155deg, rgba(255,255,255,0.35) 0%, rgba(226,232,240,0.45) 50%, rgba(241,245,249,0.5) 100%)
            `,
            padding: `${28 * scale}px ${26 * scale}px ${22 * scale}px`,
          }}
        >
          {/* Hanging Universal Brand Bookmark Ribbon (Top Right) */}
          {showRibbon && (
            <div
              className="absolute top-0 z-30 flex flex-col items-center justify-start text-white shadow-[0_10px_22px_rgba(0,0,0,0.22)]"
              style={{
                right: `${44 * scale}px`,
                width: `${116 * scale}px`,
                paddingTop: `${20 * scale}px`,
                paddingBottom: `${24 * scale}px`,
                paddingLeft: `${10 * scale}px`,
                paddingRight: `${10 * scale}px`,
                background: `linear-gradient(180deg, ${brandPrimary} 0%, ${brandPrimary}ee 80%, ${brandPrimary}dd 100%)`,
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 91%, 0 100%)',
              }}
            >
              {showLogo && logoUrl ? (
                <div className="relative group/logo mb-1.5 flex items-center justify-center">
                  <img
                    src={logoUrl}
                    alt={brandArText}
                    referrerPolicy="no-referrer"
                    className="object-contain rounded"
                    style={{ height: `${50 * scale}px`, maxWidth: `${92 * scale}px` }}
                  />
                </div>
              ) : (
                <label
                  onClick={(e) => {
                    if (!canEdit) e.preventDefault();
                    e.stopPropagation();
                  }}
                  title={canEdit ? 'اضغط لرفع شعار الشركة' : brandArText}
                  className={`mb-1.5 shrink-0 flex items-center justify-center ${
                    canEdit ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''
                  }`}
                >
                  {/* Universal Geometric Commercial Seal Emblem */}
                  <svg
                    width={46 * scale}
                    height={46 * scale}
                    viewBox="0 0 64 64"
                    fill="none"
                  >
                    <polygon
                      points="32,6 40,14 52,14 52,26 60,34 52,42 52,54 40,54 32,60 24,54 12,54 12,42 4,34 12,26 12,14 24,14"
                      stroke={brandGold}
                      strokeWidth="2.4"
                      fill={brandGold}
                      fillOpacity="0.12"
                    />
                    <circle
                      cx="32"
                      cy="33"
                      r="15"
                      stroke={brandGold}
                      strokeWidth="2"
                    />
                    <path
                      d="M32 22L35.2 29.2L43 30.1L37.1 35.3L38.8 43L32 39L25.2 43L26.9 35.3L21 30.1L28.8 29.2L32 22Z"
                      fill={brandGold}
                    />
                  </svg>
                  {canEdit && (
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressImageToDataUrl(file, 360);
                          setLogoUrl(dataUrl);
                          setShowLogo(true);
                        } catch {
                          showToast('تعذر تحميل الشعار', 'error');
                        } finally {
                          e.target.value = '';
                        }
                      }}
                    />
                  )}
                </label>
              )}

              {canEdit ? (
                <input
                  type="text"
                  value={brandArText}
                  onChange={(e) =>
                    setStyles((prev) => ({ ...prev, brandArabicName: e.target.value }))
                  }
                  onClick={(e) => e.stopPropagation()}
                  placeholder="اسم الشركة"
                  title="اضغط لتعديل اسم الشركة في الشريط"
                  className="w-full bg-transparent text-center font-black text-white leading-tight outline-none rounded border border-transparent hover:border-white/40 focus:border-white/80 focus:bg-black/20"
                  style={{ fontSize: `${18 * scale}px` }}
                />
              ) : (
                <div
                  className="font-black text-white text-center leading-tight"
                  style={{ fontSize: `${18 * scale}px` }}
                >
                  {brandArText}
                </div>
              )}

              {canEdit ? (
                <input
                  type="text"
                  dir="ltr"
                  value={brandSubText}
                  onChange={(e) =>
                    setStyles((prev) => ({ ...prev, brandSubName: e.target.value }))
                  }
                  onClick={(e) => e.stopPropagation()}
                  placeholder="EN / وصف"
                  title="سطر فرعي اختياري للشركة"
                  className="w-full bg-transparent text-center font-bold tracking-[0.08em] text-white/85 leading-tight outline-none rounded border border-transparent hover:border-white/40 focus:border-white/80 focus:bg-black/20 mt-0.5 placeholder:text-white/45"
                  style={{ fontSize: `${10.5 * scale}px` }}
                />
              ) : (
                brandSubText && (
                  <div
                    dir="ltr"
                    className="font-bold tracking-[0.08em] text-white/90 text-center leading-tight mt-0.5"
                    style={{ fontSize: `${10.5 * scale}px` }}
                  >
                    {brandSubText}
                  </div>
                )
              )}
            </div>
          )}

          {/* Outer Framed Poster Container */}
          <div
            className="flex-1 flex flex-col relative rounded-[22px]"
            style={{
              border: `${Math.max(1.5, 2 * scale)}px solid ${frameBorder}`,
              padding: `${34 * scale}px ${22 * scale}px ${28 * scale}px`,
            }}
          >
            {/* Top Centered Promotional Banner Interrupting Top Frame Border */}
            <div
              className="absolute left-1/2 -translate-x-1/2 z-20 flex items-center justify-center px-3"
              style={{
                top: `${-22 * scale}px`,
                backgroundColor: posterBg,
              }}
            >
              <div
                className="rounded-full shadow-md flex items-center justify-center"
                style={{
                  backgroundColor: brandPrimary,
                  padding: `${7 * scale}px ${28 * scale}px`,
                }}
              >
                {canEdit ? (
                  <input
                    type="text"
                    value={topBadgeText}
                    onChange={(e) =>
                      setStyles((prev) => ({ ...prev, posterTopBadge: e.target.value }))
                    }
                    onClick={(e) => e.stopPropagation()}
                    placeholder="عروض خاصة حصرية"
                    title="اضغط لتعديل عنوان العروض العلوي"
                    className="bg-transparent text-white font-black text-center outline-none rounded border border-transparent hover:border-white/40 focus:border-white/80"
                    style={{
                      fontSize: `${23 * scale}px`,
                      width: `${Math.max(11, topBadgeText.length + 2)}ch`,
                    }}
                  />
                ) : (
                  <span
                    className="text-white font-black whitespace-nowrap"
                    style={{ fontSize: `${23 * scale}px` }}
                  >
                    {topBadgeText}
                  </span>
                )}
              </div>
            </div>

            {/* Hero Embossed Brand Wordmark (Works for Any Company Name) */}
            <div
              className="w-full flex flex-col items-center justify-center shrink-0"
              style={{
                marginTop: `${10 * scale}px`,
                marginBottom: `${18 * scale}px`,
                paddingRight: showRibbon ? `${100 * scale}px` : 0,
                paddingLeft: showRibbon ? `${20 * scale}px` : 0,
              }}
            >
              {canEdit ? (
                <input
                  type="text"
                  value={brandNameText}
                  onChange={(e) => setStyles((prev) => ({ ...prev, brandName: e.target.value }))}
                  onClick={(e) => e.stopPropagation()}
                  placeholder="اكتب اسم الشركة هنا..."
                  title="اضغط لتعديل اسم الشركة الرئيسي"
                  className="bg-transparent text-center font-black tracking-tight outline-none rounded-xl px-3 border border-transparent hover:border-dashed hover:border-amber-600/50 focus:border-solid focus:border-amber-700 focus:bg-white/60 transition-colors"
                  style={{
                    fontSize: `${Math.max(40, (s.titleFontSize || 56) * 1.2) * scale}px`,
                    lineHeight: 1.15,
                    color: brandGold,
                    textShadow: '0 3px 6px rgba(15, 23, 42, 0.22), 0 1px 0 rgba(255,255,255,0.65)',
                    width: `${Math.max(9, brandNameText.length + 2)}ch`,
                    maxWidth: '100%',
                  }}
                />
              ) : (
                <h1
                  className="font-black tracking-tight text-center leading-tight"
                  style={{
                    fontSize: `${Math.max(40, (s.titleFontSize || 56) * 1.2) * scale}px`,
                    backgroundImage: `linear-gradient(180deg, #ecd08b 0%, ${brandGold} 55%, #8a621f 100%)`,
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    filter: 'drop-shadow(0px 3px 3px rgba(15, 23, 42, 0.26))',
                  }}
                >
                  {brandNameText}
                </h1>
              )}
              <div
                className="rounded-full mt-2"
                style={{
                  width: `${110 * scale}px`,
                  height: `${3 * scale}px`,
                  background: `linear-gradient(90deg, transparent, ${brandGold}, transparent)`,
                }}
              />
            </div>

            {/* Poster Content Body: Flexible Multi-Company Grid + Optional Featured Bottom Row */}
            {board.items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center">
                <p className="text-sm font-bold text-slate-600">
                  أضف أصناف أي شركة من القائمة الجانبية أو حمّل نموذجاً جاهزاً للبدء
                </p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      setBoards((prev) =>
                        prev.map((b) =>
                          b.id === board.id
                            ? { ...b, items: createBrandPosterStarterItems() }
                            : b
                        )
                      )
                    }
                    className="no-print px-4 py-2 rounded-xl text-white font-black text-xs shadow-sm"
                    style={{ backgroundColor: brandPrimary }}
                  >
                    تعبئة نموذج افتراضي (6 أصناف)
                  </button>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-evenly gap-5 min-h-0" dir="rtl">
                {/* MAIN PRODUCT GRID */}
                {topItems.length > 0 && (
                  <div className={`grid ${topGridClass} gap-4 items-stretch`}>
                    {topItems.map((item) => renderPosterCard(item, false, topRowHasAnyImage))}
                  </div>
                )}

                {/* OPTIONAL FEATURED BOTTOM ROW */}
                {bottomItems.length > 0 && (
                  <div className={`grid ${bottomGridClass} gap-5 items-stretch px-2`}>
                    {bottomItems.map((item) =>
                      renderPosterCard(item, true, bottomRowHasAnyImage)
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Bottom Footer Tagline Sitting Across Bottom Border Line */}
            <div
              className="absolute left-1/2 -translate-x-1/2 z-20 px-4 flex items-center justify-center"
              style={{
                bottom: `${-16 * scale}px`,
                backgroundColor: posterBg,
                maxWidth: '92%',
              }}
            >
              {canEdit ? (
                <input
                  type="text"
                  value={footerTagline}
                  onChange={(e) =>
                    setStyles((prev) => ({ ...prev, posterFooterText: e.target.value }))
                  }
                  onClick={(e) => e.stopPropagation()}
                  placeholder="جودة مضمونة وأسعار مميزة - الخيار الأمثل لعائلتك"
                  title="اضغط لتعديل عبارة التذييل السفلية"
                  className="bg-transparent font-black text-center outline-none rounded px-2 border border-transparent hover:border-dashed hover:border-slate-500 focus:border-solid focus:border-emerald-700 focus:bg-white/70"
                  style={{
                    fontSize: `${20 * scale}px`,
                    color: s.textColor || '#1f2937',
                    width: `${Math.max(24, footerTagline.length + 2)}ch`,
                    maxWidth: '100%',
                  }}
                />
              ) : (
                <span
                  className="font-black text-center whitespace-nowrap"
                  style={{
                    fontSize: `${20 * scale}px`,
                    color: s.textColor || '#1f2937',
                  }}
                >
                  {footerTagline}
                </span>
              )}
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  // Compute the pair of boards shown in A4 dual mode
  const pairStartIdx =
    effectiveBoardsPerPage === 2 ? Math.floor(safeBoardIdx / 2) * 2 : safeBoardIdx;
  const firstBoard = boards[pairStartIdx] || boards[0];
  const secondBoard =
    effectiveBoardsPerPage === 2 ? boards[pairStartIdx + 1] || null : null;

  const renderFullPagePrint = () => {
    const portalNode = document.getElementById('print-container');
    if (!portalNode) return null;

    const isPortraitPrint = aspectMode === 'a4_portrait' || aspectMode === 'screen_9_16';
    const pageW = isPortraitPrint ? '210mm' : '297mm';
    const pageH = isPortraitPrint ? '297mm' : '210mm';

    return createPortal(
      <div
        style={{
          width: pageW,
          height: pageH,
          display: 'grid',
          gridTemplateColumns:
            !isPortraitPrint && effectiveBoardsPerPage === 2 && secondBoard ? '1fr 1fr' : '1fr',
          gridTemplateRows: '1fr',
          boxSizing: 'border-box',
          overflow: 'hidden',
          background: 'white',
        }}
      >
        <style>{`
          @page { size: A4 ${isPortraitPrint ? 'portrait' : 'landscape'}; margin: 0 !important; }
          @media print {
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              animation: none !important;
              transition: none !important;
            }
            body, html {
              margin: 0 !important;
              padding: 0 !important;
              background-color: white !important;
            }
            #print-container {
              width: ${pageW} !important;
              height: ${pageH} !important;
              overflow: hidden !important;
            }
          }
        `}</style>
        <div className="w-full h-full relative overflow-hidden">
          {renderBoardContent({
            board: firstBoard,
            s: styles,
            isSmall: effectiveBoardsPerPage === 2 && Boolean(secondBoard),
            editable: false,
          })}
        </div>
        {effectiveBoardsPerPage === 2 && secondBoard && (
          <div className="w-full h-full border-r-2 border-dashed border-gray-300 relative overflow-hidden">
            {renderBoardContent({
              board: secondBoard,
              s: styles,
              isSmall: true,
              editable: false,
            })}
          </div>
        )}
      </div>,
      portalNode
    );
  };

  return (
    <div
      className="h-full w-full flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 relative font-sans"
      dir="rtl"
    >
      {/* 1. PORTAL FOR PRINTING */}
      {renderFullPagePrint()}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed bottom-16 left-1/2 -translate-x-1/2 z-[1500] px-4 py-2.5 rounded-lg shadow-xl text-xs font-bold flex items-center gap-2 border ${
            toastMsg.type === 'error'
              ? 'bg-red-600 text-white border-red-500'
              : 'bg-slate-900 dark:bg-slate-800 text-white border-slate-700'
          }`}
        >
          {toastMsg.type === 'error' ? <X size={15} /> : <Check size={15} className="text-emerald-400" />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* TOP STUDIO TOOLBAR */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2.5 shrink-0 z-30 shadow-xs no-print">
        {/* Start Cluster: Identity, Status & Project Switcher */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sap-primary to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Tv size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-black truncate max-w-[160px] sm:max-w-[220px]">
                {projectName || 'مشروع شاشات'}
              </h1>
              {hasUnsavedChanges && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-black shrink-0"
                  title="يوجد تغييرات غير محفوظة"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span className="hidden sm:inline">غير محفوظ</span>
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {currentAspect.label} · {boards.length} شاشات
            </p>
          </div>

          <div className="hidden sm:flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80 mr-1">
            <button
              type="button"
              onClick={createNew}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all"
              title="إنشاء مشروع شاشات جديد"
            >
              <FilePlus size={14} className="text-sap-primary dark:text-emerald-400" />
              <span>جديد</span>
            </button>
            <button
              type="button"
              onClick={() => setShowArchiveModal(true)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all"
              title="فتح المشاريع المحفوظة"
            >
              <FolderOpen size={14} className="text-slate-500 dark:text-slate-400" />
              <span>الأرشيف</span>
              <span className="px-1.5 py-0.2 rounded-md bg-slate-200/80 dark:bg-slate-900/70 text-[10px] font-black tabular-nums">
                {projects.length}
              </span>
            </button>
          </div>
        </div>

        {/* Center Cluster: Screen Aspect Mode & Zoom Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            {[
              { id: 'a4_landscape' as AspectMode, label: 'A4 عرضي', icon: Printer },
              { id: 'a4_portrait' as AspectMode, label: 'A4 بوستر', icon: Award },
              { id: 'screen_16_9' as AspectMode, label: 'TV 16:9', icon: Monitor },
              { id: 'screen_9_16' as AspectMode, label: 'طولي 9:16', icon: Smartphone },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setStyles((prev) => ({ ...prev, aspectMode: mode.id }));
                  setAutoFitEnabled(true);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  aspectMode === mode.id
                    ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <mode.icon size={13} />
                <span>{mode.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            <button
              type="button"
              onClick={() => {
                setAutoFitEnabled(false);
                setPreviewZoom((z) => Math.max(15, z - 5));
              }}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors"
              title="تصغير العرض"
            >
              <ZoomOut size={14} />
            </button>
            <span className="text-[11px] font-black tabular-nums min-w-[42px] text-center">
              {previewZoom}%
            </span>
            <button
              type="button"
              onClick={() => {
                setAutoFitEnabled(false);
                setPreviewZoom((z) => Math.min(160, z + 5));
              }}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors"
              title="تكبير العرض"
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoFitEnabled(true);
                computeFitZoom();
              }}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-all ${
                autoFitEnabled
                  ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700'
              }`}
              title="ملاءمة تلقائية للنافذة"
            >
              احتواء
            </button>
          </div>
        </div>

        {/* End Cluster: Quick Add + Mode/Export + Live/Save */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {/* Quick Add Group */}
          <div className="flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            <button
              type="button"
              onClick={addManualItem}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors"
              title="إضافة صنف يدوي للشاشة النشطة"
            >
              <Plus size={14} className="text-sap-primary dark:text-emerald-400" />
              <span className="hidden md:inline">صنف يدوي</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (currentBoard) {
                  openCatalogForBoard(currentBoard.id);
                } else {
                  setSelectedProductIds(new Set());
                  setShowProductPicker(true);
                }
              }}
              className="px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              title="استيراد أصناف من المتجر"
            >
              <Package size={14} className="text-sky-600 dark:text-sky-400" />
              <span className="hidden xl:inline">من المتجر</span>
            </button>
            <button
              type="button"
              onClick={() => setShowArchiveModal(true)}
              className="sm:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
              title="الأرشيف"
            >
              <FolderOpen size={15} />
            </button>
          </div>

          {/* Mode & Export Group */}
          <div className="flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            <button
              type="button"
              onClick={() => setInlineEditEnabled((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                inlineEditEnabled
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
              }`}
              title={
                inlineEditEnabled
                  ? 'التعديل المباشر مفعّل — اضغط للتبديل إلى معاينة صافية'
                  : 'معاينة صافية بدون حقول تعديل'
              }
            >
              {inlineEditEnabled ? <Edit3 size={14} /> : <Eye size={14} />}
              <span className="hidden xl:inline">
                {inlineEditEnabled ? 'التعديل المباشر' : 'معاينة صافية'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDownloadDialog({ isOpen: true, fileName: projectName })}
              className="px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              title="تصدير كصورة عالية الدقة PNG"
            >
              <Download size={14} />
              <span className="hidden lg:inline">PNG</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              title="طباعة صفحة A4"
            >
              <Printer size={14} />
              <span className="hidden lg:inline">طباعة</span>
            </button>
          </div>

          {/* Primary Actions Group */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={enterPresentation}
              className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-black dark:hover:bg-slate-700 text-white text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors border border-slate-700/60"
            >
              <Play size={13} fill="currentColor" className="text-emerald-400" />
              <span>عرض مباشر</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className={`relative px-4 py-2 rounded-xl text-white text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-all disabled:opacity-60 ${
                saveSuccess
                  ? 'bg-emerald-600'
                  : 'bg-sap-primary hover:bg-sap-primary-hover'
              }`}
            >
              {isSaving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : saveSuccess ? (
                <Check size={14} />
              ) : (
                <Save size={14} />
              )}
              <span>{saveSuccess ? 'تم الحفظ' : 'حفظ'}</span>
              {hasUnsavedChanges && !saveSuccess && !isSaving && (
                <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN STUDIO SPLIT: INSPECTOR SIDEBAR + CANVAS */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
        {/* INSPECTOR SIDEBAR (Right in RTL) */}
        <aside className="w-full lg:w-[360px] xl:w-[390px] bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col shrink-0 max-h-[44vh] lg:max-h-full overflow-hidden no-print">
          {/* Project Title Input */}
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="اسم مشروع الشاشات..."
              className="flex-1 min-w-0 text-sm font-black bg-transparent border-none focus:ring-0 p-0 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
            />
            <span className="text-[11px] font-bold text-slate-400 shrink-0">
              {activeProjectId ? 'محفوظ' : 'مسودة'}
            </span>
          </div>

          {/* Inspector Tabs */}
          <div className="grid grid-cols-3 gap-1 p-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 shrink-0">
            {[
              { id: 'content', icon: Boxes, label: 'المحتوى' },
              { id: 'styling', icon: Paintbrush, label: 'التصميم' },
              { id: 'display', icon: SlidersHorizontal, label: 'البث والشعار' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-2 px-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <tab.icon size={14} />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Inspector Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
            {/* TAB 1: CONTENT & BOARDS */}
            {activeTab === 'content' && (
              <div className="space-y-5">
                {/* Multi-Board Manager */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                      الشاشات / اللوحات ({boards.length})
                    </span>
                    <button
                      type="button"
                      onClick={addNewBoard}
                      className="text-xs font-bold text-sap-primary dark:text-emerald-400 hover:underline flex items-center gap-1 whitespace-nowrap"
                    >
                      <Plus size={13} />
                      <span>شاشة جديدة</span>
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                    {boards.map((b, idx) => {
                      const isSelected = idx === safeBoardIdx;
                      return (
                        <div
                          key={b.id}
                          onClick={() => setActiveBoardIdx(idx)}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-white dark:bg-slate-700 border-sap-primary text-slate-900 dark:text-white shadow-xs'
                              : 'bg-white/60 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700/70'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="text-[11px] font-black tabular-nums opacity-60 shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="text-xs font-bold truncate">{b.title}</span>
                            <span className="text-[10px] opacity-55 tabular-nums shrink-0">
                              ({b.items.length})
                            </span>
                          </div>
                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setBoards((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, isActive: item.isActive === false } : item
                                  )
                                )
                              }
                              className={`p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-600 ${
                                b.isActive === false
                                  ? 'text-slate-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                              title={
                                b.isActive === false
                                  ? 'مخفية من العرض التلقائي (اضغط للتفعيل)'
                                  : 'مفعلة في العرض التلقائي'
                              }
                            >
                              {b.isActive === false ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => moveBoardOrder(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-25"
                              title="تحريك لأعلى"
                            >
                              <ChevronUp size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveBoardOrder(idx, 1)}
                              disabled={idx === boards.length - 1}
                              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-25"
                              title="تحريك لأسفل"
                            >
                              <ChevronDown size={13} />
                            </button>
                            {boards.length > 1 && (
                              <button
                                type="button"
                                onClick={() => deleteBoard(idx)}
                                className="p-1 rounded text-slate-400 hover:text-red-600"
                                title="حذف الشاشة"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={duplicateCurrentBoard}
                      className="flex-1 py-1.5 px-2.5 rounded-md border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-[11px] font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-600 transition-colors"
                    >
                      <Copy size={12} />
                      <span>تكرار الشاشة</span>
                    </button>
                    <button
                      type="button"
                      disabled={!currentBoard || currentBoard.items.length === 0}
                      onClick={() =>
                        setConfirmDialog({
                          isOpen: true,
                          title: 'تفريغ الشاشة',
                          message: 'هل أنت متأكد من مسح جميع الأصناف في هذه الشاشة؟',
                          onConfirm: () => {
                            setBoards((prev) =>
                              prev.map((b, i) =>
                                i === safeBoardIdx ? { ...b, items: [] } : b
                              )
                            );
                            setConfirmDialog(null);
                          },
                        })
                      }
                      className="flex-1 py-1.5 px-2.5 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 text-[11px] font-bold flex items-center justify-center gap-1.5 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-40 transition-colors"
                    >
                      <Trash size={12} />
                      <span>مسح الأصناف</span>
                    </button>
                  </div>
                </div>

                {/* Universal Brand Promo Poster Identity Controls */}
                {themeId === 'brand_promo_poster' ? (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Building2 size={14} />
                        <span>إعدادات بوستر الشركة</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setBoards((prev) =>
                            prev.map((b, i) =>
                              i === safeBoardIdx
                                ? { ...b, items: createBrandPosterStarterItems() }
                                : b
                            )
                          )
                        }
                        className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-[10px] font-bold whitespace-nowrap"
                      >
                        تعبئة نموذج (6)
                      </button>
                    </div>

                    {/* Universal Color Palettes (Does NOT overwrite company name) */}
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                        ألوان جاهزة تناسب هوية أي شركة:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {POSTER_COLOR_PALETTES.map((palette) => (
                          <button
                            key={palette.id}
                            type="button"
                            onClick={() =>
                              setStyles((prev) => ({
                                ...prev,
                                primaryColor: palette.primaryColor,
                                brandGoldColor: palette.brandGoldColor,
                                borderColor: palette.borderColor,
                                backgroundColor: palette.backgroundColor,
                              }))
                            }
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-500 text-[11px] font-bold flex items-center gap-1.5 transition-colors"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: palette.primaryColor }}
                            />
                            <span>{palette.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Direct Brand Color Pickers */}
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          لون الشركة
                        </span>
                        <input
                          type="color"
                          value={styles.primaryColor || '#1f5f41'}
                          onChange={(e) =>
                            setStyles((prev) => ({ ...prev, primaryColor: e.target.value }))
                          }
                          className="w-6 h-5 rounded border-0 cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          لون العنوان
                        </span>
                        <input
                          type="color"
                          value={styles.brandGoldColor || '#c29947'}
                          onChange={(e) =>
                            setStyles((prev) => ({ ...prev, brandGoldColor: e.target.value }))
                          }
                          className="w-6 h-5 rounded border-0 cursor-pointer bg-transparent"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                          اسم الشركة الرئيسي (بالمنتصف)
                        </label>
                        <input
                          type="text"
                          value={styles.brandName ?? ''}
                          onChange={(e) =>
                            setStyles((prev) => ({ ...prev, brandName: e.target.value }))
                          }
                          placeholder="اكتب اسم أي شركة (المراعي، نادك، عافية...)"
                          className="w-full px-2.5 py-1.5 text-xs font-black bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-sap-primary"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                          اسم الشريط الجانبي
                        </label>
                        <input
                          type="text"
                          value={styles.brandArabicName ?? ''}
                          onChange={(e) =>
                            setStyles((prev) => ({ ...prev, brandArabicName: e.target.value }))
                          }
                          placeholder="اسم الشركة"
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-sap-primary"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                          سطر فرعي (اختياري)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={styles.brandSubName ?? ''}
                          onChange={(e) =>
                            setStyles((prev) => ({ ...prev, brandSubName: e.target.value }))
                          }
                          placeholder="EN أو وصف قصير"
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-sap-primary"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                          عنوان الشارة العلوية
                        </label>
                        <input
                          type="text"
                          value={styles.posterTopBadge ?? 'عروض خاصة حصرية'}
                          onChange={(e) =>
                            setStyles((prev) => ({ ...prev, posterTopBadge: e.target.value }))
                          }
                          placeholder="عروض خاصة حصرية"
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-sap-primary"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                          عبارة التذييل السفلية
                        </label>
                        <input
                          type="text"
                          value={
                            styles.posterFooterText ??
                            'جودة مضمونة وأسعار مميزة - الخيار الأمثل لعائلتك'
                          }
                          onChange={(e) =>
                            setStyles((prev) => ({ ...prev, posterFooterText: e.target.value }))
                          }
                          placeholder="جودة مضمونة وأسعار مميزة - الخيار الأمثل لعائلتك"
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-sap-primary"
                        />
                      </div>
                    </div>

                    {/* Grid Columns Selector */}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        أعمدة الأصناف:
                      </span>
                      <div className="flex items-center gap-1">
                        {([0, 2, 3, 4] as const).map((colsOpt) => (
                          <button
                            key={colsOpt}
                            type="button"
                            onClick={() =>
                              setStyles((prev) => ({ ...prev, posterColumns: colsOpt }))
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                              (styles.posterColumns || 0) === colsOpt
                                ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {colsOpt === 0 ? 'تلقائي' : colsOpt}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                      <div className="flex flex-col gap-1.5">
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={styles.showBrandRibbon !== false}
                            onChange={(e) =>
                              setStyles((prev) => ({ ...prev, showBrandRibbon: e.target.checked }))
                            }
                            className="rounded accent-slate-800"
                          />
                          <span>إظهار شريط الشركة</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={styles.posterShowImages === true}
                            onChange={(e) =>
                              setStyles((prev) => ({
                                ...prev,
                                posterShowImages: e.target.checked,
                              }))
                            }
                            className="rounded accent-slate-800"
                          />
                          <span>إظهار خانات صور المنتجات</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-1">
                        <label className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-500 text-[11px] font-bold cursor-pointer flex items-center gap-1">
                          <Upload size={12} />
                          <span>{logoUrl ? 'تغيير الشعار' : 'رفع شعار الشركة'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const dataUrl = await compressImageToDataUrl(file, 360);
                                setLogoUrl(dataUrl);
                                setShowLogo(true);
                              } catch {
                                showToast('تعذر تحميل الشعار', 'error');
                              } finally {
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => setLogoUrl(null)}
                            title="حذف شعار الشركة"
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Active Board Title & Subtitle */
                  <div className="space-y-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                        عنوان الشاشة النشطة
                      </label>
                      <input
                        type="text"
                        value={currentBoard?.title || ''}
                        onChange={(e) =>
                          setBoards((prev) =>
                            prev.map((b, i) =>
                              i === safeBoardIdx ? { ...b, title: e.target.value } : b
                            )
                          )
                        }
                        className="w-full px-3 py-2 text-sm font-black bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-sap-primary outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                        عنوان فرعي / ملاحظة الضريبة
                      </label>
                      <input
                        type="text"
                        value={currentBoard?.subtitle || ''}
                        onChange={(e) =>
                          setBoards((prev) =>
                            prev.map((b, i) =>
                              i === safeBoardIdx ? { ...b, subtitle: e.target.value } : b
                            )
                          )
                        }
                        placeholder="مثال: الأسعار شاملة ضريبة القيمة المضافة"
                        className="w-full px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-sap-primary outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Items Header & Quick Actions */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-700 dark:text-slate-200 tabular-nums">
                      الأصناف ({currentBoard?.items.length || 0})
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={addManualItem}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                      >
                        <Plus size={12} />
                        <span>يدوي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProductIds(new Set());
                          setShowProductPicker(true);
                        }}
                        className="px-2.5 py-1 rounded-md bg-sap-primary text-white text-[11px] font-bold hover:bg-sap-primary-hover flex items-center gap-1 whitespace-nowrap"
                      >
                        <Boxes size={12} />
                        <span>من المنتجات</span>
                      </button>
                    </div>
                  </div>

                  {!currentBoard || currentBoard.items.length === 0 ? (
                    <div className="p-6 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-center space-y-3 bg-slate-50/50 dark:bg-slate-800/30">
                      <Boxes size={28} className="mx-auto text-slate-400" />
                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        لا توجد أصناف في هذه الشاشة
                      </p>
                      <div className="flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProductIds(new Set());
                            setShowProductPicker(true);
                          }}
                          className="px-3.5 py-1.5 bg-sap-primary text-white rounded-lg text-xs font-bold"
                        >
                          استيراد منتجات
                        </button>
                        <button
                          type="button"
                          onClick={addManualItem}
                          className="px-3.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold"
                        >
                          إضافة يدوية
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {currentBoard.items.map((item, idx) => (
                        <div
                          key={item.id}
                          className={`p-3 rounded-xl border transition-colors ${
                            item.isOffer
                              ? 'bg-red-50/60 dark:bg-red-950/20 border-red-200 dark:border-red-900/60'
                              : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-black tabular-nums text-slate-400">
                                #{idx + 1}
                              </span>
                              {item.isOffer && (
                                <span className="bg-red-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded flex items-center gap-1">
                                  <Flame size={10} />
                                  عرض
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  if (idx === 0) return;
                                  setBoards((prev) =>
                                    prev.map((b, bIdx) => {
                                      if (bIdx !== safeBoardIdx) return b;
                                      const items = [...b.items];
                                      [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
                                      return { ...b, items };
                                    })
                                  );
                                }}
                                className="p-1 text-slate-400 hover:text-sap-primary disabled:opacity-25"
                                title="تحريك لأعلى"
                              >
                                <ChevronUp size={13} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === currentBoard.items.length - 1}
                                onClick={() => {
                                  if (idx === currentBoard.items.length - 1) return;
                                  setBoards((prev) =>
                                    prev.map((b, bIdx) => {
                                      if (bIdx !== safeBoardIdx) return b;
                                      const items = [...b.items];
                                      [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
                                      return { ...b, items };
                                    })
                                  );
                                }}
                                className="p-1 text-slate-400 hover:text-sap-primary disabled:opacity-25"
                                title="تحريك لأسفل"
                              >
                                <ChevronDown size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setBoards((prev) =>
                                    prev.map((b, bIdx) =>
                                      bIdx === safeBoardIdx
                                        ? {
                                            ...b,
                                            items: b.items.map((it, i) =>
                                              i === idx ? { ...it, isOffer: !it.isOffer } : it
                                            ),
                                          }
                                        : b
                                    )
                                  )
                                }
                                className={`p-1 rounded ${
                                  item.isOffer
                                    ? 'bg-red-600 text-white'
                                    : 'text-slate-400 hover:text-amber-500'
                                }`}
                                title="تحديد كعرض خاص"
                              >
                                <Zap size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setBoards((prev) =>
                                    prev.map((b, bIdx) => {
                                      if (bIdx !== safeBoardIdx) return b;
                                      const items = [...b.items];
                                      items.splice(idx + 1, 0, {
                                        ...item,
                                        id: crypto.randomUUID(),
                                      });
                                      return { ...b, items };
                                    })
                                  )
                                }
                                className="p-1 text-slate-400 hover:text-sap-primary"
                                title="تكرار"
                              >
                                <Copy size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setBoards((prev) =>
                                    prev.map((b, bIdx) =>
                                      bIdx === safeBoardIdx
                                        ? {
                                            ...b,
                                            items: b.items.filter((i) => i.id !== item.id),
                                          }
                                        : b
                                    )
                                  )
                                }
                                className="p-1 text-slate-400 hover:text-red-600"
                                title="حذف"
                              >
                                <Trash size={13} />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={item.label}
                              onChange={(e) =>
                                setBoards((prev) =>
                                  prev.map((b, bIdx) =>
                                    bIdx === safeBoardIdx
                                      ? {
                                          ...b,
                                          items: b.items.map((it, i) =>
                                            i === idx ? { ...it, label: e.target.value } : it
                                          ),
                                        }
                                      : b
                                  )
                                )
                              }
                              placeholder="اسم الصنف"
                              className="col-span-8 px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md outline-none focus:border-sap-primary"
                            />
                            <input
                              type="text"
                              value={item.price}
                              onChange={(e) =>
                                setBoards((prev) =>
                                  prev.map((b, bIdx) =>
                                    bIdx === safeBoardIdx
                                      ? {
                                          ...b,
                                          items: b.items.map((it, i) =>
                                            i === idx ? { ...it, price: e.target.value } : it
                                          ),
                                        }
                                      : b
                                  )
                                )
                              }
                              placeholder="السعر"
                              className="col-span-4 px-2.5 py-1.5 text-xs font-black text-left tabular-nums text-sap-primary dark:text-emerald-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md outline-none focus:border-sap-primary"
                            />
                            <input
                              type="text"
                              value={item.unit || ''}
                              onChange={(e) =>
                                setBoards((prev) =>
                                  prev.map((b, bIdx) =>
                                    bIdx === safeBoardIdx
                                      ? {
                                          ...b,
                                          items: b.items.map((it, i) =>
                                            i === idx ? { ...it, unit: e.target.value } : it
                                          ),
                                        }
                                      : b
                                  )
                                )
                              }
                              placeholder="الوحدة / الوزن"
                              className="col-span-5 px-2.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md outline-none focus:border-sap-primary"
                            />
                            <input
                              type="text"
                              value={item.originalPrice || ''}
                              onChange={(e) =>
                                setBoards((prev) =>
                                  prev.map((b, bIdx) =>
                                    bIdx === safeBoardIdx
                                      ? {
                                          ...b,
                                          items: b.items.map((it, i) =>
                                            i === idx
                                              ? { ...it, originalPrice: e.target.value }
                                              : it
                                          ),
                                        }
                                      : b
                                  )
                                )
                              }
                              placeholder="قبل الخصم"
                              className="col-span-4 px-2.5 py-1 text-[11px] font-semibold text-left tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md outline-none focus:border-sap-primary"
                            />
                            <input
                              type="text"
                              value={item.badgeText || ''}
                              onChange={(e) =>
                                setBoards((prev) =>
                                  prev.map((b, bIdx) =>
                                    bIdx === safeBoardIdx
                                      ? {
                                          ...b,
                                          items: b.items.map((it, i) =>
                                            i === idx ? { ...it, badgeText: e.target.value } : it
                                          ),
                                        }
                                      : b
                                  )
                                )
                              }
                              placeholder="شارة"
                              className="col-span-3 px-2 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md outline-none focus:border-sap-primary"
                            />
                          </div>

                          {themeId === 'brand_promo_poster' && (
                            <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBoardItem(currentBoard.id, item.id, {
                                      posterSection: 'top',
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    (item.posterSection || 'top') === 'top'
                                      ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900'
                                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  صف رئيسي
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBoardItem(currentBoard.id, item.id, {
                                      posterSection: 'bottom',
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    item.posterSection === 'bottom'
                                      ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900'
                                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  صف مميز (سفلي)
                                </button>
                              </div>

                              <div className="flex items-center gap-1">
                                <label
                                  title="رفع صورة للمنتج (اختياري)"
                                  className="px-2 py-0.5 rounded text-[10px] font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-500 cursor-pointer flex items-center gap-1"
                                >
                                  <ImageIcon size={10} />
                                  <span>{item.imageUrl ? 'تغيير الصورة' : 'إرفاق صورة'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      try {
                                        const dataUrl = await compressImageToDataUrl(file, 480);
                                        updateBoardItem(currentBoard.id, item.id, {
                                          imageUrl: dataUrl,
                                        });
                                      } catch {
                                        showToast('تعذر تحميل الصورة', 'error');
                                      } finally {
                                        e.target.value = '';
                                      }
                                    }}
                                  />
                                </label>
                                {item.imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateBoardItem(currentBoard.id, item.id, {
                                        imageUrl: undefined,
                                      })
                                    }
                                    title="إزالة صورة المنتج"
                                    className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                                  >
                                    حذف
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: DESIGN & TEMPLATES */}
            {activeTab === 'styling' && (
              <div className="space-y-6">
                {/* Templates Gallery with Visual Miniatures & Category Filter */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-slate-700 dark:text-slate-200">
                      قوالب الشاشات ({themesList.length})
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setStyles((prev) => ({
                          ...DEFAULT_STYLES,
                          aspectMode: prev.aspectMode,
                          currencySymbolType: prev.currencySymbolType,
                          currencySymbolImage: prev.currencySymbolImage,
                        }))
                      }
                      className="text-[11px] font-bold text-sap-primary dark:text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <RotateCcw size={11} />
                      <span>افتراضي</span>
                    </button>
                  </div>

                  {/* Template Category Filter Bar */}
                  <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    {(
                      [
                        { id: 'all', label: 'الكل' },
                        { id: 'tv_dark', label: 'تلفاز' },
                        { id: 'retail_promo', label: 'أسواق' },
                        { id: 'editorial', label: 'كلاسيك' },
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setThemeCategory(cat.id)}
                        className={`py-1.5 px-1 rounded-md text-[11px] font-bold whitespace-nowrap transition-colors ${
                          themeCategory === cat.id
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {themesList
                      .filter((t) => themeCategory === 'all' || t.category === themeCategory)
                      .map((t) => {
                        const active = themeId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => applyThemeWithRecommendedColors(t.id)}
                            className={`rounded-xl border overflow-hidden text-right transition-all group ${
                              active
                                ? 'border-sap-primary ring-2 ring-sap-primary/25 bg-sap-primary/5 dark:bg-sap-primary/15'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            {/* Visual Miniature Layout Preview */}
                            <div
                              className="h-18 p-2 flex flex-col gap-1.5 border-b border-black/5 relative overflow-hidden"
                              style={{ backgroundColor: t.previewBg }}
                            >
                              {t.previewLayout === 'poster' ? (
                                /* Framed Brand Poster Miniature */
                                <div
                                  className="flex-1 rounded-md border relative flex flex-col items-center justify-between p-1.5"
                                  style={{ borderColor: t.previewHeader }}
                                >
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[6px] font-black text-white -mt-2.5"
                                    style={{ backgroundColor: t.previewHeader }}
                                  >
                                    عروض
                                  </span>
                                  <span
                                    className="w-10 h-1.5 rounded-full"
                                    style={{ backgroundColor: t.previewAccent }}
                                  />
                                  <div className="grid grid-cols-3 gap-1 w-full">
                                    {[0, 1, 2].map((idx) => (
                                      <div
                                        key={idx}
                                        className="h-4 rounded-[3px] bg-white border border-black/15 flex flex-col overflow-hidden"
                                      >
                                        <span
                                          className="h-1.5 w-full"
                                          style={{ backgroundColor: t.previewHeader }}
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : t.previewLayout === 'framed' ? (
                                /* Double-Framed Editorial / Luxury Miniature */
                                <div
                                  className="flex-1 rounded-md border relative flex flex-col justify-between p-1.5"
                                  style={{ borderColor: `${t.previewAccent}90` }}
                                >
                                  <div className="flex flex-col items-center gap-0.5">
                                    <span
                                      className="w-12 h-1.5 rounded-full"
                                      style={{ backgroundColor: t.previewHeader }}
                                    />
                                    <span
                                      className="w-6 h-[1.5px] rounded-full opacity-70"
                                      style={{ backgroundColor: t.previewAccent }}
                                    />
                                  </div>
                                  <div className="flex flex-col gap-1">
                                    {[0, 1].map((idx) => (
                                      <div
                                        key={idx}
                                        className="flex items-center justify-between border-b pb-0.5"
                                        style={{ borderColor: `${t.previewAccent}30` }}
                                      >
                                        <span
                                          className="w-10 h-1 rounded-full opacity-50"
                                          style={{ backgroundColor: t.isDark ? '#fff' : '#0f172a' }}
                                        />
                                        <span
                                          className="w-4 h-1.5 rounded-sm"
                                          style={{ backgroundColor: t.previewAccent }}
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {/* Mini Header Bar */}
                                  <div
                                    className="h-3 rounded-sm w-full flex items-center justify-between px-1.5"
                                    style={{ backgroundColor: t.previewHeader }}
                                  >
                                    <span className="w-8 h-1 rounded-full bg-white/85" />
                                    <span className="w-2 h-2 rounded-full bg-white/75" />
                                  </div>

                                  {/* Mini Body Preview */}
                                  {t.previewLayout === 'grid' ? (
                                    <div className="grid grid-cols-2 gap-1 flex-1">
                                      {[0, 1].map((idx) => (
                                        <div
                                          key={idx}
                                          className="rounded-sm p-1 flex flex-col justify-between border border-black/5"
                                          style={{ backgroundColor: t.previewCardBg }}
                                        >
                                          <span
                                            className="w-7 h-1 rounded-full opacity-40"
                                            style={{ backgroundColor: t.isDark ? '#fff' : '#0f172a' }}
                                          />
                                          <span
                                            className="w-4 h-1.5 rounded-sm self-end"
                                            style={{ backgroundColor: t.previewAccent }}
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="flex flex-col gap-1 flex-1">
                                      {[0, 1].map((idx) => (
                                        <div
                                          key={idx}
                                          className="flex-1 rounded-sm px-1.5 flex items-center justify-between border border-black/5"
                                          style={{
                                            backgroundColor:
                                              t.previewLayout === 'ledger' && idx === 1
                                                ? 'transparent'
                                                : t.previewCardBg,
                                          }}
                                        >
                                          <span
                                            className="w-10 h-1 rounded-full opacity-45"
                                            style={{ backgroundColor: t.isDark ? '#fff' : '#0f172a' }}
                                          />
                                          <span
                                            className="w-4 h-1.5 rounded-sm"
                                            style={{ backgroundColor: t.previewAccent }}
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>

                            {/* Template Title & Subtitle */}
                            <div className="p-2 flex items-center gap-2">
                              <div
                                className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border border-black/5"
                                style={{ backgroundColor: t.previewBg, color: t.previewAccent }}
                              >
                                <t.icon size={13} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-black truncate leading-tight">
                                  {t.name}
                                </div>
                                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {t.subtitle}
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Columns & A4 Split */}
                <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
                    تخطيط الشبكة والأعمدة
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[1, 2, 3].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setStyles((prev) => ({ ...prev, columns: col }))}
                        className={`py-2 rounded-lg border text-xs font-bold tabular-nums transition-colors ${
                          (styles.columns || 1) === col
                            ? 'bg-slate-900 dark:bg-sap-primary text-white border-transparent'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {col} {col === 1 ? 'عمود' : 'أعمدة'}
                      </button>
                    ))}
                  </div>

                  {aspectMode === 'a4_landscape' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setBoardsPerPage(1)}
                        className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 ${
                          boardsPerPage === 1
                            ? 'bg-slate-900 dark:bg-sap-primary text-white border-transparent'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Monitor size={14} />
                        <span>لوحة بالصفحة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBoardsPerPage(2)}
                        className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 ${
                          boardsPerPage === 2
                            ? 'bg-slate-900 dark:bg-sap-primary text-white border-transparent'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <LayoutGrid size={14} />
                        <span>لوحتان (أ + ب)</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Color Presets */}
                <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
                    سمات الألوان السريعة
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {colorPresets.map((preset, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setStyles((prev) => ({ ...prev, ...preset.colors }))}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-sap-primary text-[11px] font-bold transition-colors"
                      >
                        <span className="flex w-4 h-4 rounded overflow-hidden border border-black/10 shrink-0">
                          <span
                            className="flex-1 h-full"
                            style={{ backgroundColor: preset.colors.backgroundColor }}
                          />
                          <span
                            className="flex-1 h-full"
                            style={{ backgroundColor: preset.colors.primaryColor }}
                          />
                        </span>
                        <span>{preset.name}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAdvancedColors((v) => !v)}
                    className="w-full py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-between"
                  >
                    <span>تخصيص الألوان يدوياً</span>
                    <ChevronDown
                      size={14}
                      className={`transition-transform ${showAdvancedColors ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {showAdvancedColors && (
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: 'الخلفية', key: 'backgroundColor' },
                        { label: 'الإطار', key: 'borderColor' },
                        { label: 'النصوص', key: 'textColor' },
                        { label: 'الأساسي', key: 'primaryColor' },
                        { label: 'الأسعار', key: 'priceColor' },
                        { label: 'الثانوي', key: 'secondaryColor' },
                      ].map((color) => (
                        <div
                          key={color.key}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between gap-2"
                        >
                          <span className="text-[11px] font-bold">{color.label}</span>
                          <input
                            type="color"
                            value={(styles as any)[color.key] || '#000000'}
                            onChange={(e) =>
                              setStyles({ ...styles, [color.key]: e.target.value })
                            }
                            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Typography Sliders */}
                <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
                    أحجام الخطوط والهوامش
                  </label>
                  {[
                    { label: 'حجم العنوان', key: 'titleFontSize', min: 20, max: 100 },
                    { label: 'اسم الصنف', key: 'itemFontSize', min: 12, max: 52 },
                    { label: 'حجم السعر', key: 'priceFontSize', min: 18, max: 110 },
                    { label: 'رمز العملة', key: 'currencyFontSize', min: 10, max: 60 },
                    { label: 'الهامش الداخلي', key: 'padding', min: 12, max: 64 },
                  ].map((font) => (
                    <div key={font.key} className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold">
                        <span className="text-slate-600 dark:text-slate-300">{font.label}</span>
                        <span className="tabular-nums text-sap-primary dark:text-emerald-400">
                          {Number((styles as any)[font.key] || 0)}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={font.min}
                        max={font.max}
                        value={Number((styles as any)[font.key] || font.min)}
                        onChange={(e) =>
                          setStyles({ ...styles, [font.key]: Number(e.target.value) })
                        }
                        className="w-full accent-sap-primary h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: DISPLAY, SIGNAGE, LOGO & CURRENCY */}
            {activeTab === 'display' && (
              <div className="space-y-5">
                {/* TV / Digital Signage Controls */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-black">
                    <Tv size={15} className="text-sap-primary" />
                    <span>إعدادات البث والعرض المباشر</span>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] font-bold mb-1">
                      <span>مدة عرض كل شاشة (تبديل تلقائي)</span>
                      <span className="tabular-nums text-sap-primary dark:text-emerald-400">
                        {styles.slideDurationSec || 10} ثانية
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={60}
                      step={2}
                      value={styles.slideDurationSec || 10}
                      onChange={(e) =>
                        setStyles((prev) => ({
                          ...prev,
                          slideDurationSec: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-sap-primary h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                    />
                  </div>

                  <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Clock size={14} className="text-slate-400" />
                      <span>إظهار الساعة الحية على الشاشة</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={styles.showClock !== false}
                      onChange={(e) =>
                        setStyles((prev) => ({ ...prev, showClock: e.target.checked }))
                      }
                      className="rounded accent-sap-primary"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
                      <span>توضيح شمول الأسعار لضريبة القيمة المضافة (15%)</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={styles.showBoardFooter !== false}
                      onChange={(e) =>
                        setStyles((prev) => ({
                          ...prev,
                          showBoardFooter: e.target.checked,
                        }))
                      }
                      className="rounded accent-sap-primary"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Megaphone size={14} className="text-slate-400" />
                      <span>إظهار شريط الإعلانات السفلي</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(styles.showTicker)}
                      onChange={(e) =>
                        setStyles((prev) => ({ ...prev, showTicker: e.target.checked }))
                      }
                      className="rounded accent-sap-primary"
                    />
                  </label>

                  {styles.showTicker && (
                    <textarea
                      rows={2}
                      value={styles.tickerText || ''}
                      onChange={(e) =>
                        setStyles((prev) => ({ ...prev, tickerText: e.target.value }))
                      }
                      placeholder="نص الشريط الإعلاني..."
                      className="w-full p-2.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-sap-primary"
                    />
                  )}

                  <button
                    type="button"
                    onClick={enterPresentation}
                    className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-2 transition-colors"
                  >
                    <Play size={14} fill="currentColor" />
                    <span>تشغيل وضع الشاشة الكاملة الآن</span>
                  </button>
                </div>

                {/* Store Logo */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black">شعار المتجر</span>
                    <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showLogo}
                        onChange={(e) => setShowLogo(e.target.checked)}
                        className="rounded accent-sap-primary"
                      />
                      <span>إظهار</span>
                    </label>
                  </div>

                  {showLogo && (
                    <div className="flex items-center gap-3">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt="شعار المتجر"
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 object-contain rounded-lg border border-slate-200 dark:border-slate-600 bg-white p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-400 shrink-0">
                          <Upload size={18} />
                        </div>
                      )}
                      <div className="flex-1 flex flex-col gap-1.5">
                        <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-bold text-center hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors">
                          رفع شعار المتجر
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const compressed = await compressImageToDataUrl(file, 360);
                                setLogoUrl(compressed);
                              } catch {
                                showToast('تعذر قراءة ملف الصورة', 'error');
                              }
                            }}
                          />
                        </label>
                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => setLogoUrl(null)}
                            className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline text-right"
                          >
                            إزالة الشعار
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Currency Symbol */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                  <label className="text-xs font-black block">رمز العملة</label>
                  <select
                    value={styles.currencySymbolType || 'icon'}
                    onChange={(e) =>
                      setStyles({ ...styles, currencySymbolType: e.target.value as any })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold outline-none"
                  >
                    <option value="icon">رمز الريال الجديد (أيقونة)</option>
                    <option value="text">نص (ر.س)</option>
                    <option value="custom_image">صورة مخصصة</option>
                  </select>

                  {styles.currencySymbolType === 'custom_image' && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      {styles.currencySymbolImage && (
                        <img
                          src={styles.currencySymbolImage}
                          alt="رمز العملة"
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 object-contain border border-slate-200 rounded bg-white p-1"
                        />
                      )}
                      <label className="cursor-pointer px-3 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-xs font-bold">
                        رفع صورة الرمز
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const compressed = await compressImageToDataUrl(file, 160);
                              setStyles({ ...styles, currencySymbolImage: compressed });
                            } catch {
                              showToast('تعذر تحميل الصورة', 'error');
                            }
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* WORKSTATION CANVAS */}
        <main className="flex-1 flex flex-col overflow-hidden relative no-print min-w-0">
          <div
            ref={canvasViewportRef}
            onClick={() => setShowBoardFloatingBar(false)}
            className="flex-1 overflow-auto p-6 pt-14 md:p-10 md:pt-14 flex justify-center items-start custom-scrollbar relative bg-slate-100 dark:bg-slate-950"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148,163,184,0.35) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          >
            <div
              style={{
                width: `${(currentAspect.width * previewZoom) / 100}px`,
                height: `${(currentAspect.height * previewZoom) / 100}px`,
              }}
              className="relative shrink-0"
            >
              {/* Floating Compact Top Bar on Board Click (Export to Image & Quick Actions) */}
              {showBoardFloatingBar && currentBoard && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute -top-12 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl rounded-full flex items-center gap-1 px-2 py-1 border border-slate-200 dark:border-slate-700 animate-in fade-in slide-in-from-bottom-1 duration-150 ${
                    effectiveBoardsPerPage === 2 && secondBoard
                      ? safeBoardIdx === pairStartIdx
                        ? 'right-1/4 translate-x-1/2'
                        : 'left-1/4 -translate-x-1/2'
                      : 'left-1/2 -translate-x-1/2'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setDownloadDialog({
                        isOpen: true,
                        fileName: currentBoard.title || projectName || 'قائمة-الاصناف',
                        targetId: `board-preview-${currentBoard.id}`,
                      })
                    }
                    className="px-2.5 py-1 rounded-full bg-sap-primary hover:bg-sap-primary-hover text-white text-[11px] font-black flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    title="تصدير هذه الشاشة إلى صورة PNG"
                  >
                    <Download size={13} />
                    <span>التصدير إلى صورة</span>
                  </button>

                  {effectiveBoardsPerPage === 2 && secondBoard && (
                    <button
                      type="button"
                      onClick={() =>
                        setDownloadDialog({
                          isOpen: true,
                          fileName: projectName || 'شاشات-الاسعار',
                          targetId: 'board-preview-container',
                        })
                      }
                      className="px-2 py-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold whitespace-nowrap transition-colors"
                      title="تصدير الصفحة كاملة (الشاشتين) كصورة"
                    >
                      الشاشتين
                    </button>
                  )}

                  <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />

                  <button
                    type="button"
                    onClick={duplicateCurrentBoard}
                    className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full transition-colors"
                    title="تكرار الشاشة"
                  >
                    <Copy size={14} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProductIds(new Set());
                      setShowProductPicker(true);
                    }}
                    className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full transition-colors"
                    title="إضافة أصناف للشاشة"
                  >
                    <Plus size={14} />
                  </button>

                  <button
                    type="button"
                    onClick={enterPresentation}
                    className="p-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-600 rounded-full transition-colors"
                    title="عرض مباشر"
                  >
                    <Play size={14} />
                  </button>

                  {boards.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteBoard(safeBoardIdx)}
                      className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 rounded-full transition-colors"
                      title="حذف الشاشة"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              )}

              <div
                style={{
                  transform: `scale(${previewZoom / 100})`,
                  transformOrigin: 'top right',
                  width: `${currentAspect.width}px`,
                  height: `${currentAspect.height}px`,
                }}
              >
                <div
                  id="board-preview-container"
                  className="bg-white shadow-[0_28px_80px_rgba(0,0,0,0.22)] relative border border-slate-300/70"
                  style={{
                    width: currentAspect.cssWidth,
                    height: currentAspect.cssHeight,
                    display: 'grid',
                    gridTemplateColumns:
                      effectiveBoardsPerPage === 2 && secondBoard ? '1fr 1fr' : '1fr',
                    gridTemplateRows: '1fr',
                    boxSizing: 'border-box',
                  }}
                >
                  {/* Primary Board */}
                  <div
                    className={`w-full h-full relative cursor-pointer ${
                      showBoardFloatingBar && safeBoardIdx === pairStartIdx
                        ? 'ring-4 ring-sap-primary ring-inset'
                        : safeBoardIdx === pairStartIdx && effectiveBoardsPerPage === 2
                        ? 'ring-4 ring-sap-primary ring-inset'
                        : ''
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveBoardIdx(pairStartIdx);
                      setShowBoardFloatingBar(true);
                    }}
                  >
                    <div id={`board-preview-${firstBoard.id}`} className="w-full h-full bg-white">
                      {renderBoardContent({
                        board: firstBoard,
                        s: styles,
                        isSmall: effectiveBoardsPerPage === 2 && Boolean(secondBoard),
                        editable: true,
                      })}
                    </div>
                  </div>

                  {/* Secondary Board (A4 Dual Mode) */}
                  {effectiveBoardsPerPage === 2 && secondBoard && (
                    <div
                      className={`w-full h-full relative cursor-pointer border-r-2 border-dashed border-slate-300 ${
                        safeBoardIdx === pairStartIdx + 1
                          ? 'ring-4 ring-sap-primary ring-inset'
                          : ''
                      }`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveBoardIdx(pairStartIdx + 1);
                        setShowBoardFloatingBar(true);
                      }}
                    >
                      <div
                        id={`board-preview-${secondBoard.id}`}
                        className="w-full h-full bg-white"
                      >
                        {renderBoardContent({
                          board: secondBoard,
                          s: styles,
                          isSmall: true,
                          editable: true,
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Board Switcher Bar */}
          <div className="bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar py-0.5">
              {boards.map((b, idx) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setActiveBoardIdx(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    safeBoardIdx === idx
                      ? 'bg-sap-primary text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className="tabular-nums opacity-75">{idx + 1}.</span>
                  <span className="max-w-[140px] truncate">{b.title}</span>
                  <span className="text-[10px] tabular-nums opacity-75">({b.items.length})</span>
                </button>
              ))}
              <button
                type="button"
                onClick={addNewBoard}
                className="px-2.5 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-500 dark:text-slate-400 hover:border-sap-primary hover:text-sap-primary flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus size={13} />
                <span>شاشة</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedProductIds(new Set());
                setShowProductPicker(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-sap-secondary text-white text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity"
            >
              <Plus size={14} />
              <span>إضافة أصناف</span>
            </button>
          </div>
        </main>
      </div>

      {/* LIVE DIGITAL SIGNAGE PRESENTATION OVERLAY */}
      {isPresenting && (
        <div
          ref={presentationRef}
          onMouseMove={wakeHud}
          onClick={wakeHud}
          className="fixed inset-0 z-[2000] bg-black flex items-center justify-center overflow-hidden select-none"
        >
          {activeSlides[presentSlideIdx] && (
            <div
              style={{
                width: `${currentAspect.width}px`,
                height: `${currentAspect.height}px`,
                transform: `scale(${presentScale})`,
                transformOrigin: 'center center',
              }}
              className="shrink-0 shadow-2xl"
            >
              {renderBoardContent({
                board: activeSlides[presentSlideIdx],
                s: styles,
                editable: false,
              })}
            </div>
          )}

          {/* Auto-hiding Presentation Control HUD */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900/90 backdrop-blur-md text-white border border-white/15 rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-2xl transition-opacity duration-300 ${
              hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setPresentSlideIdx(
                  (p) => (p - 1 + activeSlides.length) % activeSlides.length
                )
              }
              disabled={activeSlides.length <= 1}
              className="p-2 rounded-lg hover:bg-white/10 disabled:opacity-30"
              title="الشاشة السابقة"
            >
              <ChevronRight size={18} />
            </button>

            <button
              type="button"
              onClick={() => setIsSlidePlaying((p) => !p)}
              disabled={activeSlides.length <= 1}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-black flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              {isSlidePlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>{isSlidePlaying ? 'إيقاف مؤقت' : 'تشغيل تلقائي'}</span>
            </button>

            <button
              type="button"
              onClick={() => setPresentSlideIdx((p) => (p + 1) % activeSlides.length)}
              disabled={activeSlides.length <= 1}
              className="p-2 rounded-lg hover:bg-white/10 disabled:opacity-30"
              title="الشاشة التالية"
            >
              <ChevronLeft size={18} />
            </button>

            <span className="text-xs font-bold tabular-nums px-2 text-slate-300">
              {presentSlideIdx + 1} / {activeSlides.length}
            </span>

            <div className="w-px h-5 bg-white/15" />

            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  document.exitFullscreen().catch(() => {});
                } else {
                  presentationRef.current?.requestFullscreen?.().catch(() => {});
                }
              }}
              className="p-2 rounded-lg hover:bg-white/10"
              title="ملء الشاشة"
            >
              <Maximize2 size={16} />
            </button>

            <button
              type="button"
              onClick={exitPresentation}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-red-600 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Minimize2 size={14} />
              <span>إنهاء العرض</span>
            </button>
          </div>
        </div>
      )}

      {/* ARCHIVE MODAL */}
      {showArchiveModal && (
        <div className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] border border-slate-200 dark:border-slate-700">
            <div className="px-5 py-4 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center gap-3">
              <h3 className="font-black text-base flex items-center gap-2">
                <Layers size={18} className="text-sap-primary" />
                <span>أرشيف مشاريع الشاشات</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowArchiveModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
              <div className="relative flex-1">
                <Search
                  size={16}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={archiveSearch}
                  onChange={(e) => setArchiveSearch(e.target.value)}
                  placeholder="بحث في المشاريع المحفوظة..."
                  className="w-full pr-9 pl-3 py-2 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-sap-primary"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  createNew();
                  setShowArchiveModal(false);
                }}
                className="px-3.5 py-2 rounded-lg bg-sap-primary text-white text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <FilePlus size={14} />
                <span>مشروع جديد</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
              {filteredProjects.length === 0 ? (
                <div className="py-16 text-center space-y-2 text-slate-400">
                  <FolderOpen size={40} className="mx-auto opacity-50" />
                  <p className="text-sm font-bold">لا توجد مشاريع مطابقة</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredProjects.map((pj) => {
                    const totalItems = (pj.boards || []).reduce(
                      (acc, b) => acc + (b.items?.length || 0),
                      0
                    );
                    const pjAspect =
                      ASPECT_DIMENSIONS[pj.styles?.aspectMode || 'a4_landscape']?.label ||
                      'A4';
                    return (
                      <div
                        key={pj.id}
                        onClick={() => {
                          loadProject(pj);
                          setShowArchiveModal(false);
                        }}
                        className={`p-4 rounded-xl border cursor-pointer flex flex-col justify-between gap-3 transition-colors ${
                          activeProjectId === pj.id
                            ? 'border-sap-primary bg-sap-primary/5 dark:bg-sap-primary/15'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-sap-primary/60'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-black text-sm">{pj.name}</div>
                            {activeProjectId === pj.id && (
                              <span className="text-[10px] font-black text-sap-primary dark:text-emerald-400 shrink-0">
                                نشط
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-1.5 tabular-nums">
                            <span className="flex items-center gap-1">
                              <Calendar size={12} />
                              {new Date(pj.date).toLocaleDateString('ar-SA')}
                            </span>
                            <span>·</span>
                            <span>{pj.boards?.length || 1} شاشات</span>
                            <span>·</span>
                            <span>{totalItems} صنف</span>
                          </div>
                          <div className="text-[10px] font-bold text-slate-400 mt-1">
                            {pjAspect}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={(e) => handleDuplicateProject(e, pj)}
                            className="flex-1 py-1.5 rounded-md bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Copy size={12} />
                            <span>نسخ</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDialog({
                                isOpen: true,
                                title: 'حذف المشروع',
                                message: `هل أنت متأكد من حذف "${pj.name}" نهائياً؟`,
                                onConfirm: async () => {
                                  await db.priceGroups.delete(pj.id);
                                  fetchData();
                                  if (activeProjectId === pj.id) {
                                    createNew();
                                  }
                                  setConfirmDialog(null);
                                  showToast('تم حذف المشروع');
                                },
                              });
                            }}
                            className="flex-1 py-1.5 rounded-md bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Trash2 size={12} />
                            <span>حذف</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* UPGRADED MULTI-SELECT & CATEGORY PRODUCT PICKER MODAL */}
      {showProductPicker && (
        <div className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] border border-slate-200 dark:border-slate-700">
            <div className="px-5 py-4 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
              <h3 className="font-black text-base flex items-center gap-2">
                <Boxes size={18} className="text-sap-primary" />
                <span>استيراد أصناف إلى "{currentBoard?.title}"</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowProductPicker(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="ابحث باسم المنتج أو الكود..."
                    className="w-full pr-9 pl-3 py-2 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-sap-primary"
                    autoFocus
                  />
                </div>
                {categories.length > 0 && (
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                  >
                    <option value="ALL">كل الأقسام ({products.length})</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const allVisibleIds = new Set(filteredProducts.map((p) => p.id));
                      setSelectedProductIds(allVisibleIds);
                    }}
                    className="text-[11px] font-bold text-sap-primary dark:text-emerald-400 hover:underline"
                  >
                    تحديد الكل ({filteredProducts.length})
                  </button>
                  {selectedProductIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedProductIds(new Set())}
                      className="text-[11px] font-bold text-slate-400 hover:underline"
                    >
                      إلغاء التحديد
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    addManualItem();
                    setShowProductPicker(false);
                  }}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-md border border-dashed border-sap-primary text-sap-primary dark:text-emerald-400 hover:bg-sap-primary/5 flex items-center gap-1"
                >
                  <Plus size={12} />
                  <span>إضافة صنف يدوي</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-2">
              {filteredProducts.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-slate-400">
                  لا توجد منتجات مطابقة لبحثك
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const checked = selectedProductIds.has(p.id);
                  const unitName = p.unitId ? unitMap.get(p.unitId) : '';
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setSelectedProductIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(p.id)) next.delete(p.id);
                          else next.add(p.id);
                          return next;
                        });
                      }}
                      className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                        checked
                          ? 'border-sap-primary bg-sap-primary/5 dark:bg-sap-primary/15'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {checked ? (
                          <CheckSquare size={18} className="text-sap-primary shrink-0" />
                        ) : (
                          <Square size={18} className="text-slate-300 dark:text-slate-600 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-xs sm:text-sm truncate">{p.name}</div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-2 tabular-nums">
                            <span>{p.code}</span>
                            {unitName && <span>· {unitName}</span>}
                            {p.category && <span>· {p.category}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-black text-sm tabular-nums text-sap-primary dark:text-emerald-400">
                          {p.price || '0.00'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addProductsToBoard([p]);
                          }}
                          className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-700 hover:bg-sap-primary hover:text-white text-[11px] font-bold transition-colors"
                        >
                          إضافة سريعة
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                تم تحديد {selectedProductIds.size} منتج
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowProductPicker(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-600 text-xs font-bold"
                >
                  إغلاق
                </button>
                <button
                  type="button"
                  disabled={selectedProductIds.size === 0}
                  onClick={() =>
                    addProductsToBoard(
                      products.filter((p) => selectedProductIds.has(p.id))
                    )
                  }
                  className="px-4 py-2 rounded-lg bg-sap-primary text-white text-xs font-black disabled:opacity-40 tabular-nums"
                >
                  إضافة المحدد ({selectedProductIds.size})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG */}
      {confirmDialog?.isOpen && (
        <div className="fixed inset-0 z-[1300] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 bg-red-50 dark:bg-red-950/40 text-red-600 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={22} />
              </div>
              <h3 className="font-black text-base">{confirmDialog.title || 'تأكيد الحذف'}</h3>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {confirmDialog.message}
              </p>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="flex-1 py-2 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg font-bold text-xs"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-black text-xs"
              >
                تأكيد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DOWNLOAD IMAGE DIALOG */}
      {downloadDialog?.isOpen && (
        <div className="fixed inset-0 z-[1300] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 bg-sap-primary/10 text-sap-primary rounded-full flex items-center justify-center mx-auto">
                <Download size={22} />
              </div>
              <h3 className="font-black text-base">تصدير الشاشة كصورة PNG</h3>
              <input
                type="text"
                value={downloadDialog.fileName}
                onChange={(e) =>
                  setDownloadDialog({ ...downloadDialog, fileName: e.target.value })
                }
                className="w-full px-3 py-2.5 text-center text-sm font-black bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-sap-primary outline-none"
                autoFocus
              />
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex gap-2">
              <button
                type="button"
                onClick={() => setDownloadDialog(null)}
                className="flex-1 py-2 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg font-bold text-xs"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  executeSaveAsImage(downloadDialog.fileName, downloadDialog.targetId);
                  setDownloadDialog(null);
                }}
                className="flex-1 py-2 bg-sap-primary text-white rounded-lg font-black text-xs"
              >
                تنزيل الصورة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAVE PROJECT DIALOG */}
      {saveProjectDialog?.isOpen && (
        <div className="fixed inset-0 z-[1300] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 bg-sap-primary/10 text-sap-primary rounded-full flex items-center justify-center mx-auto">
                <Save size={22} />
              </div>
              <h3 className="font-black text-base">حفظ مشروع الشاشات</h3>
              <input
                type="text"
                value={saveProjectDialog.projectName}
                onChange={(e) =>
                  setSaveProjectDialog({
                    ...saveProjectDialog,
                    projectName: e.target.value,
                  })
                }
                placeholder="اسم المشروع..."
                className="w-full px-3 py-2.5 text-center text-sm font-black bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-sap-primary outline-none"
                autoFocus
              />
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex gap-2">
              <button
                type="button"
                onClick={() => setSaveProjectDialog(null)}
                className="flex-1 py-2 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg font-bold text-xs"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  executeSave(saveProjectDialog.projectName);
                  setSaveProjectDialog(null);
                }}
                className="flex-1 py-2 bg-sap-primary text-white rounded-lg font-black text-xs"
              >
                حفظ المشروع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
