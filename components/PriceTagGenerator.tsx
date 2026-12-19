
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Product, Unit, SavedTagList, SelectedTag, TagStyles, TagStyleOverrides, TagTemplate } from '../types';
import { db } from '../services/supabase';
import { useSystemSettings } from './SystemSettingsContext';
import { 
  Printer, Plus, Trash2, Search, RefreshCw, 
  ZoomIn, ZoomOut, Image as ImageIcon, X, Save, FolderOpen, Loader2,
  Monitor, Paintbrush, AlignCenter, AlignRight, AlignLeft,
  MousePointer2, AppWindow, Type as TypeIcon, Hash, Receipt, LayoutGrid, Clock, FilePlus, SlidersHorizontal, Palette, Frame, Layers, ChevronDown, ChevronUp, Settings, Eye,
  ScanLine, Tag as TagIcon, Zap, CheckCircle2, LayoutTemplate, Columns, Rows, Barcode as BarcodeIcon, Copy, CopyPlus, Pencil, Check
} from 'lucide-react';

const SaudiRiyalIcon = ({ className, style, color }: { className?: string, style?: React.CSSProperties, color?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke={color || "currentColor"} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} xmlns="http://www.w3.org/2000/svg">
    <path d="M16 3v18" />
    <path d="M8 3v14c0 2.5-2 4-4 4" />
    <path d="M3 10h18" />
    <path d="M3 14h18" />
  </svg>
);

