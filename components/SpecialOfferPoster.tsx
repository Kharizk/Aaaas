import React, { useState, useEffect } from 'react';
import { CurrencySymbolType, OfferTag } from '../types';
import { CurrencySymbolRenderer } from './CurrencySymbolRenderer';

interface SpecialOfferPosterProps {
  tag: OfferTag;
  scaleFactor: number;
  showCuttingBorders: boolean;
  globalBorderColor: string;
  globalBorderWidth: number;
  formatNum: (n: string | number) => string;
  defaultOrgName?: string;
  currencyType: CurrencySymbolType;
  currencyImage?: string | null;
  showUnitGlobal: boolean;
  isPrint?: boolean;
  onUpdateTag?: (updates: Partial<OfferTag>) => void;
}

const splitDualLine = (
  text: string | undefined,
  fallbackAr: string,
  fallbackEn: string
): [string, string] => {
  if (text === '') return ['', ''];
  if (!text || !text.trim()) return [fallbackAr, fallbackEn];
  if (text.includes('|')) {
    const [a, b] = text.split('|').map((s) => s.trim());
    return [a || '', b || ''];
  }
  // Never force fallbackEn (e.g. 'BASHAYER') when user enters a single-language custom name
  return [text.trim(), ''];
};

type PosterPalette = {
  bannerStart: string;
  bannerEnd: string;
  boxTop: string;
  boxMid: string;
  boxBot: string;
  pillStart: string;
  pillEnd: string;
  accentText: string;
  accentSoft: string;
  badgeStroke: string;
  badgeBgTint: string;
  bagBand: string;
  frostTint: string;
  goldMain: string;
  goldLight: string;
  goldDark: string;
};

const getPosterPalette = (primary?: string): PosterPalette => {
  const key = (primary || '').toLowerCase();
  if (key === '#047857' || key === '#006c35') {
    return {
      bannerStart: '#065F46',
      bannerEnd: '#022C22',
      boxTop: '#059669',
      boxMid: '#065F46',
      boxBot: '#022C22',
      pillStart: '#022C22',
      pillEnd: '#064E3B',
      accentText: '#065F46',
      accentSoft: 'rgba(6, 95, 70, 0.08)',
      badgeStroke: '#065F46',
      badgeBgTint: 'rgba(16, 185, 129, 0.08)',
      bagBand: '#065F46',
      frostTint: 'rgba(167, 243, 208, 0.24)',
      goldMain: '#D4AF37',
      goldLight: '#FDE68A',
      goldDark: '#92400E',
    };
  }
  if (key === '#1d4ed8' || key === '#0369a1') {
    return {
      bannerStart: '#1E40AF',
      bannerEnd: '#0F172A',
      boxTop: '#2563EB',
      boxMid: '#1E40AF',
      boxBot: '#172554',
      pillStart: '#0F172A',
      pillEnd: '#1E3A8A',
      accentText: '#1E40AF',
      accentSoft: 'rgba(30, 64, 175, 0.08)',
      badgeStroke: '#1E40AF',
      badgeBgTint: 'rgba(59, 130, 246, 0.08)',
      bagBand: '#1E40AF',
      frostTint: 'rgba(186, 230, 253, 0.34)',
      goldMain: '#D4AF37',
      goldLight: '#FEF08A',
      goldDark: '#92400E',
    };
  }
  if (key === '#1e293b' || key === '#111827') {
    return {
      bannerStart: '#1E293B',
      bannerEnd: '#090D16',
      boxTop: '#334155',
      boxMid: '#1E293B',
      boxBot: '#090D16',
      pillStart: '#991B1B',
      pillEnd: '#7F1D1D',
      accentText: '#0F172A',
      accentSoft: 'rgba(15, 23, 42, 0.07)',
      badgeStroke: '#1E293B',
      badgeBgTint: 'rgba(30, 41, 59, 0.07)',
      bagBand: '#1E293B',
      frostTint: 'rgba(203, 213, 225, 0.32)',
      goldMain: '#D4AF37',
      goldLight: '#FDE68A',
      goldDark: '#78350F',
    };
  }
  // Default Chic Velvet Crimson & Champagne Gold
  return {
    bannerStart: '#B91C1C',
    bannerEnd: '#6B0F1A',
    boxTop: '#C81E2B',
    boxMid: '#99151E',
    boxBot: '#5E0A12',
    pillStart: '#450A0F',
    pillEnd: '#7F1D1D',
    accentText: '#991B1B',
    accentSoft: 'rgba(153, 27, 27, 0.07)',
    badgeStroke: '#991B1B',
    badgeBgTint: 'rgba(185, 28, 28, 0.07)',
    bagBand: '#7F1D1D',
    frostTint: 'rgba(254, 215, 170, 0.28)',
    goldMain: '#D4AF37',
    goldLight: '#FDE68A',
    goldDark: '#92400E',
  };
};