const Toast = ({ message, type, onClose }: { message: string, type: 'success' | 'error' | 'info' | 'warning', onClose: () => void }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const bgColors = {
    success: 'bg-emerald-500',
    error: 'bg-red-500',
    info: 'bg-blue-500',
    warning: 'bg-amber-500'
  };

  const icons = {
    success: <CheckCircle2 size={18} />,
    error: <X size={18} />,
    info: <Zap size={18} />,
    warning: <Zap size={18} />
  };

  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg shadow-black/5 text-white ${bgColors[type]} transition-all animate-in slide-in-from-bottom-5 fade-in duration-300 min-w-[300px] justify-between`}>
      <div className="flex items-center gap-3">
          {icons[type]}
          <span className="text-sm font-bold">{message}</span>
      </div>
      <button onClick={onClose} className="hover:bg-white/20 p-1 rounded-full transition-colors"><X size={14} /></button>
    </div>
  );
};

interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface PriceTagGeneratorProps {
  products: Product[];
  setProducts?: React.Dispatch<React.SetStateAction<Product[]>>;
  units: Unit[];
  initialTagList?: SavedTagList | null;
  clearInitialTagList?: () => void;
}

const generateId = () => {
  return typeof crypto !== 'undefined' && crypto.randomUUID 
    ? crypto.randomUUID() 
    : Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
};

export const PriceTagGenerator: React.FC<PriceTagGeneratorProps> = ({
  products,
  setProducts,
  units,
  initialTagList,
  clearInitialTagList,
}) => {
  const { settings } = useSystemSettings();
  const [selectedTags, setSelectedTags] = useState<SelectedTag[]>([]);
  const [activeTagIds, setActiveTagIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [autoSyncProductPrice, setAutoSyncProductPrice] = useState(true);
  const [priceSyncStatus, setPriceSyncStatus] = useState<string | null>(null);
  const priceSyncTimerRef = useRef<number | null>(null);

  const addToast = (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    const id = generateId();
    setToasts(prev => [...prev, { id, message, type }]);
  };
  const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));
  const [listName, setListName] = useState('مشروع ملصقات جديد');
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [savedLists, setSavedLists] = useState<SavedTagList[]>([]);
  const [isLoadingLists, setIsLoadingLists] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [showSavedLists, setShowSavedLists] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [hasStarted, setHasStarted] = useState(false);
  const [pickerSelectedIndex, setPickerSelectedIndex] = useState(0);
  const [confirmDialog, setConfirmDialog] = useState<{isOpen: boolean, message: string, onConfirm: () => void} | null>(null);

  const [isMultipleAdd, setIsMultipleAdd] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'general' | 'item'>('general');

  // Clone project (Save As / New copy from existing) modal state
  const [cloneProjectModal, setCloneProjectModal] = useState<{
    isOpen: boolean;
    sourceList: SavedTagList | null; // null = current open project
    newName: string;
    openAfterCreate: boolean;
  } | null>(null);
  const [isCloningProject, setIsCloningProject] = useState(false);

  // Direct on-label inline editing state
  const [inlineEdit, setInlineEdit] = useState<{
    tagId: string;
    field: 'name' | 'price' | 'cartonPrice' | 'originalPrice' | 'unitName';
  } | null>(null);
  const [quickEditTagId, setQuickEditTagId] = useState<string | null>(null);
  const tagElementRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Accordion State
  const [openSections, setOpenSections] = useState({
      templates: true,
      pageSetup: true,
      itemProps: true,
      typography: false,
      offsets: false,
      visibility: false
  });

  const toggleSection = (section: keyof typeof openSections) => {
      setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const logoInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLTextAreaElement>(null);
  
  // DEFAULT STYLES: 16 Labels per page (105mm x 37mm) with 0 margins
  const [globalStyles, setGlobalStyles] = useState<TagStyles>({
    nameFontSize: 14,
    priceFontSize: 28,
    unitFontSize: 12,
    cartonPriceFontSize: 10,
    pieceFontSize: 6,
    codeFontSize: 12,
    dateFontSize: 12,
    nameColor: '#000000',
    priceColor: '#DC2626', 
    unitColor: '#6B7280',
    currencyColor: '#000000',
    originalPriceColor: '#EF4444',
    previewZoom: 100, 
    showLogo: true,
    logoUrl: null,
    logoSize: 30, // Adjusted slightly for smaller height
    topMargin: 0, // mm
    bottomMargin: 0, // mm
    leftMargin: 0, // mm
    rightMargin: 0, // mm
    tagHeight: 37, // mm (Fits 8 rows exactly on A4 approx 297mm)
    showBorder: true,
    showUnit: true,
    showOriginalPrice: false,
    template: 'classic_vertical',
    backgroundColor: '#ffffff',
    nameBackgroundColor: '#ffffff',
    currencySymbolType: settings.currencySymbolType || 'icon',
    currencySymbolImage: settings.currencySymbolImage || null,
    currencySymbolSize: 14,
    currencySymbolPosition: 'after',
    currencySymbolMargin: 4,
    nameOffsetX: 0,
    nameOffsetY: 0,
    priceOffsetX: 0,
    priceOffsetY: 0,
    cartonPriceOffsetX: 0,
    cartonPriceOffsetY: 0,
    logoOffsetX: 0,
    logoOffsetY: 0,
  });

  useEffect(() => {
      setGlobalStyles(prev => ({
          ...prev,
          currencySymbolType: settings.currencySymbolType || prev.currencySymbolType,
          currencySymbolImage: settings.currencySymbolImage || prev.currencySymbolImage,
      }));
  }, [settings.currencySymbolType, settings.currencySymbolImage]);

  const templatesList = [
    { id: 'classic_vertical', name: 'كلاسيك عمودي', icon: Rows, desc: 'الاسم أعلى والسعر أسفل' },
    { id: 'side_horizontal', name: 'أفقي (السوبرماركت)', icon: Columns, desc: 'السعر يسار والاسم يمين' },
    { id: 'industrial_grid', name: 'صناعي (مُخطط)', icon: LayoutGrid, desc: 'حدود قوية وتصميم صلب' },
    { id: 'big_impact', name: 'السعر الكبير', icon: Zap, desc: 'التركيز الكامل على السعر' },
    { id: 'discount_red', name: 'تخفيضات', icon: TagIcon, desc: 'إطار أحمر للسعر السابق' },
    { id: 'yellow_shelf_label', name: 'ملصق الرف (أصفر)', icon: LayoutTemplate, desc: 'تصميم الرف القياسي' },
  ];

  useEffect(() => { fetchSavedLists(); }, []);
  useEffect(() => {
    if (inlineEdit && !activeTagIds.includes(inlineEdit.tagId)) {
      setInlineEdit(null);
    }
    if (quickEditTagId && !activeTagIds.includes(quickEditTagId)) {
      setQuickEditTagId(null);
    }
  }, [activeTagIds, inlineEdit, quickEditTagId]);
  useEffect(() => { setPickerSelectedIndex(0); }, [searchTerm]);

  const fetchSavedLists = async () => {
    setIsLoadingLists(true);
    try {
      const lists = await db.tagLists.getAll();
      setSavedLists(lists as any);
    } catch (e) { console.error(e); }
    finally { setIsLoadingLists(false); }
  };

  useEffect(() => {
    return () => {
      if (priceSyncTimerRef.current) window.clearTimeout(priceSyncTimerRef.current);
    };
  }, []);

  const normalizeNumericPrice = (raw: string) => {
    const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
    return raw
      .trim()
      .replace(/[٠-٩]/g, d => String(arabicDigits.indexOf(d)))
      .replace(/٫/g, '.');
  };

  const findLinkedProduct = (tag: SelectedTag) => {
    if (tag.productId) {
      const byId = products.find(p => p.id === tag.productId);
      if (byId) return byId;
    }
    const cleanName = tag.name.trim().toLowerCase();
    if (!cleanName || cleanName === 'صنف جديد') return undefined;
    return products.find(p => p.name.trim().toLowerCase() === cleanName);
  };

  const syncTagPricesToProducts = async (tagsToSync: SelectedTag[], showFeedback = false): Promise<number> => {
    const updatedProductsMap = new Map<string, Product>();

    for (const tag of tagsToSync) {
      const cleanPrice = normalizeNumericPrice(tag.price || '');
      const cleanOriginal = normalizeNumericPrice(tag.originalPrice || '');
      const cleanCarton = normalizeNumericPrice(tag.cartonPrice || '');
      const hasValidPrice = Boolean(cleanPrice) && !isNaN(Number(cleanPrice)) && Number(cleanPrice) >= 0;
      const hasValidOriginal = Boolean(cleanOriginal) && !isNaN(Number(cleanOriginal)) && Number(cleanOriginal) >= 0;
      const hasValidCarton = Boolean(cleanCarton) && !isNaN(Number(cleanCarton)) && Number(cleanCarton) >= 0;

      if (!hasValidPrice && !hasValidOriginal && !hasValidCarton) continue;

      const matchedProduct = findLinkedProduct(tag);
      if (!matchedProduct) continue;

      const currentProd = updatedProductsMap.get(matchedProduct.id) || matchedProduct;
      const priceChanged = hasValidPrice && String(currentProd.price ?? '') !== cleanPrice;
      const originalChanged = hasValidOriginal && String(currentProd.originalPrice ?? '') !== cleanOriginal;
      const cartonChanged = hasValidCarton && String(currentProd.cartonPrice ?? '') !== cleanCarton;

      if (priceChanged || originalChanged || cartonChanged) {
        updatedProductsMap.set(matchedProduct.id, {
          ...currentProd,
          ...(hasValidPrice ? { price: cleanPrice } : {}),
          ...(hasValidOriginal ? { originalPrice: cleanOriginal } : {}),
          ...(hasValidCarton ? { cartonPrice: cleanCarton } : {}),
        });
      }
    }

    if (updatedProductsMap.size === 0) return 0;

    const productsToSave = Array.from(updatedProductsMap.values());
    setProducts?.(prev => prev.map(p => updatedProductsMap.get(p.id) || p));
    await Promise.all(productsToSave.map(p => db.products.upsert(p)));

    if (showFeedback) {
      addToast(
        productsToSave.length === 1
          ? `تم حفظ سعر "${productsToSave[0].name}" (${productsToSave[0].price}) في قاعدة البيانات`
          : `تم تحديث أسعار ${productsToSave.length} منتج في قاعدة البيانات`,
        'success'
      );
    }
    return productsToSave.length;
  };

  const handleSaveProject = async () => {
    if (!listName.trim()) { addToast("الرجاء إدخل اسم المشروع", "error"); return; }
    if (selectedTags.length === 0) { addToast("المشروع فارغ", "warning"); return; }
    setIsSaving(true);
    try {
      const syncedCount = autoSyncProductPrice ? await syncTagPricesToProducts(selectedTags, false) : 0;
      const listData = { 
        id: activeListId || generateId(), 
        name: listName.trim(), 
        date: new Date().toISOString(), 
        tags: selectedTags.map(tag => ({
            ...tag,
            styles: tag.styles ? { ...tag.styles, currencySymbolImage: null, logoUrl: null } : undefined
        })), 
        styles: { ...globalStyles, logoUrl: null, currencySymbolImage: null }
      };
      await db.tagLists.upsert(listData);
      setActiveListId(listData.id);
      fetchSavedLists();
      addToast(
        syncedCount > 0
          ? `تم حفظ المشروع وتحديث سعر ${syncedCount} منتج في القاعدة`
          : "تم الحفظ بنجاح",
        "success"
      );
    } catch (e) { 
      console.error("Save Project Error:", e);
      addToast("خطأ في الحفظ", "error"); 
    }
    finally { setIsSaving(false); }
  };

  const loadProject = (list: SavedTagList) => {
    setListName(list.name);
    setSelectedTags(list.tags);
    setActiveListId(list.id);
    if (list.styles) {
      setGlobalStyles(prev => ({ 
        ...prev, 
        ...list.styles, 
        currencySymbolImage: list.styles?.currencySymbolImage || settings.currencySymbolImage || null,
        previewZoom: prev.previewZoom 
      }));
    }
    setShowSavedLists(false);
    setActiveTagIds([]);
    setHasStarted(true);
    addToast("تم تحميل المشروع", "success");
  };

  useEffect(() => {
    if (!initialTagList) return;
    setListName(initialTagList.name);
    setSelectedTags(initialTagList.tags || []);
    setActiveListId(initialTagList.id);
    if (initialTagList.styles) {
      setGlobalStyles(prev => ({
        ...prev,
        ...initialTagList.styles,
        currencySymbolImage: initialTagList.styles?.currencySymbolImage || settings.currencySymbolImage || null,
        previewZoom: prev.previewZoom,
      }));
    }
    setShowSavedLists(false);
    setActiveTagIds([]);
    setInlineEdit(null);
    setQuickEditTagId(null);
    setHasStarted(true);
    fetchSavedLists();
    addToast(`تمت إضافة ${initialTagList.tags?.length || 0} صنف جديد إلى الملصقات مباشرة`, 'success');
    clearInitialTagList?.();
  }, [initialTagList]);

  const deleteProject = async (id: string) => {
    setConfirmDialog({
      isOpen: true,
      message: 'هل أنت متأكد من الحذف؟',
      onConfirm: async () => {
        try {
          await db.tagLists.delete(id);
          if (activeListId === id) { setActiveListId(null); setListName('مشروع جديد'); setSelectedTags([]); setActiveTagIds([]); }
          fetchSavedLists();
          addToast("تم الحذف بنجاح", "success");
        } catch (e) { 
          console.error("Delete Project Error:", e);
          addToast("فشل الحذف", "error"); 
        }
        setConfirmDialog(null);
      }
    });
  };

  const openCloneProjectModal = (sourceList: SavedTagList | null) => {
    if (!sourceList && selectedTags.length === 0) {
      addToast("المشروع الحالي فارغ، أضف ملصقاً واحداً على الأقل لإنشاء نسخة", "warning");
      return;
    }
    const baseName = (sourceList ? sourceList.name : listName).trim() || 'مشروع ملصقات';
    setCloneProjectModal({
      isOpen: true,
      sourceList,
      newName: `${baseName} - نسخة`,
      openAfterCreate: true,
    });
  };

  const handleConfirmCloneProject = async () => {
    if (!cloneProjectModal) return;
    const trimmedName = cloneProjectModal.newName.trim();
    if (!trimmedName) {
      addToast("الرجاء إدخال اسم النسخة الجديدة", "error");
      return;
    }

    setIsCloningProject(true);
    try {
      const isFromCurrent = cloneProjectModal.sourceList === null;
      const sourceTags = isFromCurrent ? selectedTags : (cloneProjectModal.sourceList?.tags || []);
      const sourceStyles = isFromCurrent
        ? globalStyles
        : (cloneProjectModal.sourceList?.styles || globalStyles);

      if (isFromCurrent && autoSyncProductPrice && sourceTags.length > 0) {
        await syncTagPricesToProducts(sourceTags, false);
      }

      const clonedTags: SelectedTag[] = sourceTags.map(tag => ({
        ...tag,
        id: generateId(),
        styles: tag.styles ? { ...tag.styles, currencySymbolImage: null, logoUrl: null } : undefined,
      }));

      const { previewZoom: _ignoredZoom, ...stylesWithoutZoom } = sourceStyles as TagStyles;
      const newList: SavedTagList = {
        id: generateId(),
        name: trimmedName,
        date: new Date().toISOString(),
        tags: clonedTags,
        styles: {
          ...stylesWithoutZoom,
          logoUrl: null,
          currencySymbolImage: null,
        },
      };

      await db.tagLists.upsert(newList);
      await fetchSavedLists();

      if (cloneProjectModal.openAfterCreate) {
        setListName(newList.name);
        setSelectedTags(clonedTags);
        setActiveListId(newList.id);
        setGlobalStyles(prev => ({
          ...prev,
          ...stylesWithoutZoom,
          logoUrl: isFromCurrent ? prev.logoUrl : (sourceStyles as TagStyles)?.logoUrl || prev.logoUrl,
          currencySymbolImage: settings.currencySymbolImage || prev.currencySymbolImage || null,
          previewZoom: prev.previewZoom,
        }));
        setActiveTagIds([]);
        setInlineEdit(null);
        setQuickEditTagId(null);
        setShowSavedLists(false);
        setHasStarted(true);
      }

      setCloneProjectModal(null);
      addToast(`تم إنشاء النسخة الجديدة «${trimmedName}» بنجاح`, "success");
    } catch (e) {
      console.error("Clone Project Error:", e);
      addToast("فشل إنشاء النسخة الجديدة", "error");
    } finally {
      setIsCloningProject(false);
    }
  };

  const addTag = (product?: Product) => {
    let unitName = '';
    if (product && product.unitId) {
        const u = units.find(unit => unit.id === product.unitId);
        if (u) unitName = u.name;
    }

    const price = product?.price || '0.00';
    const cartonPrice = product?.cartonPrice || '';

    if (activeTagIds.length === 1) {
        // Replace existing tag
        updateTag(activeTagIds[0], {
            productId: product?.id || '',
            name: product?.name || 'صنف جديد',
            price: price,
            cartonPrice: cartonPrice,
            originalPrice: '',
            unitName: unitName
        });
        setShowProductPicker(false);
        return;
    }

    if (selectedTags.length >= 16) { addToast("الصفحة ممتلئة (16 ملصق كحد أقصى)", "warning"); return; }
    
    const newTag: SelectedTag = {
      id: generateId(),
      productId: product?.id || '',
      name: product?.name || 'صنف جديد',
      price: price,
      cartonPrice: cartonPrice,
      originalPrice: '',
      unitName: unitName
    };
    setSelectedTags(prev => [...prev, newTag]);
    if (!isMultipleAdd) {
        setActiveTagIds([newTag.id]);
        setShowProductPicker(false);
    } else {
        setActiveTagIds([]);
        addToast("تمت الإضافة", "success");
    }
    setHasStarted(true);
  };

  const updateTag = (id: string, updates: Partial<SelectedTag>) => {
    setSelectedTags(prev => prev.map(tag => tag.id === id ? { ...tag, ...updates } : tag));
  };

  const handleTagPriceChange = (tag: SelectedTag, rawPrice: string) => {
    updateTag(tag.id, { price: rawPrice });
    if (!autoSyncProductPrice) return;

    if (priceSyncTimerRef.current) window.clearTimeout(priceSyncTimerRef.current);
    const clean = normalizeNumericPrice(rawPrice);
    if (!clean || isNaN(Number(clean)) || Number(clean) < 0) return;

    const updatedTag = { ...tag, price: rawPrice };
    priceSyncTimerRef.current = window.setTimeout(async () => {
      try {
        const count = await syncTagPricesToProducts([updatedTag], false);
        if (count > 0) {
          setPriceSyncStatus(`تم حفظ السعر (${clean}) للمنتج`);
          window.setTimeout(() => setPriceSyncStatus(null), 2500);
        }
      } catch (err) {
        console.error('Error syncing product price:', err);
      }
    }, 600);
  };

  const handleTagPriceBlur = async (tag: SelectedTag) => {
    if (!autoSyncProductPrice) return;
    if (priceSyncTimerRef.current) {
      window.clearTimeout(priceSyncTimerRef.current);
      priceSyncTimerRef.current = null;
    }
    try {
      const count = await syncTagPricesToProducts([tag], false);
      if (count > 0) {
        const clean = normalizeNumericPrice(tag.price || '');
        setPriceSyncStatus(`تم حفظ السعر (${clean}) للمنتج`);
        window.setTimeout(() => setPriceSyncStatus(null), 2500);
      }
    } catch (err) {
      console.error('Error syncing product price on blur:', err);
    }
  };

  const handleRemove = (id: string) => {
    setSelectedTags(prev => prev.filter(tag => tag.id !== id));
    setActiveTagIds(prev => prev.filter(tagId => tagId !== id));
  };

  const handleDuplicate = (tag: SelectedTag) => {
    if (selectedTags.length >= 16) {
      addToast("الصفحة ممتلئة (16 ملصق كحد أقصى)", "warning");
      return;
    }
    const newTag: SelectedTag = {
      ...tag,
      id: generateId(),
      styles: tag.styles ? { ...tag.styles } : undefined,
    };
    setSelectedTags(prev => [...prev, newTag]);
    setActiveTagIds([newTag.id]);
    setSidebarTab('item');
    setInlineEdit(null);
    setQuickEditTagId(null);
    addToast("تم نسخ الملصق والانتقال إليه تلقائياً", "success");

    window.setTimeout(() => {
      const el = tagElementRefs.current[newTag.id];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    }, 60);
  };

  const handleStyleChange = (key: keyof TagStyleOverrides | keyof TagStyles, value: any) => {
      if (activeTagIds.length > 0) {
          setSelectedTags(prev => prev.map(tag => {
              if (activeTagIds.includes(tag.id)) {
                  return { ...tag, styles: { ...(tag.styles || {}), [key]: value } };
              }
              return tag;
          }));
      } else {
          setGlobalStyles(prev => ({ ...prev, [key]: value }));
      }
  };

  const activeTag = useMemo(() => activeTagIds.length === 1 ? selectedTags.find(t => t.id === activeTagIds[0]) : null, [selectedTags, activeTagIds]);

  const getEffectiveStyle = (tag?: SelectedTag) => {
    if (!tag) return { ...globalStyles, textAlign: 'center', nameWeight: '700', priceWeight: '700' };
    return {
      nameFontSize: tag.styles?.nameFontSize ?? globalStyles.nameFontSize,
      priceFontSize: tag.styles?.priceFontSize ?? globalStyles.priceFontSize,
      unitFontSize: tag.styles?.unitFontSize ?? globalStyles.unitFontSize,
      cartonPriceFontSize: tag.styles?.cartonPriceFontSize ?? globalStyles.cartonPriceFontSize,
      pieceFontSize: tag.styles?.pieceFontSize ?? globalStyles.pieceFontSize,
      codeFontSize: tag.styles?.codeFontSize ?? globalStyles.codeFontSize,
      dateFontSize: tag.styles?.dateFontSize ?? globalStyles.dateFontSize,
      nameColor: tag.styles?.nameColor ?? globalStyles.nameColor,
      priceColor: tag.styles?.priceColor ?? globalStyles.priceColor,
      unitColor: tag.styles?.unitColor ?? globalStyles.unitColor,
      currencyColor: tag.styles?.currencyColor ?? globalStyles.currencyColor,
      originalPriceColor: tag.styles?.originalPriceColor ?? globalStyles.originalPriceColor,
      textAlign: tag.styles?.textAlign ?? 'center',
      nameWeight: tag.styles?.nameWeight ?? '700',
      priceWeight: tag.styles?.priceWeight ?? '700',
      showLogo: tag.styles?.showLogo ?? globalStyles.showLogo,
      showBorder: tag.styles?.showBorder ?? globalStyles.showBorder,
      showUnit: tag.styles?.showUnit ?? globalStyles.showUnit,
      showOriginalPrice: tag.styles?.showOriginalPrice ?? globalStyles.showOriginalPrice,
      template: tag.styles?.template ?? globalStyles.template,
      backgroundColor: tag.styles?.backgroundColor ?? globalStyles.backgroundColor,
      nameBackgroundColor: tag.styles?.nameBackgroundColor ?? globalStyles.nameBackgroundColor,
      currencySymbolType: tag.styles?.currencySymbolType ?? globalStyles.currencySymbolType,
      currencySymbolImage: tag.styles?.currencySymbolImage ?? globalStyles.currencySymbolImage,
      currencySymbolSize: tag.styles?.currencySymbolSize ?? globalStyles.currencySymbolSize,
      currencySymbolPosition: tag.styles?.currencySymbolPosition ?? globalStyles.currencySymbolPosition,
      currencySymbolMargin: tag.styles?.currencySymbolMargin ?? globalStyles.currencySymbolMargin,
      nameOffsetX: tag.styles?.nameOffsetX ?? globalStyles.nameOffsetX ?? 0,
      nameOffsetY: tag.styles?.nameOffsetY ?? globalStyles.nameOffsetY ?? 0,
      priceOffsetX: tag.styles?.priceOffsetX ?? globalStyles.priceOffsetX ?? 0,
      priceOffsetY: tag.styles?.priceOffsetY ?? globalStyles.priceOffsetY ?? 0,
      cartonPriceOffsetX: tag.styles?.cartonPriceOffsetX ?? globalStyles.cartonPriceOffsetX ?? 0,
      cartonPriceOffsetY: tag.styles?.cartonPriceOffsetY ?? globalStyles.cartonPriceOffsetY ?? 0,
      logoOffsetX: tag.styles?.logoOffsetX ?? globalStyles.logoOffsetX ?? 0,
      logoOffsetY: tag.styles?.logoOffsetY ?? globalStyles.logoOffsetY ?? 0,
    };
  };

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return products.slice(0, 10);
    return products.filter(p => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)).slice(0, 10);
  }, [searchTerm, products]);

  const handlePickerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setPickerSelectedIndex(prev => (prev < filteredProducts.length ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setPickerSelectedIndex(prev => (prev > 0 ? prev - 1 : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (pickerSelectedIndex === 0) { addTag(); } else { const product = filteredProducts[pickerSelectedIndex - 1]; if (product) addTag(product); }
    } else if (e.key === 'Escape') { setShowProductPicker(false); }
  };

  const AccordionHeader = ({ title, isOpen, onClick, icon: Icon }: any) => (
      <button onClick={onClick} className={`w-full flex items-center justify-between px-5 py-4 border-b border-gray-100 transition-all duration-200 group ${isOpen ? 'bg-white' : 'bg-gray-50/50 hover:bg-gray-50'}`}>
          <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg transition-all ${isOpen ? 'bg-sap-primary text-white shadow-md shadow-sap-primary/20' : 'bg-white border border-gray-200 text-gray-400 group-hover:border-sap-primary/50 group-hover:text-sap-primary'}`}>
                <Icon size={16} strokeWidth={isOpen ? 2.5 : 2} />
              </div>
              <span className={`text-xs font-bold uppercase tracking-wider ${isOpen ? 'text-gray-900' : 'text-gray-500 group-hover:text-gray-700'}`}>{title}</span>
          </div>
          <div className={`transition-transform duration-300 ${isOpen ? 'rotate-180 text-sap-primary' : 'text-gray-300'}`}>
             <ChevronDown size={16} />
          </div>
      </button>
  );

  const PropertyRow = ({ label, children }: { label: string, children?: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-3 mb-3 last:mb-0">
      <span className="text-xs font-semibold text-gray-600 w-24 shrink-0 truncate text-right">{label}</span>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );

  const CurrencySymbolRenderer = ({ type, imageUrl, color, size, style, className }: { type: any, imageUrl?: string | null, color?: string, size?: number, style?: React.CSSProperties, className?: string }) => {
      const sizeStyle = size ? { width: `${size}px`, height: `${size}px`, fontSize: `${size}px` } : {};
      
      if (type === 'custom_image' && imageUrl) {
          return <img src={imageUrl} alt="Currency" className={className} style={{ ...style, ...sizeStyle, objectFit: 'contain' }} />;
      }
      if (type === 'text') {
          return <span className={className} style={{ ...style, color, fontFamily: 'sans-serif', fontWeight: 'bold', fontSize: size ? `${size}pt` : 'inherit' }}>ر.س</span>;
      }
      return <SaudiRiyalIcon className={className} style={{ ...style, ...sizeStyle }} color={color} />;
  };

  const renderTagLayout = (tag: SelectedTag | undefined, s: any, interactive = false) => {
      if (!tag) {
          return (
            <div className="h-full w-full flex items-center justify-center group cursor-pointer bg-gray-50/30 hover:bg-gray-50 transition-colors duration-300 print:hidden" onClick={() => { setActiveTagIds([]); setShowProductPicker(true); }}>
                <div className="w-10 h-10 rounded-full bg-white border-2 border-dashed border-gray-200 flex items-center justify-center text-gray-300 group-hover:border-sap-primary group-hover:text-sap-primary group-hover:scale-110 transition-all duration-300 shadow-sm">
                    <Plus size={20} strokeWidth={2.5} />
                </div>
            </div>
          );
      }

      const isEditingField = (field: 'name' | 'price' | 'cartonPrice' | 'originalPrice' | 'unitName') =>
          interactive && inlineEdit?.tagId === tag.id && inlineEdit.field === field;

      const startInlineField = (
          e: React.MouseEvent,
          field: 'name' | 'price' | 'cartonPrice' | 'originalPrice' | 'unitName'
      ) => {
          if (!interactive) return;
          e.stopPropagation();
          setQuickEditTagId(null);
          setInlineEdit({ tagId: tag.id, field });
      };

      const EditableName = ({
          className = '',
          style = {},
      }: {
          className?: string;
          style?: React.CSSProperties;
      }) => {
          if (isEditingField('name')) {
              return (
                  <textarea
                      autoFocus
                      rows={2}
                      value={tag.name}
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => updateTag(tag.id, { name: e.target.value })}
                      onBlur={() => setInlineEdit(null)}
                      onKeyDown={(e) => {
                          if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
                              e.preventDefault();
                              setInlineEdit(null);
                          }
                      }}
                      className="w-full resize-none rounded bg-white/95 text-slate-900 ring-2 ring-sap-primary px-1 py-0.5 leading-tight focus:outline-none z-30"
                      style={{
                          fontSize: style.fontSize,
                          fontWeight: style.fontWeight,
                          textAlign: (style.textAlign as any) || s.textAlign || 'center',
                      }}
                  />
              );
          }
          return (
              <span
                  onClick={(e) => startInlineField(e, 'name')}
                  title={interactive ? 'انقر لتعديل اسم الصنف مباشرة' : undefined}
                  className={`${className} ${
                      interactive
                          ? 'cursor-text hover:ring-1 hover:ring-dashed hover:ring-sap-primary/80 rounded px-0.5 transition-shadow'
                          : ''
                  }`}
                  style={style}
              >
                  {tag.name || (interactive ? 'انقر لكتابة الاسم...' : '')}
              </span>
          );
      };

      const EditableCartonValue = ({
          className = '',
          style = {},
      }: {
          className?: string;
          style?: React.CSSProperties;
      }) => {
          if (isEditingField('cartonPrice')) {
              return (
                  <input
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={tag.cartonPrice || ''}
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => updateTag(tag.id, { cartonPrice: e.target.value })}
                      onBlur={() => {
                          void handleTagPriceBlur(tag);
                          setInlineEdit(null);
                      }}
                      onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                              e.preventDefault();
                              void handleTagPriceBlur(tag);
                              setInlineEdit(null);
                          }
                      }}
                      className="bg-white text-blue-900 font-mono font-black text-center rounded ring-2 ring-blue-500 px-1 py-0 focus:outline-none"
                      style={{
                          fontSize: style.fontSize || `${s.cartonPriceFontSize || 10}px`,
                          width: `${Math.max(4, (tag.cartonPrice || '').length + 2)}ch`,
                      }}
                  />
              );
          }
          return (
              <span
                  onClick={(e) => startInlineField(e, 'cartonPrice')}
                  title={interactive ? 'انقر لتعديل سعر الكرتون مباشرة' : undefined}
                  className={`${className} ${
                      interactive
                          ? 'cursor-text hover:ring-1 hover:ring-dashed hover:ring-blue-500 rounded px-0.5'
                          : ''
                  }`}
                  style={style}
              >
                  {tag.cartonPrice}
              </span>
          );
      };

      const EditableOriginalValue = ({
          className = '',
          style = {},
      }: {
          className?: string;
          style?: React.CSSProperties;
      }) => {
          if (isEditingField('originalPrice')) {
              return (
                  <input
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={tag.originalPrice || ''}
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => updateTag(tag.id, { originalPrice: e.target.value })}
                      onBlur={() => {
                          void handleTagPriceBlur(tag);
                          setInlineEdit(null);
                      }}
                      onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                              e.preventDefault();
                              void handleTagPriceBlur(tag);
                              setInlineEdit(null);
                          }
                      }}
                      className="bg-white text-red-600 font-mono font-bold text-center rounded ring-2 ring-red-500 px-1 py-0 focus:outline-none"
                      style={{
                          fontSize: style.fontSize || '9px',
                          width: `${Math.max(4, (tag.originalPrice || '').length + 2)}ch`,
                      }}
                  />
              );
          }
          return (
              <span
                  onClick={(e) => startInlineField(e, 'originalPrice')}
                  title={interactive ? 'انقر لتعديل السعر السابق مباشرة' : undefined}
                  className={`${className} ${
                      interactive
                          ? 'cursor-text hover:ring-1 hover:ring-dashed hover:ring-red-400 rounded px-0.5'
                          : ''
                  }`}
                  style={style}
              >
                  {tag.originalPrice}
              </span>
          );
      };

      const EditableUnitValue = ({
          className = '',
          style = {},
          fallbackText,
      }: {
          className?: string;
          style?: React.CSSProperties;
          fallbackText?: string;
      }) => {
          if (isEditingField('unitName')) {
              return (
                  <input
                      type="text"
                      autoFocus
                      value={tag.unitName || ''}
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => updateTag(tag.id, { unitName: e.target.value })}
                      onBlur={() => setInlineEdit(null)}
                      onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                              e.preventDefault();
                              setInlineEdit(null);
                          }
                      }}
                      className="bg-white text-slate-900 font-bold text-center rounded ring-2 ring-sap-primary px-1 py-0 focus:outline-none"
                      style={{
                          fontSize: style.fontSize || `${s.unitFontSize || 9}px`,
                          width: `${Math.max(5, (tag.unitName || '').length + 2)}ch`,
                      }}
                  />
              );
          }
          return (
              <span
                  onClick={(e) => startInlineField(e, 'unitName')}
                  title={interactive ? 'انقر لتعديل الوحدة مباشرة' : undefined}
                  className={`${className} ${
                      interactive
                          ? 'cursor-text hover:ring-1 hover:ring-dashed hover:ring-sap-primary/80 rounded px-0.5'
                          : ''
                  }`}
                  style={style}
              >
                  {tag.unitName || fallbackText || ''}
              </span>
          );
      };

      // Helper to render price with currency symbol based on position
      const PriceWithCurrency = ({ priceComponent, scale = 1 }: { priceComponent?: React.ReactNode, scale?: number } = {}) => {
          const margin = s.currencySymbolMargin || 4;
          const position = s.currencySymbolPosition || 'after';
          
          const symbol = (
              <div className="shrink-0">
                  <CurrencySymbolRenderer 
                      type={s.currencySymbolType} 
                      imageUrl={s.currencySymbolImage} 
                      color={s.currencyColor} 
                      size={s.currencySymbolSize || 14}
                  />
              </div>
          );

          const price = isEditingField('price') ? (
              <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  value={tag.price}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => handleTagPriceChange(tag, e.target.value)}
                  onBlur={() => {
                      void handleTagPriceBlur(tag);
                      setInlineEdit(null);
                  }}
                  onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') {
                          e.preventDefault();
                          void handleTagPriceBlur(tag);
                          setInlineEdit(null);
                      }
                  }}
                  className="shrink-0 bg-white/95 text-slate-900 rounded ring-2 ring-sap-primary px-1 text-center focus:outline-none leading-none"
                  style={{
                      fontSize: `${Math.min(s.priceFontSize * scale, 34)}pt`,
                      fontWeight: s.priceWeight,
                      fontFamily: 'monospace',
                      width: `${Math.max(4, (tag.price || '').length + 2)}ch`,
                  }}
              />
          ) : (
              <div
                  onClick={(e) => startInlineField(e, 'price')}
                  title={interactive ? 'انقر لتعديل السعر مباشرة' : undefined}
                  className={`shrink-0 ${
                      interactive
                          ? 'cursor-text hover:ring-1 hover:ring-dashed hover:ring-sap-primary/80 rounded px-0.5 transition-shadow'
                          : ''
                  }`}
              >
                  {priceComponent || (
                      <span
                          className="shrink-0"
                          style={{
                              fontSize: `${s.priceFontSize * scale}pt`,
                              color: s.priceColor,
                              fontWeight: s.priceWeight,
                              fontFamily: 'monospace',
                          }}
                      >
                          {tag.price}
                      </span>
                  )}
              </div>
          );

          if (position === 'before') {
              return <div className="flex items-center flex-nowrap shrink-0" style={{ gap: `${margin}px` }}>{symbol}{price}</div>;
          }
          if (position === 'after') {
              return <div className="flex items-center flex-nowrap shrink-0" style={{ gap: `${margin}px` }}>{price}{symbol}</div>;
          }
          if (position === 'superscript_before') {
              return <div className="flex items-start flex-nowrap shrink-0" style={{ gap: `${margin}px` }}><div className="mt-1 shrink-0">{symbol}</div>{price}</div>;
          }
          if (position === 'superscript_after') {
              return <div className="flex items-start flex-nowrap shrink-0" style={{ gap: `${margin}px` }}>{price}<div className="mt-1 shrink-0">{symbol}</div></div>;
          }
          return <div className="flex items-center gap-1 flex-nowrap shrink-0">{price}{symbol}</div>;
      };

      if (s.template === 'classic_vertical') {
          const product = products.find(p => p.id === tag.productId);
          const itemCode = product?.code || tag.productId.slice(0,8).toUpperCase();
          
          return (
            <div className="flex flex-col h-full w-full relative overflow-hidden font-sans bg-white" style={{ backgroundColor: s.backgroundColor }}>
                {/* Top: Logo - Only render if enabled and URL exists */}
                {s.showLogo && globalStyles.logoUrl ? (
                    <div className="h-[20%] flex items-center justify-center pt-1 pb-0.5 px-4" style={{ transform: `translate(${s.logoOffsetX || 0}px, ${s.logoOffsetY || 0}px)` }}>
                        <img src={globalStyles.logoUrl} alt="Logo" style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
                    </div>
                ) : (
                    <div className="h-1"></div> 
                )}

                {/* Middle: Name - Expands to fill space */}
                <div 
                    className="flex-1 px-2 py-0.5 flex flex-col justify-center"
                    style={{ 
                        textAlign: s.textAlign,
                        alignItems: s.textAlign === 'center' ? 'center' : s.textAlign === 'right' ? 'flex-end' : 'flex-start',
                        transform: `translate(${s.nameOffsetX || 0}px, ${s.nameOffsetY || 0}px)`
                    }}
                >
                    <EditableName
                        className="leading-tight break-words w-full line-clamp-2"
                        style={{ 
                            fontSize: `${s.nameFontSize}pt`, 
                            color: s.nameColor, 
                            fontWeight: s.nameWeight,
                            textAlign: s.textAlign,
                        }}
                    />
                </div>

                {/* Bottom: Price Section */}
                <div className="mt-auto flex flex-col w-full border-t border-gray-100 bg-gray-50/50 relative shrink-0">
                    
                    {/* Original Price Sticker */}
                    {s.showOriginalPrice && tag.originalPrice && (
                        <div className="absolute -top-3 right-2 bg-red-500 text-white px-1.5 py-0.5 rounded shadow-sm transform rotate-[-3deg] z-20 border border-red-600">
                            <EditableOriginalValue className="text-[7px] font-bold line-through opacity-90" />
                        </div>
                    )}

                    <div className="flex items-center justify-between w-full px-2 py-1">
                        <div className="flex items-center gap-1.5" style={{ transform: `translate(${s.priceOffsetX || 0}px, ${s.priceOffsetY || 0}px)` }}>
                            <PriceWithCurrency />
                            
                            <div className="flex flex-col items-start justify-center gap-0 border-r border-gray-200 pr-1.5">
                                <span className="text-[5px] text-gray-500 font-bold leading-none">السعر شامل الضريبة</span>
                                {tag.showCartonPrice !== false && tag.cartonPrice && <span className="text-blue-600 font-bold leading-none mt-0.5" style={{ fontSize: `${s.pieceFontSize || 6}px` }}>للحبة</span>}
                                {s.showUnit && tag.unitName && (
                                    <EditableUnitValue
                                        style={{ color: s.unitColor, borderColor: s.unitColor, fontSize: `${s.unitFontSize || 8}px` }}
                                        className="font-bold px-1 py-0 rounded border border-opacity-30 leading-none mt-0.5 bg-white"
                                    />
                                )}
                            </div>
                        </div>

                        {/* Carton Price on the Side */}
                        {tag.showCartonPrice !== false && tag.cartonPrice && (
                            <div className="flex flex-col items-center justify-center bg-blue-50/80 border border-blue-100 rounded px-1.5 py-0.5 shrink-0" style={{ transform: `translate(${s.cartonPriceOffsetX || 0}px, ${s.cartonPriceOffsetY || 0}px)` }}>
                                <span className="text-[5px] font-bold text-blue-800 leading-none mb-0.5">سعر الكرتون</span>
                                <EditableCartonValue className="font-black text-blue-900 leading-none" style={{ fontSize: `${s.cartonPriceFontSize || 10}px` }} />
                            </div>
                        )}
                    </div>
                    
                    {/* Footer Info */}
                    <div className="w-full flex items-center justify-center px-2 py-0 bg-white border-t border-gray-100 relative">
                         <span className="text-[5px] font-mono text-gray-400 tracking-wider text-center" style={{ fontSize: s.codeFontSize ? `${s.codeFontSize}px` : undefined }}>{itemCode}</span>
                         <span className="text-[4px] font-mono text-gray-400 absolute left-2" style={{ fontSize: s.dateFontSize ? `${s.dateFontSize}px` : undefined }}>{new Date().toLocaleDateString('en-GB')}</span>
                    </div>
                </div>
            </div>
          );
      }

      if (s.template === 'side_horizontal') {
          const product = products.find(p => p.id === tag.productId);
          const itemCode = product?.code || tag.productId.slice(0,8).toUpperCase() || 'REF-001';
          const [intPart, decPart] = tag.price.split('.');
          return (
            <div className="flex flex-row flex-nowrap h-full w-full relative overflow-hidden font-sans">
                {/* Left Side (Price Focus Section) */}
                <div className="w-[38%] shrink-0 flex flex-col items-center justify-center border-l-2 border-gray-200 p-2 relative" style={{ backgroundColor: s.backgroundColor }}>
                    <div className="absolute top-1 left-2 flex flex-col items-start gap-0.5 opacity-20">
                       <BarcodeIcon size={12} />
                       <div className="w-8 h-1 bg-black rounded-full"></div>
                    </div>
                    
                    {s.showOriginalPrice && tag.originalPrice && (
                      <div className="absolute top-2 flex flex-col items-center">
                        <span className="text-[7px] font-bold uppercase opacity-40 leading-none">Original</span>
                        <EditableOriginalValue style={{ fontSize: '8pt', color: s.originalPriceColor, textDecoration: 'line-through' }} className="font-black" />
                      </div>
                    )}
                    
                    <div className="flex items-start mt-2">
                        <PriceWithCurrency 
                            priceComponent={
                                <div className="flex items-baseline flex-nowrap">
                                    <span style={{ fontSize: `${s.priceFontSize * 1.4}pt`, color: s.priceColor, fontWeight: '900', fontFamily: 'monospace', letterSpacing: '-2px' }} className="leading-none shrink-0">
                                      {intPart}
                                    </span>
                                    <span className="text-[12pt] font-black leading-none ml-1 shrink-0" style={{color: s.priceColor}}>
                                       .{decPart || '00'}
                                    </span>
                                </div>
                            }
                        />
                    </div>
                    <span className="text-[6px] text-gray-400 font-bold mt-1 text-center w-full">شامل الضريبة {tag.showCartonPrice !== false && tag.cartonPrice ? <span style={{ fontSize: `${s.pieceFontSize || 6}px` }}>(للحبة)</span> : ''}</span>
                    
                    {tag.showCartonPrice !== false && tag.cartonPrice && (
                        <div className="mt-1 bg-blue-50 border border-blue-100 rounded px-2 py-0.5 w-full flex justify-between items-center">
                            <span className="text-[6px] font-bold text-blue-800">الكرتون</span>
                            <EditableCartonValue className="font-black text-blue-900" style={{ fontSize: `${s.cartonPriceFontSize || 10}px` }} />
                        </div>
                    )}
                </div>

                {/* Right Side (Information Section) */}
                <div className="w-[62%] shrink-0 flex flex-col justify-between p-3" style={{ backgroundColor: s.backgroundColor }}>
                    <div className="flex justify-between items-start flex-nowrap">
                        {s.showLogo && globalStyles.logoUrl ? (
                            <img src={globalStyles.logoUrl} alt="Logo" style={{ height: `${globalStyles.logoSize * 0.7}px` }} className="object-contain" />
                        ) : (
                           <div className="text-[8px] font-black opacity-10 tracking-[3px] uppercase">PREMIUM QUALITY</div>
                        )}
                    </div>

                    <div className="flex-1 flex items-center justify-end text-right break-words leading-tight my-1">
                        <EditableName
                            className="leading-tight break-words w-full text-right"
                            style={{ fontSize: `${s.nameFontSize}pt`, color: s.nameColor, fontWeight: s.nameWeight, textAlign: 'right' }}
                        />
                    </div>

                    <div className="flex justify-center items-end border-t border-gray-100 pt-2 relative w-full">
                        <div className="flex flex-col gap-0.5 items-center">
                            <span className="text-[6px] font-mono opacity-40 text-center" style={{ fontSize: s.codeFontSize ? `${s.codeFontSize}px` : undefined }}>ITEM: {itemCode}</span>
                        </div>
                        
                        {s.showUnit && tag.unitName && (
                            <div className="flex flex-col items-end absolute right-0 bottom-0">
                                <span className="text-[6px] font-bold text-gray-400 uppercase">Unit Measure</span>
                                <EditableUnitValue
                                    style={{ color: s.unitColor, fontSize: `${s.unitFontSize || 10}px` }}
                                    className="font-black px-2 py-0.5 bg-gray-50 border border-gray-100 rounded-sm"
                                />
                            </div>
                        )}
                    </div>
                </div>
                
                <div className="absolute bottom-0 right-0 w-16 h-1 bg-sap-primary/20"></div>
            </div>
          );
      }

      if (s.template === 'industrial_grid') {
          const product = products.find(p => p.id === tag.productId);
          const itemCode = product?.code || tag.productId.slice(0,8).toUpperCase();
          return (
            <div className="flex flex-col h-full border-4 border-black">
                <div className="bg-black text-white px-2 py-1 flex justify-between items-center h-8 shrink-0">
                    {s.showLogo && globalStyles.logoUrl ? (
                        <img src={globalStyles.logoUrl} alt="Logo" style={{ height: '100%', objectFit: 'contain' }} />
                    ) : (
                        <div className="w-1"></div>
                    )}
                    {s.showUnit && tag.unitName && (
                        <EditableUnitValue
                            className="font-bold bg-white text-black px-1 rounded-sm"
                            style={{ color: s.unitColor, fontSize: `${s.unitFontSize || 10}px` }}
                        />
                    )}
                </div>
                <div className="flex-1 flex items-center justify-center p-2 text-center" style={{ backgroundColor: s.backgroundColor }}>
                    <EditableName
                        style={{ fontSize: `${s.nameFontSize}pt`, color: s.nameColor, fontWeight: '900', textTransform: 'uppercase', textAlign: 'center' }}
                        className="leading-tight w-full"
                    />
                </div>
                <div className="flex items-center justify-between px-3 py-2 border-t-4 border-black" style={{ backgroundColor: s.backgroundColor }}>
                    <div className="flex flex-col gap-1">
                        {s.showOriginalPrice && tag.originalPrice && (
                            <div className="flex flex-col">
                                <span className="text-[7px] font-bold text-gray-500">WAS</span>
                                <EditableOriginalValue className="text-xs font-bold line-through text-gray-400" />
                            </div>
                        )}
                        {tag.showCartonPrice !== false && tag.cartonPrice && (
                            <div className="flex flex-col bg-black text-white px-1 py-0.5 rounded-sm">
                                <span className="text-[6px] font-bold">CARTON</span>
                                <EditableCartonValue className="font-bold" style={{ fontSize: `${s.cartonPriceFontSize || 10}px` }} />
                            </div>
                        )}
                    </div>
                    <div className="flex items-baseline gap-1 ml-auto">
                        <div className="flex flex-col items-end">
                            <PriceWithCurrency />
                            <span className="text-[7px] text-gray-400 font-bold">السعر شامل الضريبة {tag.showCartonPrice !== false && tag.cartonPrice ? <span style={{ fontSize: `${s.pieceFontSize || 6}px` }}>(للحبة)</span> : ''}</span>
                        </div>
                    </div>
                </div>
                <div className="bg-white border-t-2 border-black px-2 py-0.5 flex justify-center items-center shrink-0">
                    <span className="text-[8px] font-mono tracking-widest text-center text-black" style={{ fontSize: s.codeFontSize ? `${s.codeFontSize}px` : undefined }}>{itemCode}</span>
                </div>
            </div>
          );
      }

      if (s.template === 'big_impact') {
          const product = products.find(p => p.id === tag.productId);
          const itemCode = product?.code || tag.productId.slice(0,8).toUpperCase();
          return (
            <div className="flex flex-col h-full w-full bg-white relative overflow-hidden border border-gray-200 shadow-sm group">
                {/* Top Section - Price */}
                <div 
                    className="h-[65%] flex items-center justify-center relative overflow-hidden"
                    style={{ backgroundColor: s.backgroundColor }}
                >
                     {/* Subtle Background Pattern */}
                     <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, black 1px, transparent 0)', backgroundSize: '12px 12px' }}></div>
                     
                     {/* Shine Effect */}
                     <div className="absolute top-[-50%] left-[-50%] w-[200%] h-[200%] bg-gradient-to-br from-white/30 to-transparent rounded-full blur-3xl pointer-events-none"></div>
                     
                     <div className="flex flex-col items-center z-10 relative">
                        {s.showOriginalPrice && tag.originalPrice && (
                            <div className="relative mb-0.5">
                                <EditableOriginalValue className="text-lg font-bold opacity-60 line-through decoration-red-500/50 decoration-2" style={{ color: s.priceColor }} />
                            </div>
                        )}
                        <div className="flex items-start leading-none drop-shadow-sm">
                            <PriceWithCurrency scale={1.8} />
                        </div>
                        <span className="text-[10px] font-bold mt-1 opacity-70" style={{ color: s.priceColor }}>السعر شامل الضريبة {tag.showCartonPrice !== false && tag.cartonPrice ? <span style={{ fontSize: `${s.pieceFontSize || 6}px` }}>(للحبة)</span> : ''}</span>
                        
                        {tag.showCartonPrice !== false && tag.cartonPrice && (
                            <div className="mt-1 bg-white/80 backdrop-blur-sm border border-gray-200 rounded-full px-3 py-0.5 shadow-sm flex items-center gap-1">
                                <span className="text-[8px] font-bold text-gray-500">الكرتون:</span>
                                <EditableCartonValue className="font-black text-gray-800" style={{ fontSize: `${s.cartonPriceFontSize || 10}px` }} />
                            </div>
                        )}
                     </div>
                </div>

                {/* Bottom Section - Name */}
                <div className="h-[35%] p-2 flex flex-col items-center justify-center text-center relative border-t border-black/5" style={{ backgroundColor: s.nameBackgroundColor || '#f8fafc' }}>
                    <EditableName
                        style={{ fontSize: `${s.nameFontSize}pt`, color: s.nameColor, fontWeight: '800', textAlign: 'center' }}
                        className="leading-tight line-clamp-2 font-sans w-full px-1"
                    />
                    
                    {s.showUnit && tag.unitName && (
                        <EditableUnitValue
                            className="absolute bottom-1 right-2 font-bold bg-gray-200/50 px-1.5 py-0.5 rounded text-gray-600"
                            style={{ fontSize: `${s.unitFontSize || 9}px` }}
                        />
                    )}

                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[6px] font-mono opacity-40 text-center" style={{ fontSize: s.codeFontSize ? `${s.codeFontSize}px` : undefined }}>{itemCode}</span>

                    {s.showLogo && globalStyles.logoUrl && (
                        <div className="absolute bottom-1 left-2 opacity-40 grayscale hover:grayscale-0 transition-all">
                            <img src={globalStyles.logoUrl} alt="Logo" className="h-3 object-contain" />
                        </div>
                    )}
                </div>
            </div>
          );
      }

      if (s.template === 'discount_red') {
          const product = products.find(p => p.id === tag.productId);
          const itemCode = product?.code || tag.productId.slice(0,8).toUpperCase();
          return (
            <div className="flex flex-col h-full border-2 border-red-600 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-red-600 text-white text-[9px] font-bold px-3 py-1 rounded-bl-lg z-10">SALE</div>
                <div className="flex-1 p-2 flex flex-col justify-start pt-6">
                    <EditableName
                        style={{ fontSize: `${s.nameFontSize}pt`, color: s.nameColor, fontWeight: s.nameWeight, textAlign: 'right' }}
                        className="leading-tight text-right mb-auto w-full"
                    />
                    <div className="flex items-end justify-between mt-1">
                        <div>
                            {s.showOriginalPrice && tag.originalPrice && (
                                <div className="bg-red-50 text-red-600 px-1 rounded mb-1 w-fit">
                                    <span className="text-[9px] font-bold">كان: </span>
                                    <EditableOriginalValue className="text-xs font-bold line-through" />
                                </div>
                            )}
                            {tag.showCartonPrice !== false && tag.cartonPrice && (
                                <div className="bg-blue-50 text-blue-800 px-1 rounded mb-1 w-fit border border-blue-100">
                                    <span className="text-[8px] font-bold">الكرتون: </span>
                                    <EditableCartonValue className="font-black" style={{ fontSize: `${s.cartonPriceFontSize || 10}px` }} />
                                </div>
                            )}
                            {s.showUnit && tag.unitName && (
                                <EditableUnitValue
                                    className="font-bold"
                                    style={{ color: s.unitColor, fontSize: `${s.unitFontSize || 9}px` }}
                                />
                            )}
                        </div>
                        <div className="flex flex-col items-end">
                            <PriceWithCurrency />
                            <span className="text-[7px] text-gray-400 font-bold">شامل الضريبة {tag.showCartonPrice !== false && tag.cartonPrice ? <span style={{ fontSize: `${s.pieceFontSize || 6}px` }}>(للحبة)</span> : ''}</span>
                        </div>
                    </div>
                </div>
                <div className="w-full text-center py-0.5 bg-red-50 border-t border-red-100">
                    <span className="text-[6px] font-mono text-red-400" style={{ fontSize: s.codeFontSize ? `${s.codeFontSize}px` : undefined }}>{itemCode}</span>
                </div>
            </div>
          );
      }

      if (s.template === 'yellow_shelf_label') {
          const product = products.find(p => p.id === tag.productId);
          const barcode = product?.code || '---';
          const unitDisplay = (s.showUnit && tag.unitName) ? tag.unitName : 'حبة';
          
          return (
            <div className="flex flex-row flex-nowrap h-full w-full border border-black relative overflow-hidden font-sans text-black pb-[12px]" style={{ backgroundColor: s.backgroundColor, direction: 'rtl' }}>
                {/* Right Section (Product Details) */}
                <div className="w-[65%] shrink-0 flex flex-col p-2 relative border-l border-black/20">
                    {/* Product Name */}
                    <div className="flex-1 flex items-start justify-start text-right leading-snug break-words mb-1 font-bold">
                        <EditableName
                            className="leading-snug break-words w-full text-right font-bold"
                            style={{ fontSize: `${s.nameFontSize}pt`, color: s.nameColor, textAlign: 'right' }}
                        />
                    </div>
                    
                    {/* Bottom Details */}
                    <div className="mt-auto text-[9px] font-bold space-y-0.5 pt-1">
                        <div className="flex justify-between items-center flex-nowrap" style={{ color: s.unitColor }}>
                            <span className="shrink-0">العبوة: 1</span>
                            <span className="shrink-0 flex items-center gap-0.5">
                                <span>الوحدة:</span>
                                <EditableUnitValue fallbackText={unitDisplay} style={{ color: s.unitColor, fontSize: '9px' }} />
                            </span>
                        </div>
                    </div>
                </div>

                {/* Left Section (Price) */}
                <div className="w-[35%] shrink-0 flex flex-col items-center justify-between p-1" style={{ backgroundColor: s.backgroundColor }}>
                    <div className="flex-1 flex flex-col items-center justify-center relative w-full">
                        <PriceWithCurrency />
                    </div>
                    
                    {tag.showCartonPrice !== false && tag.cartonPrice && (
                        <div className="w-full flex justify-between items-center bg-white border border-black px-1 rounded-sm my-0.5">
                            <span className="text-[6px] font-bold">الكرتون</span>
                            <EditableCartonValue className="font-black" style={{ fontSize: `${s.cartonPriceFontSize || 10}px` }} />
                        </div>
                    )}
                    
                    <div className="w-full text-center border-t border-black/20 pt-1">
                        <div className="text-[10px] font-black">السعر شامل الضريبة {tag.showCartonPrice !== false && tag.cartonPrice ? <span style={{ fontSize: `${s.pieceFontSize || 6}px` }}>(للحبة)</span> : ''}</div>
                        <div className="text-[8px] font-mono opacity-70" dir="ltr" style={{ fontSize: s.dateFontSize ? `${s.dateFontSize}px` : undefined }}>{new Date().toLocaleDateString('en-GB')} {new Date().toLocaleTimeString('en-GB', {hour: '2-digit', minute:'2-digit'})}</div>
                    </div>
                </div>

                {/* Bottom Center Bar */}
                <div className="absolute bottom-0 left-0 right-0 flex justify-center items-center bg-white/90 border-t border-black/20" style={{ height: '12px' }}>
                    <span className="font-mono tracking-tighter text-[7px]" style={{ fontSize: s.codeFontSize ? `${s.codeFontSize}px` : undefined }}>{barcode}</span>
                </div>
            </div>
          );
      }

      return <div>Error</div>;
  };

  const currentScopeStyles = activeTagIds.length === 1 
    ? getEffectiveStyle(selectedTags.find(t => t.id === activeTagIds[0])) 
    : (activeTagIds.length > 1 ? globalStyles : globalStyles); // If multiple selected, show global styles (or mixed state in future) but apply to all. For now, showing global defaults when multiple selected is safer or maybe show the first one's style? Let's stick to global for simplicity in UI display, but edits apply to all.
    
  // Better approach for UI: If multiple selected, we might want to show "Mixed" or just the Global Styles as a base. 
  // Let's use the first selected tag's style as the "preview" in the sidebar, but knowing edits apply to all.
  const sidebarStyles = activeTagIds.length > 0 
    ? getEffectiveStyle(selectedTags.find(t => t.id === activeTagIds[0])) 
    : globalStyles;

  // Calculate Label Width based on margins
  const labelWidth = useMemo(() => {
      // 210mm is A4 Width. If margins are 0, we have 210mm / 2 = 105mm per sticker.
      return (210 - globalStyles.leftMargin - globalStyles.rightMargin) / 2;
  }, [globalStyles.leftMargin, globalStyles.rightMargin]);

  // PORTAL PRINT COMPONENT
  const FullPagePrint = () => {
    const portalNode = document.getElementById('print-container');
    if (!portalNode) return null;

    return createPortal(
      <div 
        style={{
            width: '210mm', 
            height: '297mm',
            display: 'grid', 
            gridTemplateColumns: `repeat(2, ${labelWidth}mm)`, 
            gridTemplateRows: `repeat(8, ${globalStyles.tagHeight}mm)`, 
            paddingTop: `${globalStyles.topMargin}mm`, 
            paddingBottom: `${globalStyles.bottomMargin}mm`, 
            paddingLeft: `${globalStyles.leftMargin}mm`, 
            paddingRight: `${globalStyles.rightMargin}mm`,
            margin: 0,
            backgroundColor: 'white',
            boxSizing: 'border-box'
        } as any}>
            <style>{`
                @page { size: A4 portrait; margin: 0 !important; }
                @media print {
                    * {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        box-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow) !important;
                        text-shadow: var(--tw-text-shadow, none) !important;
                        animation: none !important;
                        transition: none !important;
                    }
                }
            `}</style>
            {Array.from({ length: 16 }).map((_, i) => {
                const tag = selectedTags[i];
                const s = getEffectiveStyle(tag);
                return (
                  <div key={i} className="overflow-hidden" style={{ 
                      width: `${labelWidth}mm`, 
                      height: `${globalStyles.tagHeight}mm`, 
                      boxSizing: 'border-box', 
                      border: s.showBorder ? '1px solid #ddd' : '1px solid transparent', 
                      backgroundColor: s.backgroundColor,
                      WebkitPrintColorAdjust: 'exact',
                      printColorAdjust: 'exact'
                  }}>
                        {renderTagLayout(tag, s)}
                  </div>
                );
            })}
      </div>,
      portalNode
    );
  };

  const renderCloneProjectModal = () => {
    if (!cloneProjectModal?.isOpen) return null;
    const sourceLabel = cloneProjectModal.sourceList
      ? cloneProjectModal.sourceList.name
      : (listName.trim() || 'المشروع الحالي');
    const sourceCount = cloneProjectModal.sourceList
      ? (cloneProjectModal.sourceList.tags?.length || 0)
      : selectedTags.length;

    return (
      <div
        className="fixed inset-0 z-[210] bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm"
        onClick={() => !isCloningProject && setCloneProjectModal(null)}
      >
        <div
          className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-200 animate-in fade-in zoom-in-95 duration-200"
          dir="rtl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-gray-900 text-white px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-black">
              <CopyPlus size={18} />
              <span>إنشاء نسخة جديدة باسم جديد</span>
            </div>
            <button
              type="button"
              onClick={() => !isCloningProject && setCloneProjectModal(null)}
              className="hover:bg-white/20 p-1 rounded-full transition-colors"
            >
              <X size={16} />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="text-xs text-gray-500 flex items-center justify-between border-b border-gray-100 pb-3">
              <span>النسخة الأصلية: <strong className="text-gray-800">{sourceLabel}</strong></span>
              <span className="font-mono tabular-nums font-bold text-gray-600">{sourceCount} ملصق</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                اسم النسخة الجديدة
              </label>
              <input
                type="text"
                autoFocus
                value={cloneProjectModal.newName}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setCloneProjectModal(prev => (prev ? { ...prev, newName: e.target.value } : null))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleConfirmCloneProject();
                  } else if (e.key === 'Escape') {
                    setCloneProjectModal(null);
                  }
                }}
                placeholder="مثال: عروض رمضان - رف المشروبات"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm font-bold text-gray-900 focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/20 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cloneProjectModal.openAfterCreate}
                onChange={(e) =>
                  setCloneProjectModal(prev =>
                    prev ? { ...prev, openAfterCreate: e.target.checked } : null
                  )
                }
                className="w-4 h-4 rounded accent-sap-primary"
              />
              <span className="text-xs font-bold text-gray-700">
                فتح النسخة الجديدة مباشرة للتعديل
              </span>
            </label>
          </div>

          <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isCloningProject}
              onClick={() => setCloneProjectModal(null)}
              className="px-4 py-2 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 text-xs font-bold transition-colors whitespace-nowrap"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isCloningProject || !cloneProjectModal.newName.trim()}
              onClick={() => void handleConfirmCloneProject()}
              className="px-4 py-2 rounded-lg bg-sap-primary hover:bg-sap-primary-hover text-white text-xs font-black transition-colors flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              {isCloningProject ? <Loader2 size={14} className="animate-spin" /> : <CopyPlus size={14} />}
              <span>إنشاء النسخة</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (!hasStarted && savedLists.length > 0) {
      return (
          <div className="h-full w-full bg-gray-50 flex items-center justify-center p-4">
              {renderCloneProjectModal()}
              <div className="bg-white border border-gray-200 shadow-xl w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[80vh]">
                  <div className="p-8 bg-gradient-to-br from-sap-primary to-sap-primary/80 text-white">
                      <h1 className="text-3xl font-black mb-2 flex items-center gap-3"><LayoutGrid size={32}/> معالج طباعة الملصقات</h1>
                      <p className="text-white/80 text-sm font-medium">قم بإنشاء وطباعة ملصقات الأسعار بسهولة واحترافية</p>
                  </div>
                  
                  <div className="p-8 overflow-y-auto custom-scrollbar">
                      <button onClick={() => setHasStarted(true)} className="w-full flex items-center gap-5 p-5 border-2 border-dashed border-gray-200 hover:border-sap-primary hover:bg-sap-highlight/10 rounded-xl transition-all group mb-8 text-right">
                          <div className="bg-sap-primary/10 text-sap-primary p-4 rounded-full group-hover:scale-110 transition-transform"><FilePlus size={28} /></div>
                          <div>
                              <div className="font-black text-lg text-gray-800 group-hover:text-sap-primary transition-colors">مشروع جديد فارغ</div>
                              <div className="text-sm text-gray-500">بدء صفحة A4 جديدة للملصقات</div>
                          </div>
                      </button>

                      <div className="flex items-center gap-4 mb-4">
                          <div className="h-px bg-gray-200 flex-1"></div>
                          <span className="text-xs font-black text-gray-400 uppercase tracking-widest">المشاريع الأخيرة</span>
                          <div className="h-px bg-gray-200 flex-1"></div>
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                          {savedLists.map(list => (
                              <div key={list.id} onClick={() => loadProject(list)} className="p-4 border border-gray-100 hover:border-sap-primary/30 hover:bg-sap-highlight/5 rounded-xl cursor-pointer flex justify-between items-center group transition-all shadow-sm hover:shadow-md gap-3">
                                  <div className="flex items-center gap-3 min-w-0">
                                      <div className="bg-gray-100 p-2 rounded-lg text-gray-500 group-hover:text-sap-primary group-hover:bg-white transition-colors shrink-0"><FolderOpen size={18}/></div>
                                      <div className="min-w-0">
                                          <div className="font-bold text-gray-800 group-hover:text-sap-primary transition-colors truncate">{list.name}</div>
                                          <div className="text-xs text-gray-400 font-mono mt-0.5 tabular-nums">
                                              {new Date(list.date).toLocaleDateString('ar-SA')} · {list.tags?.length || 0} ملصق
                                          </div>
                                      </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                          type="button"
                                          onClick={(e) => { e.stopPropagation(); openCloneProjectModal(list); }}
                                          className="flex items-center gap-1 text-gray-600 hover:text-sap-primary hover:bg-sap-highlight/15 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:border-sap-primary/30 transition-all text-xs font-bold whitespace-nowrap"
                                          title="إنشاء نسخة جديدة من هذا المشروع باسم جديد"
                                      >
                                          <CopyPlus size={14}/>
                                          <span>نسخة جديدة</span>
                                      </button>
                                      <button type="button" onClick={(e) => { e.stopPropagation(); deleteProject(list.id); }} className="text-gray-400 hover:text-red-500 hover:bg-red-50 p-2 rounded-lg transition-all" title="حذف"><Trash2 size={15}/></button>
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>
              </div>
          </div>
      )
  }

  return (
    <div className="h-full w-full flex overflow-hidden relative bg-[#e5e7eb]">
      
      {/* --- PORTAL FOR PRINTING --- */}
      <FullPagePrint />

      {/* Toasts */}
      <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-col gap-2">
            {toasts.map(t => (
                <Toast key={t.id} message={t.message} type={t.type} onClose={() => removeToast(t.id)} />
            ))}
        </div>
      </div>

      {/* Sidebar */}
      <aside className="w-[340px] bg-white border-l border-gray-200 flex flex-col shrink-0 print:hidden z-30 shadow-xl shadow-gray-200/50 h-full font-sans">
        <div className={`px-5 py-4 flex items-center justify-between transition-colors relative overflow-hidden ${activeTagIds.length > 0 ? 'bg-sap-primary' : 'bg-white border-b border-gray-100'}`}>
            {activeTagIds.length > 0 && <div className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent pointer-events-none"></div>}
            
            <div className="flex items-center gap-3 relative z-10">
                <div className={`p-2 rounded-lg ${activeTagIds.length > 0 ? 'bg-white/20 text-white' : 'bg-sap-primary/10 text-sap-primary'}`}>
                    <Settings size={18} strokeWidth={2.5}/> 
                </div>
                <div>
                    <div className={`text-xs font-bold uppercase tracking-wider ${activeTagIds.length > 0 ? 'text-white/80' : 'text-gray-400'}`}>الإعدادات</div>
                    <div className={`font-black text-sm ${activeTagIds.length > 0 ? 'text-white' : 'text-gray-800'}`}>
                        {activeTagIds.length > 0 
                            ? (activeTagIds.length > 1 ? `تخصيص ${activeTagIds.length} ملصقات` : 'تخصيص الملصق') 
                            : 'الإعدادات العامة'}
                    </div>
                </div>
            </div>
            {activeTagIds.length > 0 && (
                <button onClick={() => setActiveTagIds([])} className="relative z-10 text-[10px] font-bold bg-white text-sap-primary px-3 py-1.5 rounded-full shadow-sm hover:bg-gray-50 transition-colors">
                    عودة للعام
                </button>
            )}
        </div>
        
        <div className="flex border-b border-gray-100 bg-gray-50/80 p-1 gap-1 sticky top-0 z-30 shrink-0">
            <button 
                onClick={() => setSidebarTab('general')}
                className={`flex-1 py-2.5 rounded-xl text-[11px] font-black flex flex-col items-center gap-1 transition-all ${sidebarTab === 'general' ? 'bg-sap-primary text-white shadow-md shadow-sap-primary/20' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}
            >
                <LayoutGrid size={15}/>
                <span>تصميم القالب</span>
            </button>
            <button 
                onClick={() => setSidebarTab('item')}
                className={`flex-1 py-2.5 rounded-xl text-[11px] font-black flex flex-col items-center gap-1 transition-all ${sidebarTab === 'item' ? 'bg-sap-primary text-white shadow-md shadow-sap-primary/20' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}
            >
                <Palette size={15}/>
                <span>تنسيق العناصر</span>
            </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar bg-gray-50/50">
            {sidebarTab === 'general' && (
                <div className="animate-in fade-in duration-200">
                    {/* Quick Add Product Button */}
                    <div className="p-4 bg-white border-b border-gray-100">
                        <button 
                            onClick={() => { setActiveTagIds([]); setShowProductPicker(true); }} 
                            className="w-full py-2.5 bg-sap-primary hover:bg-sap-primary-hover text-white font-black shadow-xs flex items-center justify-center gap-1.5 rounded-lg text-xs transition-all"
                        >
                            <Plus size={15}/> 
                            <span>إضافة منتج جديد للملصقات</span>
                        </button>
                    </div>

                    {/* 1. Structural Templates */}
                    <div className="p-4 bg-white border-b border-gray-100">
                        <div className="text-xs font-black text-gray-800 mb-3 flex items-center gap-1.5">
                            <LayoutTemplate size={14} className="text-sap-primary"/>
                            <span>اختر تصميم وقالب الملصق</span>
                        </div>
                        <div className="grid grid-cols-1 gap-3">
                            {templatesList.map(t => (
                                <button
                                    key={t.id}
                                    onClick={() => {
                                        handleStyleChange('template', t.id);
                                        if (t.id === 'yellow_shelf_label') {
                                            handleStyleChange('backgroundColor', '#fde047');
                                        } else if (t.id === 'big_impact') {
                                            handleStyleChange('backgroundColor', '#1e293b'); // Dark Slate
                                            handleStyleChange('nameBackgroundColor', '#1e293b');
                                            handleStyleChange('priceColor', '#ffffff');
                                            handleStyleChange('currencyColor', '#ffffff');
                                        } else {
                                            handleStyleChange('backgroundColor', '#ffffff');
                                            handleStyleChange('nameBackgroundColor', '#ffffff');
                                            handleStyleChange('priceColor', '#DC2626'); // Default Red
                                            handleStyleChange('currencyColor', '#000000');
                                        }
                                    }}
                                    className={`p-3 border rounded-xl flex items-center gap-3 transition-all duration-200 group ${currentScopeStyles.template === t.id ? 'bg-sap-primary/5 border-sap-primary ring-1 ring-sap-primary shadow-sm' : 'bg-white border-gray-200 hover:border-sap-primary/50 hover:bg-gray-50'}`}
                                >
                                    <div className={`p-2.5 rounded-lg transition-colors ${currentScopeStyles.template === t.id ? 'bg-sap-primary text-white shadow-md shadow-sap-primary/20' : 'bg-gray-100 text-gray-500 group-hover:bg-white group-hover:text-sap-primary'}`}>
                                        <t.icon size={20} />
                                    </div>
                                    <div className="text-right flex-1">
                                        <div className={`font-bold text-sm mb-0.5 ${currentScopeStyles.template === t.id ? 'text-sap-primary' : 'text-gray-700'}`}>{t.name}</div>
                                        <div className="text-[10px] text-gray-400 font-medium">{t.desc}</div>
                                    </div>
                                    {currentScopeStyles.template === t.id && <div className="w-2 h-2 rounded-full bg-sap-primary shadow-sm"></div>}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 2. Page Setup */}
                    <div className="p-4 space-y-4 border-b border-gray-100 bg-white">
                        <div className="text-xs font-black text-gray-800 mb-1 flex items-center gap-1.5">
                            <AppWindow size={14} className="text-sap-primary"/>
                            <span>إعدادات الهوامش والأبعاد</span>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <PropertyRow label="الهامش العلوي">
                                <div className="relative">
                                    <input type="number" step="0.1" value={globalStyles.topMargin} onChange={e => setGlobalStyles({...globalStyles, topMargin: Number(e.target.value)})} className="w-full p-2 border border-gray-200 rounded-lg focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 font-mono text-center text-sm bg-gray-50/50 transition-all" />
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 font-bold pointer-events-none">mm</span>
                                </div>
                            </PropertyRow>
                            <PropertyRow label="الهامش السفلي">
                                <div className="relative">
                                    <input type="number" step="0.1" value={globalStyles.bottomMargin} onChange={e => setGlobalStyles({...globalStyles, bottomMargin: Number(e.target.value)})} className="w-full p-2 border border-gray-200 rounded-lg focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 font-mono text-center text-sm bg-gray-50/50 transition-all" />
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 font-bold pointer-events-none">mm</span>
                                </div>
                            </PropertyRow>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <PropertyRow label="الهامش الأيمن">
                                <div className="relative">
                                    <input type="number" step="0.1" value={globalStyles.rightMargin} onChange={e => setGlobalStyles({...globalStyles, rightMargin: Number(e.target.value)})} className="w-full p-2 border border-gray-200 rounded-lg focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 font-mono text-center text-sm bg-gray-50/50 transition-all" />
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 font-bold pointer-events-none">mm</span>
                                </div>
                            </PropertyRow>
                            <PropertyRow label="الهامش الأيسر">
                                <div className="relative">
                                    <input type="number" step="0.1" value={globalStyles.leftMargin} onChange={e => setGlobalStyles({...globalStyles, leftMargin: Number(e.target.value)})} className="w-full p-2 border border-gray-200 rounded-lg focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 font-mono text-center text-sm bg-gray-50/50 transition-all" />
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 font-bold pointer-events-none">mm</span>
                                </div>
                            </PropertyRow>
                        </div>
                        <PropertyRow label="ارتفاع الملصق">
                            <div className="relative">
                                <input type="number" step="0.1" value={globalStyles.tagHeight} onChange={e => setGlobalStyles({...globalStyles, tagHeight: Number(e.target.value)})} className="w-full p-2 border border-gray-200 rounded-lg focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 font-mono text-center text-sm bg-gray-50/50 transition-all" />
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 font-bold pointer-events-none">mm</span>
                            </div>
                        </PropertyRow>
                        
                        <div className="pt-3 border-t border-dashed border-gray-200">
                            <div onClick={() => logoInputRef.current?.click()} className="h-20 border-2 border-dashed border-gray-300 bg-gray-50/50 flex flex-col items-center justify-center cursor-pointer hover:bg-sap-primary/5 hover:border-sap-primary transition-all rounded-xl group">
                                {globalStyles.logoUrl ? (
                                    <img src={globalStyles.logoUrl} className="h-full object-contain p-2" />
                                ) : (
                                    <>
                                        <div className="p-2 bg-white rounded-full shadow-sm mb-1 group-hover:scale-110 transition-transform">
                                            <ImageIcon size={16} className="text-gray-400 group-hover:text-sap-primary" />
                                        </div>
                                        <span className="text-[10px] font-bold text-gray-500 group-hover:text-sap-primary">تغيير الشعار</span>
                                    </>
                                )}
                                <input type="file" ref={logoInputRef} className="hidden" onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) { const reader = new FileReader(); reader.onload = (re) => setGlobalStyles({...globalStyles, logoUrl: re.target?.result as string}); reader.readAsDataURL(file); }
                                }} />
                            </div>
                        </div>
                    </div>

                    {/* 3. Visibility */}
                    <div className="p-4 space-y-2 border-b border-gray-100 bg-white">
                        <div className="text-xs font-black text-gray-800 mb-2 flex items-center gap-1.5">
                            <Eye size={14} className="text-sap-primary"/>
                            <span>خيارات العرض (إظهار / إخفاء)</span>
                        </div>
                        <label className="flex items-center gap-3 cursor-pointer p-2 hover:bg-gray-50 rounded-lg transition-colors border border-transparent hover:border-gray-100">
                            <div className="relative flex items-center">
                                <input type="checkbox" checked={currentScopeStyles.showLogo} onChange={e => handleStyleChange('showLogo', e.target.checked)} className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-gray-300 shadow-sm checked:border-sap-primary checked:bg-sap-primary focus:ring-2 focus:ring-sap-primary/20 transition-all" />
                                <CheckCircle2 size={10} className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100 transition-opacity" />
                            </div>
                            <span className="font-bold text-xs text-gray-700">إظهار الشعار</span>
                        </label>
                        <label className="flex items-center gap-3 cursor-pointer p-2 hover:bg-gray-50 rounded-lg transition-colors border border-transparent hover:border-gray-100">
                            <div className="relative flex items-center">
                                <input type="checkbox" checked={currentScopeStyles.showUnit} onChange={e => handleStyleChange('showUnit', e.target.checked)} className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-gray-300 shadow-sm checked:border-sap-primary checked:bg-sap-primary focus:ring-2 focus:ring-sap-primary/20 transition-all" />
                                <CheckCircle2 size={10} className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100 transition-opacity" />
                            </div>
                            <span className="font-bold text-xs text-gray-700">إظهار الوحدة</span>
                        </label>
                        <label className="flex items-center gap-3 cursor-pointer p-2 hover:bg-gray-50 rounded-lg transition-colors border border-transparent hover:border-gray-100">
                            <div className="relative flex items-center">
                                <input type="checkbox" checked={currentScopeStyles.showBorder} onChange={e => handleStyleChange('showBorder', e.target.checked)} className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-gray-300 shadow-sm checked:border-sap-primary checked:bg-sap-primary focus:ring-2 focus:ring-sap-primary/20 transition-all" />
                                <CheckCircle2 size={10} className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100 transition-opacity" />
                            </div>
                            <span className="font-bold text-xs text-gray-700">إطار الملصق</span>
                        </label>
                        <div className="border-t border-dashed border-gray-200 my-2"></div>
                        <label className="flex items-center gap-3 cursor-pointer p-2 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100">
                            <div className="relative flex items-center">
                                <input type="checkbox" checked={currentScopeStyles.showOriginalPrice} onChange={e => handleStyleChange('showOriginalPrice', e.target.checked)} className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-red-300 shadow-sm checked:border-red-500 checked:bg-red-500 focus:ring-2 focus:ring-red-500/20 transition-all" />
                                <CheckCircle2 size={10} className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100 transition-opacity" />
                            </div>
                            <span className="font-bold text-xs text-red-600">إظهار السعر السابق</span>
                        </label>
                    </div>
                </div>
            )}

            {sidebarTab === 'item' && (
                <div className="animate-in fade-in duration-200">
                    {/* Item Props */}
                    <div className="p-4 space-y-4 border-b border-gray-100 bg-white min-h-[150px]">
                        <div className="text-xs font-black text-gray-800 mb-1 flex items-center gap-1.5">
                            <SlidersHorizontal size={14} className="text-sap-primary"/>
                            <span>بيانات العنصر المحدد</span>
                        </div>
                        {activeTagIds.length > 1 ? (
                            <div className="text-center py-10 opacity-60 flex flex-col items-center justify-center border-2 border-dashed border-gray-100 rounded-xl bg-gray-50/50">
                                <div className="p-3 bg-white rounded-full shadow-sm mb-3">
                                    <Layers size={20} className="text-gray-400"/>
                                </div>
                                <p className="font-bold text-gray-600 text-sm">تم تحديد {activeTagIds.length} ملصقات</p>
                                <p className="text-[10px] text-gray-400 mt-1">يمكنك تعديل الألوان والخطوط لجميع الملصقات المحددة</p>
                            </div>
                        ) : activeTag ? (
                            <>
                                <div className="mb-2">
                                    <div className="flex justify-between items-center mb-1.5">
                                        <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider">اسم المنتج</label>
                                        <button 
                                            onClick={() => setShowProductPicker(true)}
                                            className="text-[10px] font-bold text-sap-primary hover:bg-sap-primary/10 px-2 py-0.5 rounded transition-colors flex items-center gap-1"
                                        >
                                            <RefreshCw size={10} /> تغيير المنتج
                                        </button>
                                    </div>
                                    <textarea ref={nameInputRef} value={activeTag.name} onChange={e => updateTag(activeTag.id, { name: e.target.value })} className="w-full p-3 border border-gray-200 rounded-lg text-sm h-20 resize-none focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 font-bold transition-all" placeholder="أدخل اسم المنتج..." />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] font-bold text-sap-primary mb-1.5 uppercase tracking-wider">السعر الحالي</label>
                                        <div className="relative">
                                            <input
                                              type="text"
                                              inputMode="decimal"
                                              value={activeTag.price}
                                              onFocus={e => e.target.select()}
                                              onChange={e => handleTagPriceChange(activeTag, e.target.value)}
                                              onBlur={() => handleTagPriceBlur(activeTag)}
                                              className="w-full p-2 border border-sap-primary/30 rounded-lg font-mono font-black text-sap-primary text-center bg-sap-primary/5 focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/20 transition-all"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold text-red-500 mb-1.5 uppercase tracking-wider">السعر السابق</label>
                                        <div className="relative">
                                            <input
                                              type="text"
                                              inputMode="decimal"
                                              value={activeTag.originalPrice || ''}
                                              onFocus={e => e.target.select()}
                                              onChange={e => updateTag(activeTag.id, { originalPrice: e.target.value })}
                                              onBlur={() => handleTagPriceBlur(activeTag)}
                                              className="w-full p-2 border border-red-200 rounded-lg font-mono font-bold text-red-500 text-center bg-red-50 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 transition-all"
                                              placeholder="0.00"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between gap-2 bg-emerald-50/70 border border-emerald-200/80 rounded-lg px-2.5 py-2">
                                    <label className="flex items-center gap-1.5 cursor-pointer select-none">
                                        <input
                                          type="checkbox"
                                          checked={autoSyncProductPrice}
                                          onChange={e => setAutoSyncProductPrice(e.target.checked)}
                                          className="w-3.5 h-3.5 accent-emerald-600 rounded"
                                        />
                                        <span className="text-[10px] font-bold text-emerald-900">حفظ السعر تلقائياً للمنتج</span>
                                    </label>
                                    {findLinkedProduct(activeTag) ? (
                                        <button
                                          type="button"
                                          onClick={() => syncTagPricesToProducts([activeTag], true)}
                                          className="text-[10px] font-black text-emerald-700 hover:text-emerald-900 bg-white border border-emerald-200 px-2 py-0.5 rounded-md shadow-2xs transition-colors"
                                        >
                                          تحديث الآن
                                        </button>
                                    ) : (
                                        <span className="text-[9px] font-bold text-amber-700">غير مرتبط بمنتج</span>
                                    )}
                                </div>
                                {priceSyncStatus && (
                                    <div className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1 flex items-center gap-1.5">
                                        <CheckCircle2 size={12} className="shrink-0" />
                                        <span>{priceSyncStatus}</span>
                                    </div>
                                )}
                                <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="block text-[10px] font-bold text-blue-800 uppercase tracking-wider">سعر الكرتون (اختياري)</label>
                                        <label className="flex items-center gap-1 cursor-pointer">
                                            <input type="checkbox" checked={activeTag.showCartonPrice !== false} onChange={e => updateTag(activeTag.id, { showCartonPrice: e.target.checked })} className="w-3 h-3 accent-blue-600" />
                                            <span className="text-[9px] font-bold text-blue-800">إظهار في الملصق</span>
                                        </label>
                                    </div>
                                    <div className="relative">
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          value={activeTag.cartonPrice || ''}
                                          onFocus={e => e.target.select()}
                                          onChange={e => updateTag(activeTag.id, { cartonPrice: e.target.value })}
                                          onBlur={() => handleTagPriceBlur(activeTag)}
                                          className="w-full p-2 border border-blue-200 rounded-lg font-mono font-bold text-blue-800 text-center bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                                          placeholder="أدخل سعر الكرتون هنا..."
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">الوحدة</label>
                                    <input type="text" value={activeTag.unitName || ''} onChange={e => updateTag(activeTag.id, { unitName: e.target.value })} className="w-full p-2 border border-gray-200 rounded-lg text-center font-bold text-sm focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 transition-all" placeholder="مثال: حبة، كجم..." />
                                </div>
                            </>
                        ) : (
                            <div className="text-center py-10 opacity-60 flex flex-col items-center justify-center border-2 border-dashed border-gray-100 rounded-xl bg-gray-50/50">
                                <div className="p-3 bg-white rounded-full shadow-sm mb-3 animate-bounce">
                                    <MousePointer2 size={20} className="text-gray-400"/>
                                </div>
                                <p className="font-bold text-gray-600 text-sm">حدد ملصقاً في المعاينة لتعديله</p>
                                <p className="text-[10px] text-gray-400 mt-1">انقر على أي ملصق نشط لتعديل محتوياته بدقة</p>
                            </div>
                        )}
                    </div>

                    {/* Colors & Typography */}
                    <div className="p-4 space-y-4 border-b border-gray-100 bg-white">
                        <div className="text-xs font-black text-gray-800 mb-2 flex items-center gap-1.5">
                            <Palette size={14} className="text-sap-primary"/>
                            <span>الألوان والخطوط</span>
                        </div>
                        <PropertyRow label="حجم الاسم">
                            <div className="flex items-center gap-2">
                                 <input type="range" min="8" max="72" value={currentScopeStyles.nameFontSize} onChange={e => handleStyleChange('nameFontSize', Number(e.target.value))} className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                                 <input type="number" value={currentScopeStyles.nameFontSize} onChange={e => handleStyleChange('nameFontSize', Number(e.target.value))} className="w-12 p-1 border border-gray-200 rounded-md text-center text-xs font-bold" />
                            </div>
                        </PropertyRow>
                        <PropertyRow label="حجم السعر">
                            <div className="flex items-center gap-2">
                                 <input type="range" min="12" max="120" value={currentScopeStyles.priceFontSize} onChange={e => handleStyleChange('priceFontSize', Number(e.target.value))} className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                                 <input type="number" value={currentScopeStyles.priceFontSize} onChange={e => handleStyleChange('priceFontSize', Number(e.target.value))} className="w-12 p-1 border border-gray-200 rounded-md text-center text-xs font-bold" />
                            </div>
                        </PropertyRow>
                        <PropertyRow label="حجم الوحدة">
                            <div className="flex items-center gap-2">
                                 <input type="range" min="6" max="36" value={currentScopeStyles.unitFontSize || 12} onChange={e => handleStyleChange('unitFontSize', Number(e.target.value))} className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                                 <input type="number" value={currentScopeStyles.unitFontSize || 12} onChange={e => handleStyleChange('unitFontSize', Number(e.target.value))} className="w-12 p-1 border border-gray-200 rounded-md text-center text-xs font-bold" />
                            </div>
                        </PropertyRow>
                        <PropertyRow label="حجم سعر الكرتون">
                            <div className="flex items-center gap-2">
                                 <input type="range" min="6" max="48" value={currentScopeStyles.cartonPriceFontSize || 10} onChange={e => handleStyleChange('cartonPriceFontSize', Number(e.target.value))} className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                                 <input type="number" value={currentScopeStyles.cartonPriceFontSize || 10} onChange={e => handleStyleChange('cartonPriceFontSize', Number(e.target.value))} className="w-12 p-1 border border-gray-200 rounded-md text-center text-xs font-bold" />
                            </div>
                        </PropertyRow>
                        <PropertyRow label="حجم كود المنتج">
                            <div className="flex items-center gap-2">
                                 <input type="range" min="4" max="48" value={currentScopeStyles.codeFontSize || 12} onChange={e => handleStyleChange('codeFontSize', Number(e.target.value))} className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                                 <input type="number" value={currentScopeStyles.codeFontSize || 12} onChange={e => handleStyleChange('codeFontSize', Number(e.target.value))} className="w-12 p-1 border border-gray-200 rounded-md text-center text-xs font-bold" />
                            </div>
                        </PropertyRow>
                        <PropertyRow label="حجم التاريخ">
                            <div className="flex items-center gap-2">
                                 <input type="range" min="4" max="48" value={currentScopeStyles.dateFontSize || 12} onChange={e => handleStyleChange('dateFontSize', Number(e.target.value))} className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                                 <input type="number" value={currentScopeStyles.dateFontSize || 12} onChange={e => handleStyleChange('dateFontSize', Number(e.target.value))} className="w-12 p-1 border border-gray-200 rounded-md text-center text-xs font-bold" />
                            </div>
                        </PropertyRow>
                        
                        <div className="border-t border-dashed border-gray-200 pt-4 mt-2">
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-3">خصائص العملة</div>
                            <PropertyRow label="حجم الرمز">
                                <input type="number" value={currentScopeStyles.currencySymbolSize || 14} onChange={e => handleStyleChange('currencySymbolSize', Number(e.target.value))} className="w-full p-2 border border-gray-200 rounded-lg text-center text-sm focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 transition-all" />
                            </PropertyRow>
                            <PropertyRow label="الموقع">
                                <select 
                                    value={currentScopeStyles.currencySymbolPosition || 'after'} 
                                    onChange={e => handleStyleChange('currencySymbolPosition', e.target.value)}
                                    className="w-full p-2 border border-gray-200 rounded-lg text-xs font-bold focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 transition-all bg-white"
                                >
                                    <option value="after">بعد السعر (يسار)</option>
                                    <option value="before">قبل السعر (يمين)</option>
                                    <option value="superscript_after">علوي بعد السعر</option>
                                    <option value="superscript_before">علوي قبل السعر</option>
                                </select>
                            </PropertyRow>
                            <PropertyRow label="المسافة">
                                <input type="number" value={currentScopeStyles.currencySymbolMargin || 4} onChange={e => handleStyleChange('currencySymbolMargin', Number(e.target.value))} className="w-full p-2 border border-gray-200 rounded-lg text-center text-sm focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 transition-all" />
                            </PropertyRow>
                        </div>

                        <div className="border-t border-dashed border-gray-200 pt-4 mt-2 space-y-3">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">نوع العملة</span>
                                <select 
                                    value={currentScopeStyles.currencySymbolType} 
                                    onChange={e => handleStyleChange('currencySymbolType', e.target.value)}
                                    className="text-xs p-1.5 border border-gray-200 rounded-lg font-bold focus:border-sap-primary focus:ring-2 focus:ring-sap-primary/10 transition-all bg-white"
                                >
                                    <option value="icon">رمز (أيقونة)</option>
                                    <option value="text">نص (ر.س)</option>
                                    <option value="custom_image">صورة مخصصة</option>
                                </select>
                            </div>
                            
                            {currentScopeStyles.currencySymbolType === 'custom_image' && (
                                <div className="flex items-center justify-between mb-2 p-2 bg-gray-50 rounded-lg border border-gray-100">
                                    <span className="text-[10px] font-bold text-gray-500">صورة العملة</span>
                                    <div className="flex items-center gap-2">
                                        {currentScopeStyles.currencySymbolImage && <img src={currentScopeStyles.currencySymbolImage} className="w-8 h-8 object-contain border border-gray-200 rounded bg-white" />}
                                        <label className="cursor-pointer bg-white hover:bg-gray-50 px-3 py-1.5 rounded-md text-[10px] font-bold border border-gray-200 shadow-sm transition-all">
                                            رفع صورة
                                            <input type="file" className="hidden" onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) { const reader = new FileReader(); reader.onload = (re) => handleStyleChange('currencySymbolImage', re.target?.result as string); reader.readAsDataURL(file); }
                                            }} />
                                        </label>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-3">
                                <div className="flex items-center justify-between p-2 border border-gray-100 rounded-lg hover:border-gray-200 transition-colors">
                                    <span className="text-[10px] font-bold text-gray-600">العملة</span>
                                    <div className="relative w-6 h-6 rounded-full overflow-hidden border border-gray-200 shadow-sm">
                                        <input type="color" value={currentScopeStyles.currencyColor} onChange={e => handleStyleChange('currencyColor', e.target.value)} className="absolute -top-2 -left-2 w-10 h-10 cursor-pointer p-0 border-0" />
                                    </div>
                                </div>
                                <div className="flex items-center justify-between p-2 border border-gray-100 rounded-lg hover:border-gray-200 transition-colors">
                                    <span className="text-[10px] font-bold text-gray-600">المنتج</span>
                                    <div className="relative w-6 h-6 rounded-full overflow-hidden border border-gray-200 shadow-sm">
                                        <input type="color" value={currentScopeStyles.nameColor} onChange={e => handleStyleChange('nameColor', e.target.value)} className="absolute -top-2 -left-2 w-10 h-10 cursor-pointer p-0 border-0" />
                                    </div>
                                </div>
                                <div className="flex items-center justify-between p-2 border border-gray-100 rounded-lg hover:border-gray-200 transition-colors">
                                    <span className="text-[10px] font-bold text-gray-600">السعر</span>
                                    <div className="relative w-6 h-6 rounded-full overflow-hidden border border-gray-200 shadow-sm">
                                        <input type="color" value={currentScopeStyles.priceColor} onChange={e => handleStyleChange('priceColor', e.target.value)} className="absolute -top-2 -left-2 w-10 h-10 cursor-pointer p-0 border-0" />
                                    </div>
                                </div>
                                <div className="flex items-center justify-between p-2 border border-gray-100 rounded-lg hover:border-gray-200 transition-colors">
                                    <span className="text-[10px] font-bold text-gray-600">الوحدة</span>
                                    <div className="relative w-6 h-6 rounded-full overflow-hidden border border-gray-200 shadow-sm">
                                        <input type="color" value={currentScopeStyles.unitColor} onChange={e => handleStyleChange('unitColor', e.target.value)} className="absolute -top-2 -left-2 w-10 h-10 cursor-pointer p-0 border-0" />
                                    </div>
                                </div>
                                <div className="flex items-center justify-between p-2 border border-gray-100 rounded-lg hover:border-gray-200 transition-colors col-span-2">
                                    <span className="text-[10px] font-bold text-gray-600">خلفية السعر</span>
                                    <div className="relative w-6 h-6 rounded-full overflow-hidden border border-gray-200 shadow-sm">
                                        <input type="color" value={currentScopeStyles.backgroundColor} onChange={e => handleStyleChange('backgroundColor', e.target.value)} className="absolute -top-2 -left-2 w-10 h-10 cursor-pointer p-0 border-0" />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Manual Offsets */}
                    <div className="p-4 space-y-4 border-b border-gray-100 bg-white">
                        <div className="text-xs font-black text-gray-800 mb-2 flex items-center gap-1.5">
                            <MousePointer2 size={14} className="text-sap-primary"/>
                            <span>التحكم اليدوي بالإزاحة</span>
                        </div>
                        <div className="text-[10px] text-gray-500 mb-2 bg-blue-50 p-2.5 rounded-lg border border-blue-100">
                            استخدم هذه الأشرطة لتحريك العناصر يميناً/يساراً أو أعلى/أسفل بدقة.
                        </div>
                        
                        <div className="border-t border-dashed border-gray-200 pt-3">
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">إزاحة الشعار</div>
                            <PropertyRow label="أفقي (X)">
                                <input type="range" min="-50" max="50" value={currentScopeStyles.logoOffsetX || 0} onChange={e => handleStyleChange('logoOffsetX', Number(e.target.value))} className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                            </PropertyRow>
                            <PropertyRow label="عمودي (Y)">
                                <input type="range" min="-50" max="50" value={currentScopeStyles.logoOffsetY || 0} onChange={e => handleStyleChange('logoOffsetY', Number(e.target.value))} className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                            </PropertyRow>
                        </div>

                        <div className="border-t border-dashed border-gray-200 pt-3">
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">إزاحة الاسم</div>
                            <PropertyRow label="أفقي (X)">
                                <input type="range" min="-50" max="50" value={currentScopeStyles.nameOffsetX || 0} onChange={e => handleStyleChange('nameOffsetX', Number(e.target.value))} className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                            </PropertyRow>
                            <PropertyRow label="عمودي (Y)">
                                <input type="range" min="-50" max="50" value={currentScopeStyles.nameOffsetY || 0} onChange={e => handleStyleChange('nameOffsetY', Number(e.target.value))} className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                            </PropertyRow>
                        </div>

                        <div className="border-t border-dashed border-gray-200 pt-3">
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">إزاحة السعر الرئيسي</div>
                            <PropertyRow label="أفقي (X)">
                                <input type="range" min="-50" max="50" value={currentScopeStyles.priceOffsetX || 0} onChange={e => handleStyleChange('priceOffsetX', Number(e.target.value))} className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                            </PropertyRow>
                            <PropertyRow label="عمودي (Y)">
                                <input type="range" min="-50" max="50" value={currentScopeStyles.priceOffsetY || 0} onChange={e => handleStyleChange('priceOffsetY', Number(e.target.value))} className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-sap-primary" />
                            </PropertyRow>
                        </div>
                    </div>
                </div>
            )}
        </div>
      </aside>

      {/* Main Canvas */}
      <main className="flex-1 flex flex-col overflow-hidden relative print:hidden">
        <div className="bg-white border-b border-gray-150 flex flex-wrap items-center justify-between px-4 py-2 shrink-0 z-20 shadow-xs relative gap-2 rounded-b-xl mx-2 mt-1">
            
            {/* Left Group: Project Management */}
            <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 bg-gray-50/60 px-2.5 py-1 rounded-lg border border-gray-200/60 focus-within:border-sap-primary/40 focus-within:bg-white transition-all">
                    <FolderOpen size={14} className="text-gray-400" />
                    <input 
                        type="text" 
                        value={listName} 
                        onChange={e => setListName(e.target.value)} 
                        className="bg-transparent border-none text-xs w-36 sm:w-48 focus:ring-0 focus:outline-none font-bold text-gray-800 placeholder-gray-400 p-0" 
                        placeholder="اسم المشروع..." 
                    />
                </div>
                
                <div className="flex items-center gap-0.5 bg-gray-50 border border-gray-200/60 p-0.5 rounded-lg">
                    <button 
                        onClick={handleSaveProject} 
                        disabled={isSaving} 
                        className="flex items-center gap-1 px-2.5 py-1 text-gray-700 hover:text-sap-primary hover:bg-white rounded-md transition-all text-xs font-bold whitespace-nowrap" 
                        title="حفظ المشروع الحالي"
                    >
                        {isSaving ? <Loader2 size={13} className="animate-spin text-sap-primary" /> : <Save size={13} className="text-gray-500 hover:text-sap-primary"/>}
                        <span className="hidden sm:inline">حفظ</span>
                    </button>
                    <div className="w-px h-3.5 bg-gray-200 mx-0.5"></div>
                    <button 
                        onClick={() => openCloneProjectModal(null)} 
                        className="flex items-center gap-1 px-2.5 py-1 text-gray-700 hover:text-sap-primary hover:bg-white rounded-md transition-all text-xs font-bold whitespace-nowrap" 
                        title="حفظ كنسخة جديدة باسم جديد بدون تعديل النسخة الأصلية"
                    >
                        <CopyPlus size={13} className="text-gray-500 hover:text-sap-primary"/>
                        <span className="hidden md:inline">نسخة جديدة</span>
                    </button>
                    <div className="w-px h-3.5 bg-gray-200 mx-0.5"></div>
                    <button 
                        onClick={() => setShowSavedLists(true)} 
                        className="flex items-center gap-1 px-2.5 py-1 text-gray-700 hover:text-sap-primary hover:bg-white rounded-md transition-all text-xs font-bold whitespace-nowrap" 
                        title="الأرشيف والمشاريع المحفوظة"
                    >
                        <FolderOpen size={13} className="text-gray-500 hover:text-sap-primary"/>
                        <span className="hidden sm:inline">الأرشيف</span>
                    </button>
                </div>
            </div>

            {/* Center Group: Tag Actions */}
            {selectedTags.length > 0 && (
                <div className="flex items-center gap-1 bg-gray-50/80 p-0.5 rounded-lg border border-gray-200/60 max-w-full overflow-x-auto custom-scrollbar">
                    <button 
                        onClick={() => {
                            if (activeTagIds.length === selectedTags.length) {
                                setActiveTagIds([]);
                            } else {
                                setActiveTagIds(selectedTags.map(t => t.id));
                            }
                        }}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all text-xs font-bold ${activeTagIds.length === selectedTags.length ? 'bg-white text-indigo-700 shadow-xs border border-indigo-100' : 'text-gray-600 hover:text-gray-800 hover:bg-white'}`}
                        title={activeTagIds.length === selectedTags.length ? "إلغاء التحديد" : "تحديد الكل"}
                    >
                        <CheckCircle2 size={13} className={activeTagIds.length === selectedTags.length ? "text-indigo-600" : "text-gray-400"}/>
                        <span className="hidden sm:inline">{activeTagIds.length === selectedTags.length ? "إلغاء التحديد" : "تحديد الكل"}</span>
                    </button>

                    {activeTagIds.length > 0 && (
                        <>
                            <div className="w-px h-3.5 bg-gray-200 mx-0.5"></div>
                            <button 
                                onClick={() => {
                                    setConfirmDialog({
                                        isOpen: true,
                                        message: `هل أنت متأكد من حذف الملصقات المحددة (${activeTagIds.length})؟`,
                                        onConfirm: () => {
                                            setSelectedTags(prev => prev.filter(t => !activeTagIds.includes(t.id)));
                                            setActiveTagIds([]);
                                            addToast("تم حذف الملصقات المحددة", "success");
                                            setConfirmDialog(null);
                                        }
                                    });
                                }}
                                className="flex items-center gap-1 px-2 py-1 rounded-md text-red-600 hover:bg-red-50 text-xs font-bold transition-all"
                                title="حذف المحددة"
                            >
                                <Trash2 size={13} />
                                <span>حذف المحدد ({activeTagIds.length})</span>
                            </button>
                        </>
                    )}

                    <div className="w-px h-3.5 bg-gray-200 mx-0.5"></div>
                    <button 
                        onClick={() => {
                            setConfirmDialog({
                                isOpen: true,
                                message: 'هل أنت متأكد من مسح جميع الملصقات؟',
                                onConfirm: () => {
                                    setSelectedTags([]); 
                                    setActiveTagIds([]); 
                                    addToast("تم مسح الصفحة", "info");
                                    setConfirmDialog(null);
                                }
                            });
                        }} 
                        className="flex items-center gap-1 px-2.5 py-1 rounded-md text-red-500 hover:bg-red-50 text-xs font-bold transition-all"
                        title="تفريغ الصفحة"
                    >
                        <Trash2 size={13}/>
                        <span className="hidden sm:inline">تفريغ الصفحة</span>
                    </button>

                    {activeTagIds.length === 1 && (
                        <>
                            <div className="w-px h-3.5 bg-gray-200 mx-0.5"></div>
                            <button 
                                onClick={() => {
                                    const currentTag = selectedTags.find(t => t.id === activeTagIds[0]);
                                    if (currentTag) handleDuplicate(currentTag);
                                }}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-md text-blue-600 hover:bg-blue-50 text-xs font-bold transition-all whitespace-nowrap"
                                title="نسخ الملصق والانتقال إليه تلقائياً"
                            >
                                <Copy size={13}/>
                                <span className="hidden sm:inline">نسخ الملصق</span>
                            </button>
                            <div className="w-px h-3.5 bg-gray-200 mx-0.5"></div>
                            <button 
                                onClick={() => {
                                    const currentTag = selectedTags.find(t => t.id === activeTagIds[0]);
                                    if (currentTag) {
                                        const remainingSlots = 16 - selectedTags.length;
                                        if (remainingSlots > 0) {
                                            const newTags = Array.from({ length: remainingSlots }).map(() => ({ ...currentTag, id: generateId() }));
                                            setSelectedTags(prev => [...prev, ...newTags]);
                                            addToast(`تم تعبئة الصفحة بـ ${remainingSlots} ملصق`, "success");
                                        } else {
                                            addToast("الصفحة ممتلئة", "warning");
                                        }
                                    }
                                }}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-md text-emerald-600 hover:bg-emerald-50 text-xs font-bold transition-all"
                                title="تعبئة الشواغر"
                            >
                                <LayoutGrid size={13}/>
                                <span className="hidden sm:inline">تعبئة الشواغر</span>
                            </button>
                        </>
                    )}
                </div>
            )}

            {/* Right Group: View & Print Output */}
            <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 bg-gray-50 border border-gray-200/60 p-0.5 rounded-lg">
                    <button onClick={() => setGlobalStyles(s => ({...s, previewZoom: Math.max(20, s.previewZoom - 10)}))} className="p-1 hover:bg-white hover:shadow-xs rounded text-gray-500 transition-all" title="تصغير"><ZoomOut size={13}/></button>
                    <span className="text-[11px] font-bold w-9 text-center font-mono text-gray-600">{globalStyles.previewZoom}%</span>
                    <button onClick={() => setGlobalStyles(s => ({...s, previewZoom: Math.min(200, s.previewZoom + 10)}))} className="p-1 hover:bg-white hover:shadow-xs rounded text-gray-500 transition-all" title="تكبير"><ZoomIn size={13}/></button>
                </div>
                
                <button
                    onClick={() => {
                        if (autoSyncProductPrice) {
                            void syncTagPricesToProducts(selectedTags, false);
                        }
                        window.print();
                    }}
                    className="flex items-center gap-1.5 px-4 py-1.5 bg-sap-primary hover:bg-sap-primary-hover text-white rounded-lg hover:shadow-md hover:shadow-sap-primary/10 transition-all text-xs font-black shrink-0"
                >
                    <Printer size={13}/> 
                    <span>طباعة الصفحة</span>
                </button>
            </div>
        </div>

        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setActiveTagIds([]);
              setInlineEdit(null);
              setQuickEditTagId(null);
            }
          }}
          className="flex-1 overflow-auto p-4 sm:p-6 md:p-8 relative flex justify-center custom-scrollbar"
          style={{
            backgroundColor: '#f8fafc',
            backgroundImage: 'radial-gradient(#cbd5e1 1.2px, transparent 1.2px)',
            backgroundSize: '20px 20px',
          }}
        >
            <style>{`
                @media print {
                    .print-page {
                        transform: none !important;
                        box-shadow: none !important;
                        border: none !important;
                        margin: 0 !important;
                    }
                }
            `}</style>
            {selectedTags.length === 0 && (
                <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                    <div className="bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-xl border border-gray-200 flex flex-col items-center text-center max-w-sm pointer-events-auto animate-in fade-in zoom-in duration-300">
                        <div className="w-20 h-20 bg-sap-primary/10 text-sap-primary rounded-full flex items-center justify-center mb-4">
                            <TagIcon size={40} />
                        </div>
                        <h3 className="text-xl font-black text-gray-800 mb-2">الصفحة فارغة</h3>
                        <p className="text-gray-500 text-sm mb-6">ابدأ بإضافة منتجات لإنشاء ملصقات الأسعار الخاصة بك. يمكنك إضافة حتى 16 ملصق في الصفحة الواحدة.</p>
                        <button onClick={() => setShowProductPicker(true)} className="w-full py-3 bg-sap-primary text-white font-bold rounded-xl shadow-md hover:bg-sap-primary-hover transition-all flex items-center justify-center gap-2">
                            <Plus size={18} />
                            إضافة منتج الآن
                        </button>
                    </div>
                </div>
            )}
            <div 
              className="bg-white shadow-[0_20px_50px_rgba(15,23,42,0.12)] hover:shadow-[0_25px_60px_rgba(15,23,42,0.18)] transition-all ring-1 ring-black/5 print-page relative"
              style={{
                width: '210mm', height: '297mm', transform: `scale(${globalStyles.previewZoom / 100})`, transformOrigin: 'top center',
                display: 'grid', 
                gridTemplateColumns: `repeat(2, ${labelWidth}mm)`, 
                gridTemplateRows: `repeat(8, ${globalStyles.tagHeight}mm)`,
                boxSizing: 'border-box', 
                paddingTop: `${globalStyles.topMargin}mm`, 
                paddingBottom: `${globalStyles.bottomMargin}mm`,
                paddingLeft: `${globalStyles.leftMargin}mm`, 
                paddingRight: `${globalStyles.rightMargin}mm`,
                border: '1px solid #111827'
              } as any}
            >
                {/* Printable Margin Guideline (Visible Only on Workspace/Screen) */}
                <div 
                  className="absolute border border-dashed border-purple-400/40 pointer-events-none print:hidden flex items-start justify-end p-1 select-none" 
                  style={{
                    top: `${globalStyles.topMargin}mm`,
                    bottom: `${globalStyles.bottomMargin}mm`,
                    left: `${globalStyles.leftMargin}mm`,
                    right: `${globalStyles.rightMargin}mm`,
                    zIndex: 20
                  }}
                >
                    <span className="text-[7px] font-bold bg-purple-100 text-purple-600 px-1 py-0.5 rounded leading-none">مساحة الطباعة</span>
                </div>
                {Array.from({ length: 16 }).map((_, i) => {
                    const tag = selectedTags[i];
                    const s = getEffectiveStyle(tag);
                    const isActive = Boolean(tag && activeTagIds.includes(tag.id));
                    const isSingleActive = Boolean(isActive && activeTagIds.length === 1);
                    const isTopRow = i < 2;
                    return (
                        <div 
                          key={i}
                          ref={(el) => {
                            if (tag) tagElementRefs.current[tag.id] = el;
                          }}
                          onClick={(e) => {
                              e.stopPropagation();
                              if (!tag) {
                                  setActiveTagIds([]);
                                  setInlineEdit(null);
                                  setQuickEditTagId(null);
                                  setShowProductPicker(true);
                                  return;
                              }
                              if (e.ctrlKey || e.metaKey) {
                                  setInlineEdit(null);
                                  setQuickEditTagId(null);
                                  setActiveTagIds(prev => {
                                      const next = prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id];
                                      if (next.length > 0) setSidebarTab('item');
                                      return next;
                                  });
                              } else {
                                  if (!isSingleActive) {
                                      setInlineEdit(null);
                                      setQuickEditTagId(null);
                                      setSidebarTab('item');
                                      setActiveTagIds([tag.id]);
                                  }
                              }
                          }}
                          onDoubleClick={(e) => {
                              if (!tag) return;
                              e.stopPropagation();
                              setActiveTagIds([tag.id]);
                              setSidebarTab('item');
                              setInlineEdit(null);
                              setQuickEditTagId(tag.id);
                          }}
                          className={`relative transition-all duration-200 group overflow-visible ${tag ? 'cursor-pointer hover:shadow-lg border border-gray-100' : 'cursor-pointer'}`}
                          style={{ 
                              width: `${labelWidth}mm`, 
                              height: `${globalStyles.tagHeight}mm`, 
                              boxSizing: 'border-box', 
                              border: tag ? (s.showBorder ? '1px solid #e5e7eb' : '1px dashed #e2e8f0') : 'none', 
                              backgroundColor: tag ? s.backgroundColor : 'transparent',
                              boxShadow: isActive ? '0 0 0 2px #5B21B6, 0 10px 25px -5px rgba(91, 33, 182, 0.25)' : undefined,
                              zIndex: isActive ? 40 : 1
                          }}
                        >
                            {tag ? (
                                <>
                                    {/* Selection/Deselection Toggle Dot */}
                                    <div 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setInlineEdit(null);
                                            setQuickEditTagId(null);
                                            setActiveTagIds(prev => {
                                                const next = prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id];
                                                if (next.length > 0) setSidebarTab('item');
                                                return next;
                                            });
                                        }}
                                        className="absolute top-1.5 right-1.5 z-30 transition-all duration-200 select-none print:hidden cursor-pointer"
                                        title={isActive ? "إلغاء تحديد الملصق" : "تحديد الملصق"}
                                    >
                                        {isActive ? (
                                            <div className="w-5 h-5 rounded-full bg-sap-primary border-2 border-white text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform">
                                                <Check size={10} strokeWidth={3} />
                                            </div>
                                        ) : (
                                            <div className="w-5 h-5 rounded-full border-2 border-gray-300 bg-white hover:border-sap-primary flex items-center justify-center transition-all duration-150 shadow-sm hover:scale-110 opacity-0 group-hover:opacity-100">
                                                <div className="w-1.5 h-1.5 rounded-full bg-gray-300" />
                                            </div>
                                        )}
                                    </div>

                                    <div className={`w-full h-full overflow-hidden ${isSingleActive ? 'pointer-events-auto' : 'pointer-events-none'}`}>
                                        {renderTagLayout(tag, s, isSingleActive)}
                                    </div>

                                    {isSingleActive && (
                                        <div
                                            onClick={(e) => e.stopPropagation()}
                                            className={`absolute left-1/2 -translate-x-1/2 bg-white/95 backdrop-blur-md shadow-2xl rounded-xl flex items-center gap-1 px-2 py-1 border border-gray-200 z-50 print:hidden whitespace-nowrap ${
                                                isTopRow ? 'top-full mt-2' : 'bottom-full mb-2'
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setInlineEdit(null);
                                                    setQuickEditTagId(prev => (prev === tag.id ? null : tag.id));
                                                }}
                                                className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors ${
                                                    quickEditTagId === tag.id
                                                        ? 'bg-sap-primary text-white'
                                                        : 'text-sap-primary hover:bg-sap-primary/10'
                                                }`}
                                                title="تعديل كافة بيانات الملصق مباشرة"
                                            >
                                                <Pencil size={13} />
                                                <span>تعديل</span>
                                            </button>

                                            <div className="w-px h-4 bg-gray-200 mx-0.5"></div>

                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); handleDuplicate(tag); }}
                                                className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg transition-colors"
                                                title="نسخ الملصق والانتقال إليه"
                                            >
                                                <Copy size={14}/>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); setActiveTagIds([tag.id]); setShowProductPicker(true); }}
                                                className="p-1.5 hover:bg-gray-100 text-gray-600 rounded-lg transition-colors"
                                                title="تغيير المنتج من القاعدة"
                                            >
                                                <RefreshCw size={14}/>
                                            </button>
                                            
                                            <div className="w-px h-4 bg-gray-200 mx-0.5"></div>
                                            
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); updateTag(tag.id, { styles: { ...(tag.styles || {}), cartonPriceFontSize: (s.cartonPriceFontSize || 10) + 1 }}); }}
                                                className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg flex items-center transition-colors"
                                                title="تكبير سعر الكرتون"
                                            >
                                                <span className="text-[10px] font-black">A+</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); updateTag(tag.id, { styles: { ...(tag.styles || {}), cartonPriceFontSize: Math.max(4, (s.cartonPriceFontSize || 10) - 1) }}); }}
                                                className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg flex items-center transition-colors"
                                                title="تصغير سعر الكرتون"
                                            >
                                                <span className="text-[10px] font-black">A-</span>
                                            </button>

                                            <div className="w-px h-4 bg-gray-200 mx-0.5"></div>

                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); handleRemove(tag.id); }}
                                                className="p-1.5 hover:bg-red-50 text-red-600 rounded-lg transition-colors"
                                                title="حذف الملصق"
                                            >
                                                <Trash2 size={14}/>
                                            </button>
                                        </div>
                                    )}

                                    {/* On-Label Quick Data Editor Popover */}
                                    {isSingleActive && quickEditTagId === tag.id && (
                                        <div
                                            onClick={(e) => e.stopPropagation()}
                                            onMouseDown={(e) => e.stopPropagation()}
                                            dir="rtl"
                                            className={`absolute left-1/2 -translate-x-1/2 w-[290px] bg-white border border-gray-200 rounded-xl shadow-2xl p-3.5 z-[60] print:hidden space-y-2.5 text-right ${
                                                i >= 10 ? 'bottom-full mb-12' : 'top-full mt-12'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                                                <span className="text-xs font-black text-gray-900 flex items-center gap-1.5">
                                                    <Pencil size={13} className="text-sap-primary" />
                                                    <span>تعديل بيانات الملصق مباشرة</span>
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => setQuickEditTagId(null)}
                                                    className="p-1 text-gray-400 hover:text-gray-700 rounded-md hover:bg-gray-100"
                                                >
                                                    <X size={13} />
                                                </button>
                                            </div>

                                            <div>
                                                <label className="block text-[10px] font-bold text-gray-500 mb-1">اسم الصنف</label>
                                                <input
                                                    type="text"
                                                    autoFocus
                                                    value={tag.name}
                                                    onChange={(e) => updateTag(tag.id, { name: e.target.value })}
                                                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-gray-900 focus:border-sap-primary focus:outline-none"
                                                    placeholder="اسم المنتج..."
                                                />
                                            </div>

                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <label className="block text-[10px] font-bold text-sap-primary mb-1">السعر</label>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={tag.price}
                                                        onFocus={(e) => e.target.select()}
                                                        onChange={(e) => handleTagPriceChange(tag, e.target.value)}
                                                        onBlur={() => void handleTagPriceBlur(tag)}
                                                        className="w-full px-2 py-1.5 border border-sap-primary/30 bg-sap-primary/5 rounded-lg text-xs font-mono font-black text-sap-primary text-center focus:border-sap-primary focus:outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-[10px] font-bold text-blue-700 mb-1">سعر الكرتون</label>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={tag.cartonPrice || ''}
                                                        onFocus={(e) => e.target.select()}
                                                        onChange={(e) => updateTag(tag.id, { cartonPrice: e.target.value, showCartonPrice: true })}
                                                        onBlur={() => void handleTagPriceBlur(tag)}
                                                        className="w-full px-2 py-1.5 border border-blue-200 bg-blue-50/50 rounded-lg text-xs font-mono font-bold text-blue-900 text-center focus:border-blue-500 focus:outline-none"
                                                        placeholder="اختياري"
                                                    />
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <label className="block text-[10px] font-bold text-gray-500 mb-1">الوحدة</label>
                                                    <input
                                                        type="text"
                                                        value={tag.unitName || ''}
                                                        onChange={(e) => updateTag(tag.id, { unitName: e.target.value })}
                                                        className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-center focus:border-sap-primary focus:outline-none"
                                                        placeholder="حبة / كرتون"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-[10px] font-bold text-red-500 mb-1">السعر السابق</label>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={tag.originalPrice || ''}
                                                        onFocus={(e) => e.target.select()}
                                                        onChange={(e) => updateTag(tag.id, { originalPrice: e.target.value })}
                                                        onBlur={() => void handleTagPriceBlur(tag)}
                                                        className="w-full px-2 py-1.5 border border-red-200 bg-red-50/40 rounded-lg text-xs font-mono font-bold text-red-600 text-center focus:border-red-500 focus:outline-none"
                                                        placeholder="0.00"
                                                    />
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setQuickEditTagId(null);
                                                        setShowProductPicker(true);
                                                    }}
                                                    className="text-[11px] font-bold text-gray-600 hover:text-sap-primary flex items-center gap-1"
                                                >
                                                    <RefreshCw size={12} />
                                                    <span>استبدال بمنتج آخر</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        void handleTagPriceBlur(tag);
                                                        setQuickEditTagId(null);
                                                    }}
                                                    className="px-3 py-1 bg-sap-primary text-white rounded-lg text-[11px] font-black"
                                                >
                                                    تم
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div className="w-full h-full border border-dashed border-gray-200 bg-gray-50/40 p-4 flex flex-col items-center justify-center text-gray-400 group-hover:bg-sap-primary/5 group-hover:border-sap-primary/30 group-hover:text-sap-primary transition-all duration-300 print:hidden select-none">
                                    <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-sm border border-gray-100 mb-1 group-hover:scale-110 transition-transform">
                                        <Plus size={16} className="text-gray-400 group-hover:text-sap-primary" />
                                    </div>
                                    <span className="text-[9px] font-bold text-gray-400 group-hover:text-sap-primary transition-colors">موضع فارغ #{i + 1}</span>
                                    <span className="text-[8px] text-gray-300 group-hover:text-sap-primary/60 mt-0.5 transition-colors">انقر لإضافة منتج</span>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
      </main>

      {/* Modals: Saved Lists, Clone Project & Product Picker */}
      {renderCloneProjectModal()}
      {showSavedLists && (
          <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4 sm:p-10 backdrop-blur-sm transition-all">
              <div className="bg-white w-full max-w-[540px] shadow-2xl rounded-2xl overflow-hidden flex flex-col max-h-[80vh]">
                <div className="bg-gray-900 text-white px-5 py-4 flex justify-between items-center text-sm font-black shadow-md">
                    <div className="flex items-center gap-2"><FolderOpen size={18}/> <span>الأرشيف والمشاريع المحفوظة</span></div>
                    <button onClick={() => setShowSavedLists(false)} className="hover:bg-white/20 p-1 rounded-full transition-colors"><X size={16}/></button>
                </div>
                <div className="p-0 overflow-y-auto custom-scrollbar bg-gray-50">
                    {savedLists.length === 0 ? <div className="p-12 text-center text-gray-400 italic flex flex-col items-center gap-2"><FolderOpen size={32} className="opacity-20"/>لا توجد مشاريع محفوظة</div> : (
                        <div className="divide-y divide-gray-100">
                            {savedLists.map(list => (
                                <div key={list.id} onClick={() => loadProject(list)} className="p-4 bg-white hover:bg-sap-highlight/5 cursor-pointer flex justify-between items-center gap-3 group transition-all">
                                    <div className="min-w-0">
                                        <div className="font-bold text-gray-800 text-sm group-hover:text-sap-primary transition-colors truncate">{list.name}</div>
                                        <div className="text-xs text-gray-400 font-mono mt-1 flex items-center gap-1.5 tabular-nums">
                                            <Clock size={10}/>
                                            <span>{new Date(list.date).toLocaleDateString('ar-SA')}</span>
                                            <span>·</span>
                                            <span>{list.tags?.length || 0} ملصق</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); openCloneProjectModal(list); }}
                                            className="flex items-center gap-1 text-gray-600 hover:text-sap-primary hover:bg-sap-highlight/15 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:border-sap-primary/30 transition-all text-xs font-bold whitespace-nowrap"
                                            title="إنشاء نسخة جديدة باسم جديد من هذا المشروع"
                                        >
                                            <CopyPlus size={14}/>
                                            <span>نسخة جديدة</span>
                                        </button>
                                        <button type="button" onClick={(e) => { e.stopPropagation(); deleteProject(list.id); }} className="text-gray-400 hover:text-red-500 hover:bg-red-50 p-2 rounded-lg transition-all" title="حذف المشروع"><Trash2 size={15}/></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
              </div>
          </div>
      )}
      {showProductPicker && (
          <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm transition-all">
             <div className="bg-white w-[600px] shadow-2xl rounded-2xl overflow-hidden flex flex-col max-h-[80vh]">
                <div className="bg-gray-900 text-white px-5 py-4 flex justify-between items-center text-sm font-black shadow-md shrink-0">
                    <div className="flex items-center gap-2"><Search size={18}/> <span>قاعدة البيانات: اختيار منتج</span></div>
                    <button onClick={() => setShowProductPicker(false)} className="hover:bg-white/20 p-1 rounded-full transition-colors"><X size={16}/></button>
                </div>
                
                <div className="p-4 bg-gray-50 border-b border-gray-200 shrink-0">
                    <div className="flex gap-2 mb-3">
                        <div className="relative flex-1">
                            <input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} onKeyDown={handlePickerKeyDown} placeholder="بحث باسم المنتج أو الكود..." className="w-full pl-3 pr-9 py-2.5 border border-gray-300 text-sm focus:border-sap-primary focus:ring-1 focus:ring-sap-primary font-bold rounded-lg shadow-sm" autoFocus />
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" size={16}/>
                        </div>
                        <button onClick={() => addTag()} className="px-4 py-2 bg-white border border-gray-300 hover:border-sap-primary text-xs font-bold hover:bg-sap-highlight hover:text-sap-primary rounded-lg transition-all shadow-sm flex items-center gap-2">
                            <Plus size={16}/>
                            <span>إضافة يدوي</span>
                        </button>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer w-fit">
                        <div className="relative flex items-center">
                            <input type="checkbox" checked={isMultipleAdd} onChange={e => setIsMultipleAdd(e.target.checked)} className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-gray-300 shadow-sm checked:border-sap-primary checked:bg-sap-primary focus:ring-2 focus:ring-sap-primary/20 transition-all" />
                            <CheckCircle2 size={10} className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100 transition-opacity" />
                        </div>
                        <span className="text-xs font-bold text-gray-600">إضافة متعددة (عدم إغلاق النافذة)</span>
                    </label>
                </div>

                <div className="overflow-y-auto bg-white custom-scrollbar flex-1">
                    <table className="w-full text-xs text-right">
                        <thead className="bg-gray-50 text-gray-500 font-bold border-b border-gray-100 sticky top-0 z-10">
                            <tr>
                                <th className="p-4 w-24">الكود</th>
                                <th className="p-4">اسم المنتج</th>
                                <th className="p-4 w-24">سعر الحبة</th>
                                <th className="p-4 w-24">سعر الكرتون</th>
                                <th className="p-4 w-24">الوحدة</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {filteredProducts.map((p, index) => (
                                <tr key={p.id} onClick={() => addTag(p)} className={`cursor-pointer transition-colors group ${pickerSelectedIndex === index + 1 ? 'bg-sap-primary text-white' : 'hover:bg-gray-50'}`}>
                                    <td className={`p-4 font-mono font-bold ${pickerSelectedIndex === index + 1 ? 'text-white' : 'text-sap-primary'}`}>{p.code}</td>
                                    <td className="p-4 font-bold text-sm">{p.name}</td>
                                    <td className={`p-4 font-mono font-black ${pickerSelectedIndex === index + 1 ? 'text-white' : 'text-emerald-700'}`}>{p.price || '0'}</td>
                                    <td className={`p-4 font-mono font-bold ${pickerSelectedIndex === index + 1 ? 'text-white/90' : 'text-blue-700'}`}>{p.cartonPrice || '-'}</td>
                                    <td className={`p-4 ${pickerSelectedIndex === index + 1 ? 'text-white/80' : 'text-gray-400'}`}>{(units.find(u => u.id === p.unitId))?.name}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
             </div>
          </div>
      )}

      {/* Confirm Dialog */}
      {confirmDialog?.isOpen && (
          <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm transition-all">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in duration-200">
                  <div className="p-6 text-center">
                      <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Trash2 size={32} />
                      </div>
                      <h3 className="text-xl font-bold text-gray-800 mb-2">تأكيد الحذف</h3>
                      <p className="text-gray-500">{confirmDialog.message}</p>
                  </div>
                  <div className="flex border-t border-gray-100">
                      <button 
                          onClick={() => setConfirmDialog(null)} 
                          className="flex-1 p-4 text-gray-500 hover:bg-gray-50 font-bold transition-colors"
                      >
                          إلغاء
                      </button>
                      <div className="w-px bg-gray-100"></div>
                      <button 
                          onClick={confirmDialog.onConfirm} 
                          className="flex-1 p-4 text-red-500 hover:bg-red-50 font-bold transition-colors"
                      >
                          حذف
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};