export const SpecialOfferPoster: React.FC<SpecialOfferPosterProps> = ({
  tag,
  scaleFactor,
  showCuttingBorders,
  globalBorderColor,
  globalBorderWidth,
  formatNum,
  defaultOrgName,
  currencyType,
  currencyImage,
  showUnitGlobal,
  isPrint = false,
  onUpdateTag,
}) => {
  const vis = tag.visibility || {};
  const uid = React.useMemo(
    () => tag.id.replace(/[^a-zA-Z0-9_-]/g, '') || 'poster',
    [tag.id]
  );

  const [editingBrand, setEditingBrand] = useState(false);
  const [brandDraft, setBrandDraft] = useState(tag.brandName ?? '');

  useEffect(() => {
    setBrandDraft(tag.brandName ?? '');
  }, [tag.brandName]);

  const showLogoEl = vis.showLogo !== false && tag.showLogo !== false;
  const showTopBannerEl = vis.showTopBanner !== false;
  const showProductNameEl = vis.showProductName !== false;
  const showBarcodeEl = vis.showBarcode !== false;
  const showOfferPriceEl = vis.showOfferPrice !== false;
  const showOriginalPriceEl = vis.showOriginalPrice !== false && !tag.hideOriginalPrice;
  const showCartonPriceEl = vis.showCartonPrice !== false && tag.showCartonPrice !== false;
  const showUnitEl = showUnitGlobal && vis.showUnit !== false;
  const showDiscountBadgeEl = vis.showDiscountBadge !== false;
  const showCurrencyEl = vis.showCurrency !== false;
  const showTaxTextEl = vis.showTaxText !== false;
  const showFooterEl = vis.showFooter !== false;
  const showPriceBoxEl = vis.showPriceBox !== false;

  const palette = getPosterPalette(tag.customColors?.primary);

  const u = Math.max(0.28, scaleFactor);
  const titleMul = (tag.customColors?.nameFontSize || 40) / 40;
  const priceMul = (tag.customColors?.priceFontSize || 80) / 80;
  const discMul = (tag.customColors?.discountFontSize || 35) / 35;
  const decMul = (tag.customColors?.decimalFontSize || 35) / 35;
  const origMul = (tag.customColors?.originalPriceFontSize || 30) / 30;
  const taxMul = (tag.customColors?.taxFontSize || 12) / 12;

  const px = (base: number) => `${(base * u).toFixed(2)}px`;

  const displayOfferPrice = formatNum(tag.offerPrice || '100');
  const [priceMain, rawDec] = displayOfferPrice.includes('.')
    ? displayOfferPrice.split('.')
    : [displayOfferPrice, ''];
  const hasNonZeroDec = Boolean(rawDec && rawDec !== '00' && rawDec !== '٠٠');

  const displayOriginalPrice = formatNum(tag.originalPrice);
  const hasOriginalPrice =
    showOriginalPriceEl &&
    Boolean(tag.originalPrice) &&
    tag.originalPrice !== '0' &&
    tag.originalPrice !== '0.00';

  const perPieceVal = tag.perPiecePrice?.trim() || (tag.cartonPrice ? tag.cartonPrice : '');
  const displayPerPiece = perPieceVal ? formatNum(perPieceVal) : '';
  const [perPieceAr, perPieceEn] = splitDualLine(tag.perPieceLabel, 'للحبة', 'PER PIECE');

  const [bannerAr, bannerEn] = splitDualLine(
    tag.topBannerText && tag.topBannerText !== 'العروض معك تفرق'
      ? tag.topBannerText
      : 'عرض خاص | SPECIAL OFFER',
    'عرض خاص',
    'SPECIAL OFFER'
  );

  const [subRibbonAr, subRibbonEn] = splitDualLine(
    tag.discountText && tag.discountText !== 'خصم 10%'
      ? tag.discountText
      : 'لوقت محدود فقط! | FOR A LIMITED TIME ONLY!',
    'لوقت محدود فقط!',
    'FOR A LIMITED TIME ONLY!'
  );

  const [specialLblAr, specialLblEn] = splitDualLine(
    tag.specialPriceLabel,
    'السعر الخاص',
    'SPECIAL PRICE'
  );

  // Product Company Name — strictly decoupled from supermarket orgName & shown ONCE
  const rawBrand = tag.brandName !== undefined ? tag.brandName : 'بشاير | BASHAYER';
  const hasBrand = Boolean(rawBrand && rawBrand.trim());
  const [brandAr, brandEn] = hasBrand
    ? splitDualLine(rawBrand, 'بشاير', '')
    : ['', ''];

  const [brandTagAr, brandTagEn] = splitDualLine(
    tag.brandSubtitle,
    'جودة تستحق الثقة',
    'QUALITY YOU CAN TRUST'
  );

  // Store name in top-left crest ONLY if distinct from product company name (zero duplication)
  const cleanStoreName = (defaultOrgName || '').trim();
  const normalizedBrand = rawBrand.split('|')[0].trim().toLowerCase();
  const showStoreNameInHeader =
    Boolean(cleanStoreName) && cleanStoreName.toLowerCase() !== normalizedBrand;

  const weightVal = formatNum(
    tag.weightBadgeValue?.trim() || tag.offerQuantity?.trim() || '700'
  );
  const [weightUnitAr, weightUnitEn] = splitDualLine(
    tag.weightBadgeUnit?.trim() || tag.unitName?.trim() || 'جرام | GRAM',
    tag.unitName?.trim() || 'جرام',
    tag.unitName ? '' : 'GRAM'
  );

  const bgColor = tag.customColors?.background || '#FAF8F5';
  const bgOpacityVal = (tag.bgOpacity ?? 100) / 100;
  const bgOverlayDarkVal = (tag.bgOverlayDarkness ?? 0) / 100;

  const commitBrandEdit = () => {
    setEditingBrand(false);
    if (onUpdateTag && brandDraft !== (tag.brandName ?? '')) {
      onUpdateTag({ brandName: brandDraft.trim() });
    }
  };

  return (
    <div
      className={`w-full h-full flex flex-col relative overflow-hidden select-none ${
        showCuttingBorders ? 'border-dashed' : ''
      }`}
      dir="rtl"
      style={{
        backgroundColor: bgColor,
        border: `${globalBorderWidth}px solid ${globalBorderColor}`,
        borderStyle: showCuttingBorders ? 'dashed' : 'solid',
        fontFamily: "'Cairo', 'Tajawal', sans-serif",
      }}
    >
      {/* 1. LUXURY STUDIO ALABASTER & ARCHITECTURAL DEPTH LAYER */}
      {tag.customBackgroundImage ? (
        <>
          <div
            className="absolute inset-0 bg-cover bg-center z-0 pointer-events-none"
            style={{
              backgroundImage: `url(${tag.customBackgroundImage})`,
              opacity: bgOpacityVal,
            }}
          />
          {bgOverlayDarkVal > 0 && (
            <div
              className="absolute inset-0 bg-black z-0 pointer-events-none"
              style={{ opacity: bgOverlayDarkVal }}
            />
          )}
        </>
      ) : (
        <div
          className="absolute inset-0 z-0 pointer-events-none overflow-hidden"
          style={{
            background:
              'radial-gradient(ellipse at 72% 28%, #FFFFFF 0%, #FAF8F4 44%, #F2EFE9 80%, #E7E2D8 100%)',
          }}
        >
          {/* Studio Spotlight Glow Behind Product */}
          <div
            className="absolute top-[14%] right-[4%] w-[54%] h-[64%] rounded-full opacity-95 blur-2xl"
            style={{
              background: `radial-gradient(circle, rgba(255,255,255,1) 15%, ${palette.frostTint} 62%, transparent 100%)`,
            }}
          />

          {/* Warm Marble / Travertine Countertop Horizon */}
          <div
            className="absolute bottom-0 inset-x-0 h-[25%]"
            style={{
              background:
                'linear-gradient(180deg, rgba(231,226,216,0) 0%, rgba(214,205,190,0.34) 48%, rgba(192,179,160,0.48) 100%)',
            }}
          />
          <div
            className="absolute bottom-[25%] inset-x-0"
            style={{
              height: px(1),
              background:
                'linear-gradient(90deg, transparent 5%, rgba(180,142,75,0.22) 50%, transparent 95%)',
            }}
          />

          {/* Subtle Editorial Champagne Inset Frame */}
          <div
            className="absolute pointer-events-none"
            style={{
              inset: px(9),
              border: `${px(1)} solid rgba(180, 142, 75, 0.28)`,
              borderRadius: px(14),
            }}
          />

          {/* Fine Crisp Corner Geometric Ornaments */}
          <svg
            viewBox="0 0 40 40"
            className="absolute opacity-45"
            style={{ top: px(11), right: px(11), width: px(22), height: px(22) }}
            fill="none"
          >
            <path d="M40 2 H10 L2 10 V40" stroke={palette.goldMain} strokeWidth="1.8" />
          </svg>
          <svg
            viewBox="0 0 40 40"
            className="absolute opacity-45"
            style={{ bottom: px(11), left: px(11), width: px(22), height: px(22) }}
            fill="none"
          >
            <path d="M0 38 H30 L38 30 V0" stroke={palette.goldMain} strokeWidth="1.8" />
          </svg>
        </div>
      )}

      {/* 2. MAIN POSTER STAGE */}
      <div
        className="relative z-10 flex-1 flex flex-col justify-between h-full"
        style={{ padding: `${px(22)} ${px(24)} ${px(16)}` }}
      >
        {/* TOP HEADER: Right = Editorial Offer Banner | Left = Supermarket / Quality Seal (NO company duplication) */}
        <div
          className="flex items-center justify-between w-full shrink-0"
          style={{ gap: px(16) }}
        >
          {/* TOP-RIGHT: Architectural Velvet Banner + Champagne Gold Sub-Ribbon */}
          {showTopBannerEl ? (
            <div
              className="relative flex flex-col items-start shrink-0"
              style={{ width: '56%' }}
            >
              {/* Main Velvet Ribbon */}
              <div
                className="w-full relative z-10 flex flex-col items-center justify-center text-center overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${palette.bannerStart} 0%, ${palette.bannerEnd} 100%)`,
                  borderRadius: `${px(16)} ${px(4)} ${px(16)} ${px(4)}`,
                  padding: `${px(10)} ${px(18)} ${px(13)}`,
                  border: `${px(1.2)} solid rgba(253, 230, 138, 0.48)`,
                  boxShadow: '0 14px 28px rgba(15, 23, 42, 0.16), inset 0 1px 0 rgba(255,255,255,0.22)',
                }}
              >
                {/* Top Metallic Accent Rule */}
                <div
                  className="absolute top-0 inset-x-0"
                  style={{
                    height: px(2.5),
                    background: `linear-gradient(90deg, transparent 5%, ${palette.goldLight} 50%, transparent 95%)`,
                  }}
                />
                <div
                  className="font-black text-white leading-tight tracking-tight relative z-10"
                  style={{
                    fontSize: `${42 * u * discMul}px`,
                    textShadow: '0 2px 8px rgba(0,0,0,0.22)',
                  }}
                >
                  {formatNum(bannerAr)}
                </div>
                {bannerEn && (
                  <div
                    className="font-extrabold uppercase tracking-[0.22em] leading-none relative z-10"
                    style={{
                      color: palette.goldLight,
                      fontSize: `${15.5 * u * discMul}px`,
                      marginTop: px(4),
                    }}
                  >
                    {bannerEn}
                  </div>
                )}
              </div>

              {/* Interlocked Brushed Champagne Gold Sub-Ribbon */}
              {showDiscountBadgeEl && (
                <div
                  className="relative z-20 self-center flex flex-col items-center justify-center text-center"
                  style={{
                    width: '86%',
                    marginTop: `-${px(8)}`,
                    background:
                      'linear-gradient(90deg, #C89D3C 0%, #FDE047 32%, #FEF9C3 50%, #FDE047 68%, #C89D3C 100%)',
                    borderRadius: px(999),
                    padding: `${px(4.5)} ${px(14)}`,
                    border: `${px(1.2)} solid rgba(255, 255, 255, 0.78)`,
                    boxShadow: '0 6px 14px rgba(120, 53, 15, 0.22)',
                  }}
                >
                  <div
                    className="font-black text-[#451A03] leading-tight"
                    style={{ fontSize: `${13.5 * u * discMul}px` }}
                  >
                    {formatNum(subRibbonAr)}
                  </div>
                  {subRibbonEn && (
                    <div
                      className="font-extrabold text-[#451A03]/85 uppercase tracking-[0.14em] leading-none"
                      style={{
                        fontSize: `${8.5 * u * discMul}px`,
                        marginTop: px(1.5),
                      }}
                    >
                      {subRibbonEn}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div style={{ width: '56%' }} />
          )}

          {/* TOP-LEFT: Supermarket Logo or Refined Quality Selection Crest (NEVER duplicates Product Company Name) */}
          {showLogoEl && (
            <div
              className="flex flex-col items-center justify-center text-center shrink-0"
              style={{ width: '40%' }}
            >
              {tag.customLogoImage ? (
                <div
                  className="flex items-center justify-center bg-white/85 border border-amber-900/10 shadow-xs"
                  style={{
                    padding: `${px(6)} ${px(12)}`,
                    borderRadius: px(14),
                    maxHeight: px(102),
                  }}
                >
                  <img
                    src={tag.customLogoImage}
                    alt={cleanStoreName || 'شعار المتجر'}
                    className="object-contain"
                    style={{ maxHeight: px(88), maxWidth: '100%' }}
                  />
                </div>
              ) : (
                <div
                  className="w-full flex flex-col items-center justify-center bg-white/75 backdrop-blur-xs"
                  style={{
                    borderRadius: px(14),
                    border: `${px(1)} solid rgba(180, 142, 75, 0.35)`,
                    padding: `${px(10)} ${px(12)}`,
                    boxShadow: '0 6px 18px rgba(15, 23, 42, 0.05)',
                  }}
                >
                  {/* Minimalist Gold Diamond Quality Mark */}
                  <div className="flex items-center justify-center w-full" style={{ gap: px(8) }}>
                    <span
                      className="flex-1"
                      style={{
                        height: px(1),
                        background:
                          'linear-gradient(90deg, transparent 0%, rgba(180,142,75,0.6) 100%)',
                      }}
                    />
                    <svg
                      viewBox="0 0 28 28"
                      style={{ width: px(22), height: px(22) }}
                      fill="none"
                    >
                      <polygon
                        points="14,2 26,14 14,26 2,14"
                        stroke={palette.goldMain}
                        strokeWidth="1.6"
                        fill={palette.accentSoft}
                      />
                      <circle cx="14" cy="14" r="3.5" fill={palette.goldMain} />
                    </svg>
                    <span
                      className="flex-1"
                      style={{
                        height: px(1),
                        background:
                          'linear-gradient(90deg, rgba(180,142,75,0.6) 0%, transparent 100%)',
                      }}
                    />
                  </div>

                  {showStoreNameInHeader && (
                    <div
                      className="font-black text-slate-800 leading-tight truncate max-w-full"
                      style={{ fontSize: `${17 * u}px`, marginTop: px(4) }}
                    >
                      {cleanStoreName}
                    </div>
                  )}

                  {brandTagAr && (
                    <div
                      className="font-extrabold leading-tight"
                      style={{
                        color: palette.accentText,
                        fontSize: `${12.5 * u}px`,
                        marginTop: showStoreNameInHeader ? px(2) : px(4),
                      }}
                    >
                      {brandTagAr}
                    </div>
                  )}
                  {brandTagEn && (
                    <div
                      className="font-bold text-slate-500 uppercase tracking-[0.14em] leading-tight"
                      style={{ fontSize: `${7.8 * u}px`, marginTop: px(2) }}
                    >
                      {brandTagEn}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* MIDDLE TWO-COLUMN HERO BODY */}
        <div
          className="flex-1 grid grid-cols-12 items-center relative"
          style={{ gap: px(14), marginTop: px(6) }}
        >
          {/* RIGHT COLUMN (in RTL): CHIC STUDIO PRODUCT SHOWCASE ON WALNUT & BRASS PEDESTAL */}
          <div className="col-span-6 h-full flex flex-col items-center justify-end relative">
            {tag.customProductImage ? (
              <div className="relative w-full h-full flex flex-col items-center justify-center">
                <img
                  src={tag.customProductImage}
                  alt={tag.name}
                  className="max-h-[82%] max-w-[94%] object-contain drop-shadow-[0_24px_28px_rgba(15,23,42,0.24)] relative z-10"
                />
                {/* Sleek Walnut & Champagne Brass Pedestal */}
                <div
                  className="w-[88%] rounded-full relative"
                  style={{
                    height: px(20),
                    marginTop: `-${px(8)}`,
                    background:
                      'linear-gradient(90deg, #3D1F0D 0%, #7C411E 35%, #9A5528 65%, #2D1508 100%)',
                    borderTop: `${px(1.5)} solid rgba(253, 230, 138, 0.55)`,
                    borderBottom: `${px(4)} solid #241005`,
                    boxShadow: '0 14px 24px rgba(15, 23, 42, 0.22)',
                  }}
                />
              </div>
            ) : (
              /* Refined Studio Vector Package (Zero Duplicated Company Name Inside Bag) */
              <svg
                viewBox="0 0 360 445"
                className="w-full h-full max-h-[97%] overflow-visible drop-shadow-[0_18px_28px_rgba(15,23,42,0.20)]"
              >
                <defs>
                  <linearGradient id={`bagWhiteFrost-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#CBD5E1" />
                    <stop offset="22%" stopColor="#F8FAFC" />
                    <stop offset="50%" stopColor="#FFFFFF" />
                    <stop offset="82%" stopColor="#F1F5F9" />
                    <stop offset="100%" stopColor="#94A3B8" />
                  </linearGradient>
                  <linearGradient id={`bagBellyAccent-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#7C2D12" />
                    <stop offset="24%" stopColor="#C2410C" />
                    <stop offset="52%" stopColor="#EA580C" />
                    <stop offset="82%" stopColor="#9A3412" />
                    <stop offset="100%" stopColor="#581C0C" />
                  </linearGradient>
                  <linearGradient id={`bagRoyalBand-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#450A0F" />
                    <stop offset="50%" stopColor={palette.bagBand} />
                    <stop offset="100%" stopColor="#450A0F" />
                  </linearGradient>
                  <linearGradient id={`walnutBoard-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#3B1A0A" />
                    <stop offset="30%" stopColor="#7C401E" />
                    <stop offset="65%" stopColor="#9A5428" />
                    <stop offset="100%" stopColor="#2A1105" />
                  </linearGradient>
                  <linearGradient id={`iceCubeGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                    <stop offset="45%" stopColor="#BAE6FD" stopOpacity="0.68" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                  </linearGradient>
                  <radialGradient id={`bagGlow-${uid}`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Ambient Shadow Under Walnut Board */}
                <ellipse cx="180" cy="420" rx="164" ry="18" fill="#0F172A" opacity="0.20" />

                {/* Sleek Walnut Board with Brass Rim */}
                <ellipse cx="180" cy="406" rx="160" ry="24" fill="#2A1105" />
                <ellipse
                  cx="180"
                  cy="399"
                  rx="158"
                  ry="23"
                  fill={`url(#walnutBoard-${uid})`}
                  stroke="#D4AF37"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                />
                <ellipse cx="180" cy="395" rx="146" ry="18" fill="#B46228" opacity="0.32" />

                {/* Bag Fanned Neck & Clip */}
                <path
                  d="M144 20 C162 4, 200 6, 218 22 C209 46, 196 64, 186 76 L174 76 C164 64, 151 46, 144 20 Z"
                  fill={`url(#bagWhiteFrost-${uid})`}
                />
                <path
                  d="M162 18 L175 68 M182 14 L180 68 M198 18 L185 68"
                  stroke="#CBD5E1"
                  strokeWidth="1.5"
                  opacity="0.7"
                />
                <rect
                  x="168"
                  y="69"
                  width="24"
                  height="9"
                  rx="4.5"
                  fill="#F8FAFC"
                  stroke="#D4AF37"
                  strokeWidth="1.4"
                />

                {/* Frosted Packaging Body */}
                <path
                  d="M170 77 C118 114, 66 184, 62 266 C58 328, 76 378, 108 387 C144 395, 218 395, 254 387 C286 378, 302 328, 298 266 C294 184, 242 114, 190 77 Z"
                  fill={`url(#bagWhiteFrost-${uid})`}
                />

                {/* Warm Copper-Terracotta Lower Pouch */}
                <path
                  d="M66 234 C125 247, 235 247, 294 234 C300 282, 294 366, 254 386 C218 395, 144 395, 108 386 C68 366, 60 282, 66 234 Z"
                  fill={`url(#bagBellyAccent-${uid})`}
                />

                {/* Signature Accent Belt with Fine Gold Hairlines */}
                <path
                  d="M64 287 C125 297, 235 297, 296 287 L295 327 C235 337, 125 337, 65 327 Z"
                  fill={`url(#bagRoyalBand-${uid})`}
                />
                <path
                  d="M64 287 C125 297, 235 297, 296 287"
                  fill="none"
                  stroke="#FDE68A"
                  strokeWidth="1.2"
                  opacity="0.75"
                />
                <path
                  d="M65 327 C125 337, 235 337, 295 327"
                  fill="none"
                  stroke="#FDE68A"
                  strokeWidth="1.2"
                  opacity="0.75"
                />

                {/* Specular Gloss Highlights */}
                <ellipse cx="145" cy="180" rx="34" ry="88" fill={`url(#bagGlow-${uid})`} opacity="0.65" />
                <path
                  d="M95 155 Q86 230 92 340"
                  stroke="#FFFFFF"
                  strokeWidth="5"
                  strokeLinecap="round"
                  fill="none"
                  opacity="0.22"
                />
                <path
                  d="M254 150 Q268 230 264 335"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  fill="none"
                  opacity="0.16"
                />

                {/* Minimalist Poultry Emblem on Frosted Window */}
                <g transform="translate(132, 134) scale(0.95)">
                  <path
                    d="M28 54 C20 46, 18 31, 28 24 C34 19, 43 21, 50 15 C52 8, 59 5, 64 8 C67 3, 74 4, 76 11 C81 9, 86 14, 83 20 C88 22, 87 28, 80 31 C84 42, 74 58, 54 61 C41 63, 33 58, 28 54 Z"
                    fill="#EA580C"
                  />
                  <path
                    d="M38 38 C46 50, 62 49, 68 37"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />
                  <circle cx="69" cy="20" r="2.8" fill="#FFFFFF" />
                </g>

                {/* Clean Packaging Label (NO duplicated company name here!) */}
                <text
                  x="180"
                  y="256"
                  textAnchor="middle"
                  fill="#FDE68A"
                  fontSize="11"
                  fontWeight="800"
                  letterSpacing="2"
                >
                  PREMIUM SELECTION
                </text>
                <text x="180" y="276" textAnchor="middle" fill="#FFFFFF" fontSize="19" fontWeight="900">
                  {tag.name || 'دجاج كامل مجمد'}
                </text>
                <text x="180" y="311" textAnchor="middle" fill="#FFFFFF" fontSize="13.5" fontWeight="800">
                  {tag.productSubtitle || 'WHOLE FROZEN CHICKEN'}
                </text>
                <text x="180" y="346" textAnchor="middle" fill="#FEF3C7" fontSize="15" fontWeight="900">
                  {weightVal}g
                </text>

                {/* Clean Info Seal on Bag */}
                <rect x="131" y="355" width="98" height="29" rx="5" fill="#FFFFFF" opacity="0.95" />
                <text x="180" y="367" textAnchor="middle" fill="#0F172A" fontSize="7.5" fontWeight="900">
                  طازج ومجمد • حلال 100%
                </text>
                <text x="180" y="378" textAnchor="middle" fill="#475569" fontSize="6.6" fontWeight="700">
                  مذبوح حسب الشريعة الإسلامية
                </text>

                {/* Subtle Ice Crystal Badges */}
                <circle cx="271" cy="298" r="14" fill="#F0F9FF" stroke="#38BDF8" strokeWidth="1.5" />
                <text x="271" y="302" textAnchor="middle" fill="#0284C7" fontSize="11.5" fontWeight="900">
                  ❄
                </text>

                <circle cx="93" cy="348" r="14" fill="rgba(255,255,255,0.14)" stroke="#FDE68A" strokeWidth="1.4" />
                <text x="93" y="348" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="900">
                  حلال
                </text>
                <text x="93" y="356.5" textAnchor="middle" fill="#FDE68A" fontSize="5.8" fontWeight="800">
                  HALAL
                </text>

                {/* Crystal Ice Cubes */}
                <g transform="translate(226, 355)">
                  <polygon
                    points="10,20 36,7 58,21 32,34"
                    fill={`url(#iceCubeGrad-${uid})`}
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="10,20 32,34 32,57 10,43"
                    fill="#BAE6FD"
                    opacity="0.78"
                    stroke="#FFFFFF"
                    strokeWidth="1"
                  />
                  <polygon
                    points="32,34 58,21 58,44 32,57"
                    fill="#38BDF8"
                    opacity="0.52"
                    stroke="#FFFFFF"
                    strokeWidth="1"
                  />
                </g>
                <g transform="translate(274, 344) rotate(12)">
                  <polygon
                    points="8,16 30,6 48,18 26,28"
                    fill={`url(#iceCubeGrad-${uid})`}
                    stroke="#FFFFFF"
                    strokeWidth="1.1"
                  />
                  <polygon
                    points="8,16 26,28 26,48 8,36"
                    fill="#E0F2FE"
                    opacity="0.82"
                    stroke="#FFFFFF"
                    strokeWidth="0.9"
                  />
                  <polygon
                    points="26,28 48,18 48,38 26,48"
                    fill="#7DD3FC"
                    opacity="0.6"
                    stroke="#FFFFFF"
                    strokeWidth="0.9"
                  />
                </g>
              </svg>
            )}
          </div>

          {/* LEFT COLUMN (in RTL): PRODUCT COMPANY SIGNATURE + TITLE + LUXURY PRICE VAULT + PLATTER */}
          <div
            className="col-span-6 h-full flex flex-col justify-center items-center text-center"
            style={{ gap: px(10) }}
          >
            {/* SINGLE PRODUCT COMPANY NAME LOCKUP (With Optional Inline Click-to-Edit) */}
            {(hasBrand || (!isPrint && onUpdateTag)) && (
              <div className="w-full flex flex-col items-center">
                {editingBrand && !isPrint && onUpdateTag ? (
                  <div
                    className="flex items-center gap-1 bg-white border border-amber-500 rounded-lg shadow-sm"
                    style={{ padding: `${px(3)} ${px(8)}` }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={brandDraft}
                      onChange={(e) => setBrandDraft(e.target.value)}
                      onBlur={commitBrandEdit}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitBrandEdit();
                        if (e.key === 'Escape') {
                          setBrandDraft(tag.brandName ?? '');
                          setEditingBrand(false);
                        }
                      }}
                      placeholder="اسم الشركة المنتجة..."
                      className="text-center font-black text-slate-800 outline-none bg-transparent"
                      style={{ fontSize: `${15 * u}px`, minWidth: px(120) }}
                    />
                  </div>
                ) : hasBrand ? (
                  <div
                    onClick={(e) => {
                      if (!isPrint && onUpdateTag) {
                        e.stopPropagation();
                        setEditingBrand(true);
                      }
                    }}
                    title={!isPrint && onUpdateTag ? 'اضغط لتغيير اسم الشركة للمنتج' : undefined}
                    className={`group/brand inline-flex flex-col items-center ${
                      !isPrint && onUpdateTag ? 'cursor-text hover:opacity-85 transition-opacity' : ''
                    }`}
                  >
                    <div className="flex items-center justify-center" style={{ gap: px(8) }}>
                      <span
                        style={{
                          width: px(22),
                          height: px(1.5),
                          background: `linear-gradient(90deg, transparent, ${palette.goldMain})`,
                        }}
                      />
                      <span
                        className="font-black tracking-wide leading-none"
                        style={{
                          color: palette.accentText,
                          fontSize: `${19 * u}px`,
                        }}
                      >
                        {brandAr}
                      </span>
                      <span
                        style={{
                          width: px(22),
                          height: px(1.5),
                          background: `linear-gradient(90deg, ${palette.goldMain}, transparent)`,
                        }}
                      />
                    </div>
                    {brandEn && (
                      <span
                        className="font-extrabold uppercase tracking-[0.2em] text-slate-500 leading-none"
                        style={{ fontSize: `${9.5 * u}px`, marginTop: px(3) }}
                      >
                        {brandEn}
                      </span>
                    )}
                  </div>
                ) : !isPrint && onUpdateTag ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingBrand(true);
                    }}
                    className="opacity-45 hover:opacity-100 text-slate-500 border border-dashed border-slate-300 rounded-md transition-opacity font-bold"
                    style={{ fontSize: `${10 * u}px`, padding: `${px(2)} ${px(8)}` }}
                  >
                    + إضافة اسم شركة المنتج
                  </button>
                ) : null}
              </div>
            )}

            {/* Product Name & Subtitle */}
            {showProductNameEl && (
              <div className="w-full flex flex-col items-center">
                <h2
                  className="font-black text-[#0F172A] leading-tight line-clamp-2"
                  style={{
                    fontSize: `${30 * u * titleMul}px`,
                    wordBreak: 'break-word',
                  }}
                >
                  {tag.name || 'دجاج كامل مجمد'}
                </h2>
                {tag.productSubtitle !== '' && (
                  <div
                    className="font-bold text-slate-500 uppercase tracking-[0.14em] leading-tight"
                    style={{
                      fontSize: `${12.5 * u * titleMul}px`,
                      marginTop: px(3),
                    }}
                  >
                    {tag.productSubtitle || 'WHOLE FROZEN CHICKEN'}
                  </div>
                )}
                {showBarcodeEl && tag.productId && (
                  <div
                    className="font-mono font-bold text-slate-400"
                    style={{ fontSize: px(9), marginTop: px(2) }}
                  >
                    CODE: {formatNum(tag.productId)}
                  </div>
                )}
              </div>
            )}

            {/* SIGNATURE LUXURY PRICE VAULT */}
            {showOfferPriceEl && (
              <div className="w-full relative flex flex-col items-center">
                <div
                  className="w-full relative flex flex-col items-center justify-center overflow-hidden"
                  style={{
                    background: showPriceBoxEl
                      ? `radial-gradient(ellipse at 50% 25%, ${palette.boxTop} 0%, ${palette.boxMid} 60%, ${palette.boxBot} 100%)`
                      : 'transparent',
                    borderRadius: px(22),
                    padding: `${px(8)} ${px(10)}`,
                    boxShadow: showPriceBoxEl
                      ? '0 18px 34px rgba(15, 23, 42, 0.22), inset 0 1px 0 rgba(255,255,255,0.28)'
                      : 'none',
                  }}
                >
                  {/* Top Specular Gloss */}
                  {showPriceBoxEl && (
                    <div
                      className="absolute inset-x-0 top-0 h-[40%] pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 100%)',
                      }}
                    />
                  )}

                  {/* Refined Fine Gold Hairline Inset Frame */}
                  <div
                    className="w-full flex flex-col items-center justify-center relative z-10"
                    style={{
                      border: showPriceBoxEl
                        ? `${px(1.2)} solid rgba(253, 230, 138, 0.48)`
                        : 'none',
                      borderRadius: px(16),
                      padding: `${px(10)} ${px(10)} ${
                        displayPerPiece && showCartonPriceEl ? px(20) : px(12)
                      }`,
                    }}
                  >
                    {/* Header: SPECIAL PRICE */}
                    <div
                      className="font-black leading-tight"
                      style={{
                        color: showPriceBoxEl ? palette.goldLight : palette.accentText,
                        fontSize: `${17 * u * titleMul}px`,
                      }}
                    >
                      {specialLblAr}
                    </div>
                    {specialLblEn && (
                      <div
                        className="font-extrabold uppercase tracking-[0.22em] leading-none"
                        style={{
                          color: showPriceBoxEl ? 'rgba(253, 230, 138, 0.85)' : palette.accentText,
                          fontSize: `${10.5 * u * titleMul}px`,
                          marginTop: px(2),
                        }}
                      >
                        {specialLblEn}
                      </div>
                    )}

                    {/* Original Strikethrough Price */}
                    {hasOriginalPrice && (
                      <div
                        className="font-mono font-bold line-through decoration-amber-300 decoration-2"
                        style={{
                          color: showPriceBoxEl ? 'rgba(255,255,255,0.78)' : '#64748b',
                          fontSize: `${17.5 * u * origMul}px`,
                          marginTop: px(4),
                        }}
                      >
                        بدلاً من {displayOriginalPrice}
                      </div>
                    )}

                    {/* Giant Razor-Sharp Price Numerals */}
                    <div
                      className="flex items-baseline justify-center flex-nowrap leading-none"
                      dir="ltr"
                      style={{
                        color: showPriceBoxEl ? '#FFFFFF' : palette.accentText,
                        marginTop: px(4),
                        fontVariantNumeric: 'tabular-nums',
                        textShadow: showPriceBoxEl
                          ? '0 6px 16px rgba(0, 0, 0, 0.28)'
                          : 'none',
                      }}
                    >
                      <span
                        className="font-black tracking-tighter"
                        style={{
                          fontSize: `${104 * u * priceMul}px`,
                          lineHeight: 0.86,
                        }}
                      >
                        {priceMain}
                      </span>
                      {hasNonZeroDec && (
                        <span
                          className="font-black"
                          style={{
                            fontSize: `${42 * u * decMul}px`,
                            lineHeight: 0.9,
                          }}
                        >
                          .{rawDec}
                        </span>
                      )}
                    </div>

                    {/* Currency: ريال SAR */}
                    {showCurrencyEl && (
                      <div
                        className="flex items-center justify-center gap-2 font-black leading-none"
                        style={{
                          color:
                            (tag.customColors as any)?.currencyColor ||
                            (showPriceBoxEl ? '#FFFFFF' : palette.accentText),
                          fontSize: `${23 * u}px`,
                          marginTop: px(5),
                        }}
                      >
                        <span>ريال</span>
                        <span className="tracking-wider font-extrabold" style={{ color: showPriceBoxEl ? palette.goldLight : palette.accentText }}>
                          SAR
                        </span>
                        {tag.customCurrencyImage && (
                          <CurrencySymbolRenderer
                            type={currencyType}
                            imageUrl={currencyImage}
                            color="#FFFFFF"
                            style={{ width: px(20), height: px(20) }}
                          />
                        )}
                      </div>
                    )}

                    {showTaxTextEl && (
                      <div
                        className="font-bold opacity-85"
                        style={{
                          color: showPriceBoxEl ? '#FEF3C7' : '#475569',
                          fontSize: `${10 * u * taxMul}px`,
                          marginTop: px(4),
                        }}
                      >
                        شامل ضريبة القيمة المضافة
                      </div>
                    )}
                  </div>
                </div>

                {/* Suspended Metallic Per-Piece Bar */}
                {showCartonPriceEl && displayPerPiece && (
                  <div
                    className="relative z-20 flex items-center justify-center"
                    style={{
                      background: `linear-gradient(90deg, ${palette.pillStart} 0%, ${palette.pillEnd} 50%, ${palette.pillStart} 100%)`,
                      borderRadius: px(12),
                      padding: `${px(5)} ${px(18)}`,
                      marginTop: `-${px(16)}`,
                      gap: px(10),
                      border: `${px(1.5)} solid ${palette.goldLight}`,
                      boxShadow: '0 10px 20px rgba(15, 23, 42, 0.24)',
                    }}
                  >
                    <div className="flex flex-col items-center leading-tight text-white">
                      <span className="font-black" style={{ fontSize: `${12.5 * u}px` }}>
                        {perPieceAr}
                      </span>
                      {perPieceEn && (
                        <span
                          className="font-bold uppercase tracking-wider text-amber-200"
                          style={{ fontSize: `${7.8 * u}px` }}
                        >
                          {perPieceEn}
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        width: px(1),
                        height: px(20),
                        backgroundColor: 'rgba(253, 230, 138, 0.35)',
                      }}
                    />
                    <div
                      className="flex items-baseline gap-1 text-white font-black font-mono"
                      dir="ltr"
                    >
                      <span style={{ fontSize: `${24 * u}px`, lineHeight: 1 }}>
                        {displayPerPiece}
                      </span>
                      <span className="text-amber-200" style={{ fontSize: `${11 * u}px` }}>
                        SAR
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* BOTTOM-LEFT: CERAMIC PLATTER + METALLIC WEIGHT MEDALLION */}
            <div
              className="w-full flex items-center justify-center relative"
              style={{ marginTop: px(4), minHeight: px(108) }}
            >
              {/* Fine Porcelain Platter */}
              <div
                className="rounded-full overflow-hidden bg-white flex items-center justify-center shrink-0"
                style={{
                  width: px(138),
                  height: px(106),
                  border: `${px(3)} solid #FFFFFF`,
                  boxShadow: '0 12px 24px rgba(15, 23, 42, 0.14)',
                }}
              >
                {tag.customPlatterImage ? (
                  <img
                    src={tag.customPlatterImage}
                    alt="طبق التقديم"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <svg viewBox="0 0 180 120" className="w-full h-full">
                    <rect width="180" height="120" fill="#F1F5F9" />
                    <ellipse
                      cx="90"
                      cy="64"
                      rx="76"
                      ry="44"
                      fill="#FFFFFF"
                      stroke="#CBD5E1"
                      strokeWidth="2.5"
                    />
                    <ellipse cx="90" cy="64" rx="58" ry="32" fill="#F8FAFC" />
                    {/* Roasted Golden Poultry */}
                    <ellipse cx="86" cy="58" rx="40" ry="24" fill="#9A3412" />
                    <ellipse cx="82" cy="54" rx="34" ry="18" fill="#C2410C" />
                    <ellipse cx="76" cy="49" rx="18" ry="9" fill="#EA580C" opacity="0.88" />
                    <ellipse cx="74" cy="47" rx="9" ry="3.5" fill="#FDBA74" opacity="0.45" />
                    <path d="M108 62 Q128 54 134 68 Q126 78 106 72 Z" fill="#7C2D12" />
                    <circle cx="135" cy="67" r="4" fill="#FEF3C7" />
                    <circle cx="48" cy="70" r="8" fill="#DC2626" />
                    <circle cx="45" cy="67" r="2.5" fill="#FCA5A5" />
                    <circle cx="66" cy="78" r="7" fill="#B91C1C" />
                    <path
                      d="M56 84 Q74 88 92 84 M100 82 Q118 86 130 76"
                      stroke="#15803D"
                      strokeWidth="4"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <ellipse cx="115" cy="77" rx="10" ry="5" fill="#FACC15" />
                  </svg>
                )}
              </div>

              {/* Architectural Double-Ring Metallic Weight Medallion */}
              {showUnitEl && (
                <div
                  className="rounded-full flex flex-col items-center justify-center text-white shrink-0 relative z-10"
                  style={{
                    width: px(90),
                    height: px(90),
                    marginRight: `-${px(24)}`,
                    border: `${px(3)} solid #FFFFFF`,
                    background:
                      'radial-gradient(circle at 30% 25%, #F59E0B 0%, #D97706 48%, #92400E 100%)',
                    boxShadow: '0 12px 24px rgba(146, 64, 14, 0.30)',
                    padding: px(3.5),
                  }}
                >
                  <div
                    className="w-full h-full rounded-full flex flex-col items-center justify-center"
                    style={{
                      border: `${px(1.2)} solid rgba(254, 243, 199, 0.72)`,
                    }}
                  >
                    <span
                      className="font-black leading-none tracking-tight font-mono"
                      style={{
                        fontSize: `${27 * u}px`,
                        textShadow: '0 2px 4px rgba(0,0,0,0.22)',
                      }}
                    >
                      {weightVal}
                    </span>
                    <span
                      className="font-black leading-tight"
                      style={{ fontSize: `${12.5 * u}px`, marginTop: px(2) }}
                    >
                      {weightUnitAr}
                    </span>
                    {weightUnitEn && (
                      <span
                        className="font-extrabold uppercase leading-none opacity-95 tracking-wider"
                        style={{ fontSize: `${8.5 * u}px` }}
                      >
                        {weightUnitEn}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3. ARCHITECTURAL BOTTOM TRUST & QUALITY STRIP */}
        {showFooterEl && (
          <div className="w-full shrink-0" style={{ marginTop: px(8) }}>
            <div
              className="w-full bg-white/92 backdrop-blur-xs flex items-center justify-between"
              style={{
                borderRadius: px(14),
                border: `${px(1)} solid rgba(180, 142, 75, 0.30)`,
                padding: `${px(8)} ${px(14)}`,
                boxShadow: '0 8px 20px rgba(15, 23, 42, 0.06)',
              }}
            >
              {/* Item 1: Saudi Made */}
              <div className="flex-1 flex items-center justify-center" style={{ gap: px(7) }}>
                <div
                  className="rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    width: px(32),
                    height: px(32),
                    backgroundColor: palette.badgeBgTint,
                    border: `${px(1)} solid ${palette.badgeStroke}33`,
                  }}
                >
                  <svg viewBox="0 0 24 24" style={{ width: px(18), height: px(18) }} fill={palette.badgeStroke}>
                    <path d="M12 3c-2 2-3 4-3 6h6c0-2-1-4-3-6zm-5 5c-1.5 1-2.5 2.5-2.5 4h5c0-1.5-.8-3-2.5-4zm10 0c-1.7 1-2.5 2.5-2.5 4h5c0-1.5-1-3-2.5-4zM11 11h2v10h-2V11z" />
                  </svg>
                </div>
                <div className="flex flex-col text-right leading-tight">
                  <span className="font-black text-slate-800" style={{ fontSize: px(10) }}>
                    صناعة سعودية
                  </span>
                  <span className="font-bold text-slate-400 uppercase tracking-wider" style={{ fontSize: px(7.2) }}>
                    SAUDI MADE
                  </span>
                </div>
              </div>

              <span style={{ width: px(1), height: px(24), backgroundColor: 'rgba(180,142,75,0.22)' }} />

              {/* Item 2: Halal */}
              <div className="flex-1 flex items-center justify-center" style={{ gap: px(7) }}>
                <div
                  className="rounded-lg text-white flex flex-col items-center justify-center shrink-0 leading-none"
                  style={{
                    width: px(32),
                    height: px(32),
                    backgroundColor: palette.badgeStroke,
                  }}
                >
                  <span className="font-black" style={{ fontSize: px(9.5) }}>
                    حلال
                  </span>
                  <span className="font-bold uppercase" style={{ fontSize: px(5.8) }}>
                    HALAL
                  </span>
                </div>
                <div className="flex flex-col text-right leading-tight">
                  <span className="font-black text-slate-800" style={{ fontSize: px(10) }}>
                    حلال 100%
                  </span>
                  <span className="font-bold text-slate-400 uppercase tracking-wider" style={{ fontSize: px(7.2) }}>
                    CERTIFIED HALAL
                  </span>
                </div>
              </div>

              <span style={{ width: px(1), height: px(24), backgroundColor: 'rgba(180,142,75,0.22)' }} />

              {/* Item 3: High Quality */}
              <div className="flex-1 flex items-center justify-center" style={{ gap: px(7) }}>
                <div
                  className="rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    width: px(32),
                    height: px(32),
                    backgroundColor: palette.badgeBgTint,
                    border: `${px(1)} solid ${palette.badgeStroke}33`,
                  }}
                >
                  <svg viewBox="0 0 24 24" style={{ width: px(18), height: px(18) }} fill={palette.badgeStroke}>
                    <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z" />
                  </svg>
                </div>
                <div className="flex flex-col text-right leading-tight">
                  <span className="font-black text-slate-800" style={{ fontSize: px(10) }}>
                    جودة عالية
                  </span>
                  <span className="font-bold text-slate-400 uppercase tracking-wider" style={{ fontSize: px(7.2) }}>
                    HIGH QUALITY
                  </span>
                </div>
              </div>

              <span style={{ width: px(1), height: px(24), backgroundColor: 'rgba(180,142,75,0.22)' }} />

              {/* Item 4: Freshness */}
              <div className="flex-1 flex items-center justify-center" style={{ gap: px(7) }}>
                <div
                  className="rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    width: px(32),
                    height: px(32),
                    backgroundColor: palette.badgeBgTint,
                    border: `${px(1)} solid ${palette.badgeStroke}33`,
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    style={{ width: px(18), height: px(18) }}
                    fill="none"
                    stroke={palette.badgeStroke}
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  >
                    <line x1="12" y1="2" x2="12" y2="22" />
                    <line x1="3.34" y1="7" x2="20.66" y2="17" />
                    <line x1="20.66" y1="7" x2="3.34" y2="17" />
                  </svg>
                </div>
                <div className="flex flex-col text-right leading-tight">
                  <span className="font-black text-slate-800" style={{ fontSize: px(9.2) }}>
                    حفظ مثالي للطزاجة
                  </span>
                  <span className="font-bold text-slate-400 uppercase tracking-wider" style={{ fontSize: px(6.8) }}>
                    LOCKED FRESHNESS
                  </span>
                </div>
              </div>
            </div>

            {/* Sleek Architectural Bottom Metallic Rule */}
            <div
              className="w-full"
              style={{
                height: px(4.5),
                marginTop: px(6),
                background: `linear-gradient(90deg, transparent 2%, ${palette.bannerStart} 20%, ${palette.goldLight} 50%, ${palette.bannerEnd} 80%, transparent 98%)`,
                borderRadius: px(999),
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
