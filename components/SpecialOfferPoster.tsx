import React from 'react';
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
}

const splitDualLine = (
  text: string | undefined,
  fallbackAr: string,
  fallbackEn: string
): [string, string] => {
  if (!text || !text.trim()) return [fallbackAr, fallbackEn];
  if (text.includes('|')) {
    const [a, b] = text.split('|').map((s) => s.trim());
    return [a || fallbackAr, b || ''];
  }
  return [text.trim(), fallbackEn];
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
  badgeStroke: string;
  badgeBgTint: string;
  bagBand: string;
  frostTint: string;
};

const getPosterPalette = (primary?: string): PosterPalette => {
  const key = (primary || '').toLowerCase();
  if (key === '#047857' || key === '#006c35') {
    return {
      bannerStart: '#059669',
      bannerEnd: '#065F46',
      boxTop: '#059669',
      boxMid: '#047857',
      boxBot: '#064E3B',
      pillStart: '#064E3B',
      pillEnd: '#047857',
      accentText: '#065F46',
      badgeStroke: '#047857',
      badgeBgTint: 'rgba(16, 185, 129, 0.10)',
      bagBand: '#065F46',
      frostTint: 'rgba(167, 243, 208, 0.25)',
    };
  }
  if (key === '#1d4ed8' || key === '#0369a1') {
    return {
      bannerStart: '#2563EB',
      bannerEnd: '#1E40AF',
      boxTop: '#1D4ED8',
      boxMid: '#1E40AF',
      boxBot: '#1E3A8A',
      pillStart: '#172554',
      pillEnd: '#1E40AF',
      accentText: '#1E40AF',
      badgeStroke: '#1D4ED8',
      badgeBgTint: 'rgba(59, 130, 246, 0.10)',
      bagBand: '#1E40AF',
      frostTint: 'rgba(186, 230, 253, 0.45)',
    };
  }
  if (key === '#1e293b' || key === '#111827') {
    return {
      bannerStart: '#B91C1C',
      bannerEnd: '#7F1D1D',
      boxTop: '#334155',
      boxMid: '#1E293B',
      boxBot: '#0F172A',
      pillStart: '#991B1B',
      pillEnd: '#7F1D1D',
      accentText: '#1E293B',
      badgeStroke: '#1E293B',
      badgeBgTint: 'rgba(30, 41, 59, 0.08)',
      bagBand: '#1E293B',
      frostTint: 'rgba(226, 232, 240, 0.35)',
    };
  }
  // Default Classic Supermarket Crimson
  return {
    bannerStart: '#CF2028',
    bannerEnd: '#98141B',
    boxTop: '#CE232B',
    boxMid: '#A6171E',
    boxBot: '#7A0E13',
    pillStart: '#6E0D12',
    pillEnd: '#99151B',
    accentText: '#B91C1C',
    badgeStroke: '#B91C1C',
    badgeBgTint: 'rgba(185, 28, 28, 0.07)',
    bagBand: '#8C141A',
    frostTint: 'rgba(219, 234, 254, 0.42)',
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
}) => {
  const vis = tag.visibility || {};
  const uid = React.useMemo(
    () => tag.id.replace(/[^a-zA-Z0-9_-]/g, '') || 'poster',
    [tag.id]
  );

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

  const [brandAr, brandEn] = splitDualLine(
    tag.brandName || defaultOrgName || 'بشاير | BASHAYER',
    defaultOrgName || 'بشاير',
    'BASHAYER'
  );

  const [brandTagAr, brandTagEn] = splitDualLine(
    tag.brandSubtitle,
    'جودة تستحق الثقة',
    'QUALITY YOU CAN TRUST'
  );

  const weightVal = formatNum(
    tag.weightBadgeValue?.trim() || tag.offerQuantity?.trim() || '700'
  );
  const [weightUnitAr, weightUnitEn] = splitDualLine(
    tag.weightBadgeUnit?.trim() || tag.unitName?.trim() || 'جرام | GRAM',
    tag.unitName?.trim() || 'جرام',
    tag.unitName ? '' : 'GRAM'
  );

  const bgColor = tag.customColors?.background || '#F4F6F9';
  const bgOpacityVal = (tag.bgOpacity ?? 100) / 100;
  const bgOverlayDarkVal = (tag.bgOverlayDarkness ?? 0) / 100;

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
      {/* 1. STUDIO FROST & COUNTERTOP DEPTH LAYER */}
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
              'radial-gradient(ellipse at 70% 22%, #FFFFFF 0%, #F1F5F9 48%, #E2E8F0 84%, #CBD5E1 100%)',
          }}
        >
          {/* Soft Cold Mist Halo Behind Product */}
          <div
            className="absolute top-[16%] right-[2%] w-[58%] h-[62%] rounded-full opacity-90 blur-2xl"
            style={{
              background: `radial-gradient(circle, rgba(255,255,255,0.98) 10%, ${palette.frostTint} 55%, transparent 100%)`,
            }}
          />

          {/* Subtle Warm Countertop Surface Band at Lower Third */}
          <div
            className="absolute bottom-0 inset-x-0 h-[28%]"
            style={{
              background:
                'linear-gradient(180deg, rgba(226,232,240,0) 0%, rgba(214,204,194,0.38) 45%, rgba(196,181,166,0.52) 100%)',
            }}
          />

          {/* Delicate Crisp Snowflakes */}
          <svg
            viewBox="0 0 100 100"
            className="absolute top-[20%] right-[3%] text-white drop-shadow-xs opacity-90"
            style={{ width: px(54), height: px(54) }}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          >
            <line x1="50" y1="10" x2="50" y2="90" />
            <line x1="15" y1="30" x2="85" y2="70" />
            <line x1="85" y1="30" x2="15" y2="70" />
            <polyline points="40,20 50,28 60,20" />
            <polyline points="40,80 50,72 60,80" />
            <polyline points="22,42 32,39 29,29" />
            <polyline points="78,58 68,61 71,71" />
          </svg>
          <svg
            viewBox="0 0 100 100"
            className="absolute top-[42%] left-[4%] text-white/80 opacity-65"
            style={{ width: px(32), height: px(32) }}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
          >
            <line x1="50" y1="12" x2="50" y2="88" />
            <line x1="18" y1="31" x2="82" y2="69" />
            <line x1="82" y1="31" x2="18" y2="69" />
          </svg>

          {/* Subtle Framing Border Glow */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              boxShadow: 'inset 0 0 40px rgba(255,255,255,0.65)',
            }}
          />
        </div>
      )}

      {/* 2. MAIN POSTER STAGE */}
      <div
        className="relative z-10 flex-1 flex flex-col justify-between h-full"
        style={{ padding: `${px(22)} ${px(24)} ${px(14)}` }}
      >
        {/* TOP HEADER: Right = Special Offer Ribbon | Left = Brand Identity */}
        <div
          className="flex items-start justify-between w-full shrink-0"
          style={{ gap: px(14) }}
        >
          {/* TOP-RIGHT: Slanted Special Offer Banner + Gold Ribbon */}
          {showTopBannerEl ? (
            <div
              className="relative flex flex-col items-center shrink-0"
              style={{ width: '54%', paddingTop: px(4) }}
            >
              {/* Crisp Geometric Confetti Shards */}
              <svg
                viewBox="0 0 280 150"
                className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
              >
                <polygon points="8,16 26,10 18,28" fill="#FACC15" />
                <polygon points="256,8 274,18 254,24" fill={palette.bannerStart} />
                <polygon points="244,44 259,36 262,53" fill="#F59E0B" />
                <polygon points="264,86 279,79 271,97" fill={palette.bannerEnd} />
                <polygon points="-6,68 10,60 5,78" fill={palette.bannerStart} />
                <polygon points="12,110 25,102 21,120" fill="#F59E0B" />
                <polygon points="246,116 264,110 256,128" fill={palette.bannerStart} />
                <circle cx="24" cy="48" r="3" fill="#FDE047" />
                <circle cx="268" cy="60" r="2.5" fill="#FDE047" />
              </svg>

              {/* Main Red Slanted Banner with Specular Sheen & Gold Trim */}
              <div
                className="w-full relative z-10 flex flex-col items-center justify-center text-center overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${palette.bannerStart} 0%, ${palette.bannerEnd} 100%)`,
                  transform: 'rotate(-2deg)',
                  padding: `${px(10)} ${px(18)} ${px(12)}`,
                  clipPath: 'polygon(2.5% 0%, 100% 2%, 97.5% 100%, 0% 98%)',
                  boxShadow: '0 10px 22px rgba(0, 0, 0, 0.22)',
                }}
              >
                {/* Top Gloss Highlight */}
                <div
                  className="absolute inset-x-0 top-0 h-[42%] pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 100%)',
                  }}
                />
                <div
                  className="font-black text-white leading-tight tracking-tight relative z-10"
                  style={{
                    fontSize: `${44 * u * discMul}px`,
                    textShadow: '0 2px 6px rgba(0,0,0,0.25)',
                  }}
                >
                  {formatNum(bannerAr)}
                </div>
                {bannerEn && (
                  <div
                    className="font-black text-amber-100 uppercase tracking-widest leading-none relative z-10"
                    style={{
                      fontSize: `${19 * u * discMul}px`,
                      marginTop: px(3),
                    }}
                  >
                    {bannerEn}
                  </div>
                )}
              </div>

              {/* Overlapping Gold Sub-Ribbon */}
              {showDiscountBadgeEl && (
                <div
                  className="relative z-20 flex flex-col items-center justify-center text-center"
                  style={{
                    width: '86%',
                    marginTop: `-${px(6)}`,
                    background:
                      'linear-gradient(90deg, #D97706 0%, #FACC15 28%, #FEF08A 50%, #FACC15 72%, #D97706 100%)',
                    transform: 'rotate(-2deg)',
                    padding: `${px(5.5)} ${px(14)}`,
                    clipPath: 'polygon(2% 0%, 99% 0%, 97% 100%, 0% 100%)',
                    boxShadow: '0 5px 12px rgba(0,0,0,0.18)',
                  }}
                >
                  <div
                    className="font-black text-[#451A03] leading-tight"
                    style={{ fontSize: `${15 * u * discMul}px` }}
                  >
                    {formatNum(subRibbonAr)}
                  </div>
                  {subRibbonEn && (
                    <div
                      className="font-extrabold text-[#451A03]/90 uppercase tracking-wider leading-none"
                      style={{
                        fontSize: `${10 * u * discMul}px`,
                        marginTop: px(2),
                      }}
                    >
                      {subRibbonEn}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div style={{ width: '54%' }} />
          )}

          {/* TOP-LEFT: Brand Crest + Stacked Bilingual Wordmark */}
          {showLogoEl && (
            <div
              className="flex flex-col items-center text-center shrink-0"
              style={{ width: '43%' }}
            >
              {tag.customLogoImage ? (
                <img
                  src={tag.customLogoImage}
                  alt={brandAr}
                  className="object-contain drop-shadow-sm"
                  style={{ maxHeight: px(108), maxWidth: '100%' }}
                />
              ) : (
                <>
                  <svg
                    viewBox="0 0 120 68"
                    style={{ width: px(106), height: px(58) }}
                    className="shrink-0 drop-shadow-xs"
                  >
                    <defs>
                      <linearGradient
                        id={`posterBrandOrange-${uid}`}
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#F97316" />
                        <stop offset="55%" stopColor="#EA580C" />
                        <stop offset="100%" stopColor="#B91C1C" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M36 52 C28 45, 25 32, 34 25 C40 20, 48 22, 54 16 C56 10, 62 7, 66 10 C69 5, 75 6, 77 12 C81 10, 86 14, 83 20 C87 22, 87 27, 81 30 C84 40, 76 54, 58 58 C46 60, 40 56, 36 52 Z"
                      fill={`url(#posterBrandOrange-${uid})`}
                    />
                    <path
                      d="M44 37 C50 47, 65 46, 70 35"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                    <circle cx="71" cy="21" r="2.6" fill="#FFFFFF" />
                    <path
                      d="M15 44 L40 34 M18 52 L42 40"
                      stroke="#C2410C"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                  </svg>

                  <div
                    className="font-black text-[#334155] leading-none"
                    style={{
                      fontSize: `${34 * u}px`,
                      marginTop: `-${px(5)}`,
                    }}
                  >
                    {brandAr}
                  </div>
                  {brandEn && (
                    <div
                      className="font-black text-[#C2410C] tracking-wider uppercase leading-none"
                      style={{
                        fontSize: `${21 * u}px`,
                        marginTop: px(3),
                      }}
                    >
                      {brandEn}
                    </div>
                  )}
                  <div
                    className="w-full flex items-center justify-center gap-1.5"
                    style={{ marginTop: px(5) }}
                  >
                    <span className="h-[1px] flex-1 bg-slate-400/75" />
                    <div className="flex flex-col items-center leading-tight">
                      <span
                        className="font-extrabold text-slate-700"
                        style={{ fontSize: `${9.5 * u}px` }}
                      >
                        {brandTagAr}
                      </span>
                      {brandTagEn && (
                        <span
                          className="font-bold text-slate-600 uppercase tracking-wide"
                          style={{ fontSize: `${7.5 * u}px` }}
                        >
                          {brandTagEn}
                        </span>
                      )}
                    </div>
                    <span className="h-[1px] flex-1 bg-slate-400/75" />
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* MIDDLE TWO-COLUMN HERO BODY */}
        <div
          className="flex-1 grid grid-cols-12 items-center relative"
          style={{ gap: px(12), marginTop: px(4) }}
        >
          {/* RIGHT COLUMN (in RTL): HERO PRODUCT DISPLAY ON OAK WOOD BOARD + ICE */}
          <div className="col-span-6 h-full flex flex-col items-center justify-end relative">
            {tag.customProductImage ? (
              <div className="relative w-full h-full flex flex-col items-center justify-center">
                <img
                  src={tag.customProductImage}
                  alt={tag.name}
                  className="max-h-[82%] max-w-[94%] object-contain drop-shadow-[0_20px_24px_rgba(0,0,0,0.3)] relative z-10"
                />
                {/* Oak Wood Pedestal */}
                <div
                  className="w-[92%] rounded-full shadow-lg"
                  style={{
                    height: px(24),
                    marginTop: `-${px(10)}`,
                    background:
                      'linear-gradient(90deg, #5C280C 0%, #A1531E 38%, #B45D22 65%, #4A1E08 100%)',
                    borderBottom: `${px(5)} solid #3B1605`,
                  }}
                />
              </div>
            ) : (
              /* Studio Vector Poultry Bag + Realistic Specular Frost + Oak Board + Ice Cubes */
              <svg
                viewBox="0 0 360 445"
                className="w-full h-full max-h-[97%] overflow-visible drop-shadow-[0_16px_26px_rgba(0,0,0,0.24)]"
              >
                <defs>
                  <linearGradient id={`bagWhiteFrost-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#CBD5E1" />
                    <stop offset="20%" stopColor="#F8FAFC" />
                    <stop offset="50%" stopColor="#FFFFFF" />
                    <stop offset="82%" stopColor="#F1F5F9" />
                    <stop offset="100%" stopColor="#94A3B8" />
                  </linearGradient>
                  <linearGradient id={`bagOrangeBelly-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#9A3412" />
                    <stop offset="22%" stopColor="#EA580C" />
                    <stop offset="52%" stopColor="#F97316" />
                    <stop offset="82%" stopColor="#C2410C" />
                    <stop offset="100%" stopColor="#7C2D12" />
                  </linearGradient>
                  <linearGradient id={`bagRedBand-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#5E0B10" />
                    <stop offset="50%" stopColor={palette.bagBand} />
                    <stop offset="100%" stopColor="#5E0B10" />
                  </linearGradient>
                  <linearGradient id={`woodBoard-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#5C260B" />
                    <stop offset="30%" stopColor="#9A4E1C" />
                    <stop offset="65%" stopColor="#B46228" />
                    <stop offset="100%" stopColor="#431805" />
                  </linearGradient>
                  <linearGradient id={`iceCubeGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                    <stop offset="45%" stopColor="#BAE6FD" stopOpacity="0.72" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.52" />
                  </linearGradient>
                  <radialGradient id={`bagGlow-${uid}`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Ground Shadow Under Wooden Board */}
                <ellipse cx="180" cy="418" rx="166" ry="20" fill="#0F172A" opacity="0.22" />

                {/* Oak Cutting Board Rim + Top Surface */}
                <ellipse cx="180" cy="405" rx="164" ry="26" fill="#3B1605" />
                <ellipse cx="180" cy="398" rx="162" ry="25" fill={`url(#woodBoard-${uid})`} />
                <ellipse cx="180" cy="394" rx="154" ry="20" fill="#C27032" opacity="0.45" />
                <ellipse cx="180" cy="392" rx="122" ry="13" fill="#431805" opacity="0.38" />

                {/* Bag Top Fanned Neck & Plastic Knot */}
                <path
                  d="M144 20 C162 4, 200 6, 218 22 C209 46, 196 64, 186 76 L174 76 C164 64, 151 46, 144 20 Z"
                  fill={`url(#bagWhiteFrost-${uid})`}
                />
                <path
                  d="M162 18 L175 68 M182 14 L180 68 M198 18 L185 68"
                  stroke="#CBD5E1"
                  strokeWidth="1.6"
                  opacity="0.75"
                />
                <rect
                  x="168"
                  y="69"
                  width="24"
                  height="9"
                  rx="4.5"
                  fill="#E2E8F0"
                  stroke="#94A3B8"
                  strokeWidth="1.5"
                />

                {/* Bag Main Frosted Body */}
                <path
                  d="M170 77 C118 114, 66 184, 62 266 C58 328, 76 378, 108 387 C144 395, 218 395, 254 387 C286 378, 302 328, 298 266 C294 184, 242 114, 190 77 Z"
                  fill={`url(#bagWhiteFrost-${uid})`}
                />

                {/* Terracotta Bag Skirt */}
                <path
                  d="M66 232 C125 245, 235 245, 294 232 C300 282, 294 366, 254 386 C218 395, 144 395, 108 386 C68 366, 60 282, 66 232 Z"
                  fill={`url(#bagOrangeBelly-${uid})`}
                />

                {/* Maroon Mid Belt on Bag */}
                <path
                  d="M64 287 C125 297, 235 297, 296 287 L295 325 C235 335, 125 335, 65 325 Z"
                  fill={`url(#bagRedBand-${uid})`}
                />

                {/* Plastic Sheen & Specular Vertical Highlights */}
                <ellipse cx="145" cy="180" rx="34" ry="88" fill={`url(#bagGlow-${uid})`} opacity="0.65" />
                <path
                  d="M95 155 Q86 230 92 340"
                  stroke="#FFFFFF"
                  strokeWidth="6"
                  strokeLinecap="round"
                  fill="none"
                  opacity="0.22"
                />
                <path
                  d="M254 150 Q268 230 264 335"
                  stroke="#FFFFFF"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                  opacity="0.16"
                />

                {/* Chicken Emblem on Bag */}
                <g transform="translate(132, 142) scale(0.96)">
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

                {/* Bag Brand & Product Label */}
                <text x="180" y="256" textAnchor="middle" fill="#FFF7ED" fontSize="34" fontWeight="900">
                  {brandAr}
                </text>
                <text
                  x="180"
                  y="278"
                  textAnchor="middle"
                  fill="#FED7AA"
                  fontSize="19"
                  fontWeight="900"
                  letterSpacing="1"
                >
                  {brandEn || 'BASHAYER'}
                </text>
                <text x="180" y="305" textAnchor="middle" fill="#FFFFFF" fontSize="14.5" fontWeight="800">
                  {tag.name || 'دجاج كامل مجمد'}
                </text>
                <text x="180" y="320" textAnchor="middle" fill="#FDE68A" fontSize="10.2" fontWeight="700">
                  {tag.productSubtitle || 'Whole Frozen Chicken'}
                </text>

                {/* Weight Stamp on Bag */}
                <text x="180" y="346" textAnchor="middle" fill="#FFFFFF" fontSize="15.5" fontWeight="900">
                  {weightVal}g
                </text>

                {/* White Info Strip on Bag */}
                <rect x="131" y="354" width="98" height="32" rx="4" fill="#F8FAFC" opacity="0.96" />
                <text x="180" y="366" textAnchor="middle" fill="#1E293B" fontSize="7.5" fontWeight="800">
                  بدون إضافات • حلال
                </text>
                <text x="180" y="378" textAnchor="middle" fill="#475569" fontSize="6.8" fontWeight="700">
                  مذبوح حسب الشريعة الإسلامية
                </text>

                {/* Frozen Blue Circle Badge on Bag Right */}
                <circle cx="272" cy="298" r="15" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.8" />
                <text x="272" y="302" textAnchor="middle" fill="#0369A1" fontSize="12" fontWeight="900">
                  ❄
                </text>

                {/* Saudi Palm Badge on Bag Bottom Right */}
                <rect x="242" y="330" width="24" height="28" rx="3" fill="#14532D" opacity="0.92" />
                <text x="254" y="343" textAnchor="middle" fill="#FDE047" fontSize="9" fontWeight="900">
                  🌴
                </text>
                <text x="254" y="353" textAnchor="middle" fill="#FFFFFF" fontSize="5.5" fontWeight="800">
                  SAUDI
                </text>

                {/* Halal Circle Badge on Bag Left */}
                <circle cx="94" cy="348" r="15" fill="rgba(255,255,255,0.12)" stroke="#1E293B" strokeWidth="1.8" />
                <text x="94" y="348" textAnchor="middle" fill="#1E293B" fontSize="8.5" fontWeight="900">
                  حلال
                </text>
                <text x="94" y="357" textAnchor="middle" fill="#1E293B" fontSize="6" fontWeight="800">
                  HALAL
                </text>

                {/* Translucent 3D Ice Cubes Foreground Right */}
                <g transform="translate(226, 354)">
                  <polygon
                    points="10,20 36,7 58,21 32,34"
                    fill={`url(#iceCubeGrad-${uid})`}
                    stroke="#FFFFFF"
                    strokeWidth="1.3"
                  />
                  <polygon
                    points="10,20 32,34 32,57 10,43"
                    fill="#BAE6FD"
                    opacity="0.82"
                    stroke="#FFFFFF"
                    strokeWidth="1.1"
                  />
                  <polygon
                    points="32,34 58,21 58,44 32,57"
                    fill="#38BDF8"
                    opacity="0.58"
                    stroke="#FFFFFF"
                    strokeWidth="1.1"
                  />
                  <line x1="18" y1="22" x2="34" y2="15" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.9" />
                </g>
                <g transform="translate(274, 342) rotate(12)">
                  <polygon
                    points="8,16 30,6 48,18 26,28"
                    fill={`url(#iceCubeGrad-${uid})`}
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="8,16 26,28 26,48 8,36"
                    fill="#E0F2FE"
                    opacity="0.85"
                    stroke="#FFFFFF"
                    strokeWidth="1"
                  />
                  <polygon
                    points="26,28 48,18 48,38 26,48"
                    fill="#7DD3FC"
                    opacity="0.65"
                    stroke="#FFFFFF"
                    strokeWidth="1"
                  />
                </g>
                <g transform="translate(262, 382) rotate(-14)">
                  <polygon
                    points="5,10 18,4 28,11 15,17"
                    fill="#E0F2FE"
                    stroke="#FFFFFF"
                    strokeWidth="1"
                  />
                  <polygon points="5,10 15,17 15,28 5,21" fill="#BAE6FD" stroke="#FFFFFF" strokeWidth="0.9" />
                  <polygon points="15,17 28,11 28,22 15,28" fill="#7DD3FC" stroke="#FFFFFF" strokeWidth="0.9" />
                </g>
              </svg>
            )}
          </div>

          {/* LEFT COLUMN (in RTL): PRODUCT TITLE + HERO PRICE CARD + PLATTER & WEIGHT */}
          <div
            className="col-span-6 h-full flex flex-col justify-center items-center text-center"
            style={{ gap: px(10) }}
          >
            {/* Product Name & Subtitle */}
            {showProductNameEl && (
              <div className="w-full flex flex-col items-center">
                <h2
                  className="font-black text-[#1E293B] leading-tight line-clamp-2"
                  style={{
                    fontSize: `${31 * u * titleMul}px`,
                    wordBreak: 'break-word',
                  }}
                >
                  {tag.name || 'دجاج كامل مجمد'}
                </h2>
                {tag.productSubtitle !== '' && (
                  <div
                    className="font-black text-[#475569] uppercase tracking-wider leading-tight"
                    style={{
                      fontSize: `${14.5 * u * titleMul}px`,
                      marginTop: px(3),
                    }}
                  >
                    {tag.productSubtitle || 'WHOLE FROZEN CHICKEN'}
                  </div>
                )}
                {showBarcodeEl && tag.productId && (
                  <div
                    className="font-mono font-bold text-slate-500"
                    style={{ fontSize: px(9.5), marginTop: px(2) }}
                  >
                    CODE: {formatNum(tag.productId)}
                  </div>
                )}
              </div>
            )}

            {/* HERO CRIMSON DASHED PRICE CARD */}
            {showOfferPriceEl && (
              <div className="w-full relative flex flex-col items-center">
                <div
                  className="w-full relative flex flex-col items-center justify-center overflow-hidden"
                  style={{
                    background: showPriceBoxEl
                      ? `radial-gradient(circle at 50% 35%, ${palette.boxTop} 0%, ${palette.boxMid} 65%, ${palette.boxBot} 100%)`
                      : 'transparent',
                    borderRadius: px(24),
                    padding: `${px(9)} ${px(11)}`,
                    boxShadow: showPriceBoxEl
                      ? '0 14px 28px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255,255,255,0.28)'
                      : 'none',
                  }}
                >
                  {/* Subtle Top Sheen */}
                  {showPriceBoxEl && (
                    <div
                      className="absolute inset-x-0 top-0 h-[38%] pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 100%)',
                      }}
                    />
                  )}

                  {/* Inner Dashed Gold/White Border */}
                  <div
                    className="w-full flex flex-col items-center justify-center relative z-10"
                    style={{
                      border: showPriceBoxEl
                        ? `${px(2)} dashed rgba(255, 255, 255, 0.55)`
                        : 'none',
                      borderRadius: px(17),
                      padding: `${px(11)} ${px(10)} ${
                        displayPerPiece && showCartonPriceEl ? px(20) : px(12)
                      }`,
                    }}
                  >
                    {/* Header: SPECIAL PRICE */}
                    <div
                      className="font-black leading-tight"
                      style={{
                        color: showPriceBoxEl ? '#FDE08D' : palette.accentText,
                        fontSize: `${18 * u * titleMul}px`,
                      }}
                    >
                      {specialLblAr}
                    </div>
                    {specialLblEn && (
                      <div
                        className="font-extrabold uppercase tracking-widest leading-none"
                        style={{
                          color: showPriceBoxEl ? '#FDE08D' : palette.accentText,
                          fontSize: `${12 * u * titleMul}px`,
                          marginTop: px(2),
                        }}
                      >
                        {specialLblEn}
                      </div>
                    )}

                    {/* Original Strikethrough Price */}
                    {hasOriginalPrice && (
                      <div
                        className="font-mono font-black line-through decoration-amber-300 decoration-2"
                        style={{
                          color: showPriceBoxEl ? 'rgba(255,255,255,0.82)' : '#64748b',
                          fontSize: `${19 * u * origMul}px`,
                          marginTop: px(4),
                        }}
                      >
                        بدلاً من {displayOriginalPrice}
                      </div>
                    )}

                    {/* Giant Crisp White Price */}
                    <div
                      className="flex items-baseline justify-center flex-nowrap leading-none"
                      dir="ltr"
                      style={{
                        color: showPriceBoxEl ? '#FFFFFF' : palette.accentText,
                        marginTop: px(4),
                        textShadow: showPriceBoxEl
                          ? '0 5px 14px rgba(0, 0, 0, 0.28)'
                          : 'none',
                      }}
                    >
                      <span
                        className="font-black tracking-tighter"
                        style={{
                          fontSize: `${106 * u * priceMul}px`,
                          lineHeight: 0.86,
                        }}
                      >
                        {priceMain}
                      </span>
                      {hasNonZeroDec && (
                        <span
                          className="font-black"
                          style={{
                            fontSize: `${44 * u * decMul}px`,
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
                            (showPriceBoxEl ? '#F8FAFC' : palette.accentText),
                          fontSize: `${25 * u}px`,
                          marginTop: px(4),
                        }}
                      >
                        <span>ريال</span>
                        <span className="tracking-wide">SAR</span>
                        {tag.customCurrencyImage && (
                          <CurrencySymbolRenderer
                            type={currencyType}
                            imageUrl={currencyImage}
                            color="#FFFFFF"
                            style={{ width: px(22), height: px(22) }}
                          />
                        )}
                      </div>
                    )}

                    {showTaxTextEl && (
                      <div
                        className="font-bold opacity-90"
                        style={{
                          color: showPriceBoxEl ? '#FDE68A' : '#475569',
                          fontSize: `${10.5 * u * taxMul}px`,
                          marginTop: px(4),
                        }}
                      >
                        شامل ضريبة القيمة المضافة
                      </div>
                    )}
                  </div>
                </div>

                {/* Protruding Gold-Trimmed Per-Piece Price Pill */}
                {showCartonPriceEl && displayPerPiece && (
                  <div
                    className="relative z-20 flex items-center justify-center"
                    style={{
                      background: `linear-gradient(90deg, ${palette.pillStart} 0%, ${palette.pillEnd} 50%, ${palette.pillStart} 100%)`,
                      borderRadius: px(12),
                      padding: `${px(5)} ${px(16)}`,
                      marginTop: `-${px(17)}`,
                      gap: px(10),
                      border: `${px(1.8)} solid #FDE68A`,
                      boxShadow: '0 8px 16px rgba(0, 0, 0, 0.25)',
                    }}
                  >
                    <div className="flex flex-col items-center leading-tight text-white">
                      <span className="font-black" style={{ fontSize: `${13 * u}px` }}>
                        {perPieceAr}
                      </span>
                      {perPieceEn && (
                        <span
                          className="font-bold uppercase tracking-wider text-amber-200"
                          style={{ fontSize: `${8.2 * u}px` }}
                        >
                          {perPieceEn}
                        </span>
                      )}
                    </div>
                    <div
                      className="flex items-baseline gap-1 text-white font-black font-mono"
                      dir="ltr"
                    >
                      <span style={{ fontSize: `${25 * u}px`, lineHeight: 1 }}>
                        {displayPerPiece}
                      </span>
                      <span className="text-amber-200" style={{ fontSize: `${11.5 * u}px` }}>
                        SAR
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* BOTTOM-LEFT: APPETIZING DISH PLATTER + GLOSSY WEIGHT SEAL */}
            <div
              className="w-full flex items-center justify-center relative"
              style={{ marginTop: px(4), minHeight: px(112) }}
            >
              {/* Oval Ceramic Platter */}
              <div
                className="rounded-full overflow-hidden bg-white flex items-center justify-center shrink-0"
                style={{
                  width: px(142),
                  height: px(110),
                  border: `${px(3.5)} solid #FFFFFF`,
                  boxShadow: '0 10px 20px rgba(0, 0, 0, 0.16)',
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
                    <rect width="180" height="120" fill="#E2E8F0" />
                    <ellipse
                      cx="90"
                      cy="64"
                      rx="76"
                      ry="44"
                      fill="#FFFFFF"
                      stroke="#CBD5E1"
                      strokeWidth="3"
                    />
                    <ellipse cx="90" cy="64" rx="58" ry="32" fill="#F8FAFC" />
                    {/* Roasted Golden Poultry */}
                    <ellipse cx="86" cy="58" rx="40" ry="24" fill="#9A3412" />
                    <ellipse cx="82" cy="54" rx="34" ry="18" fill="#C2410C" />
                    <ellipse cx="76" cy="49" rx="18" ry="9" fill="#EA580C" opacity="0.88" />
                    <ellipse cx="74" cy="47" rx="9" ry="3.5" fill="#FDBA74" opacity="0.45" />
                    {/* Drumsticks */}
                    <path d="M108 62 Q128 54 134 68 Q126 78 106 72 Z" fill="#7C2D12" />
                    <circle cx="135" cy="67" r="4" fill="#FEF3C7" />
                    {/* Cherry Tomatoes, Lemon & Fresh Herbs */}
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

              {/* Overlapping Glossy Amber-Gold Weight Seal */}
              {showUnitEl && (
                <div
                  className="rounded-full flex flex-col items-center justify-center text-white shrink-0 relative z-10"
                  style={{
                    width: px(92),
                    height: px(92),
                    marginRight: `-${px(26)}`,
                    border: `${px(3.5)} solid #FFFFFF`,
                    background:
                      'radial-gradient(circle at 28% 28%, #FBBF24 0%, #EA580C 52%, #B45309 100%)',
                    boxShadow: '0 10px 20px rgba(180, 83, 9, 0.35)',
                    padding: px(4),
                  }}
                >
                  <div
                    className="w-full h-full rounded-full flex flex-col items-center justify-center"
                    style={{
                      border: `${px(1.4)} dashed rgba(255, 255, 255, 0.65)`,
                    }}
                  >
                    <span
                      className="font-black leading-none tracking-tight font-mono"
                      style={{
                        fontSize: `${28 * u}px`,
                        textShadow: '0 2px 4px rgba(0,0,0,0.2)',
                      }}
                    >
                      {weightVal}
                    </span>
                    <span
                      className="font-black leading-tight"
                      style={{ fontSize: `${13 * u}px`, marginTop: px(2) }}
                    >
                      {weightUnitAr}
                    </span>
                    {weightUnitEn && (
                      <span
                        className="font-extrabold uppercase leading-none opacity-95"
                        style={{ fontSize: `${9 * u}px` }}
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

        {/* 3. BOTTOM TRUST & QUALITY BADGES STRIP */}
        {showFooterEl && (
          <div className="w-full shrink-0" style={{ marginTop: px(8) }}>
            <div
              className="w-full bg-white/95 border border-slate-200/90 shadow-md flex items-center justify-around"
              style={{
                borderRadius: px(16),
                padding: `${px(8)} ${px(12)}`,
                gap: px(6),
              }}
            >
              {/* Badge 1: Saudi Made */}
              <div className="flex items-center" style={{ gap: px(7) }}>
                <div
                  className="rounded-full flex items-center justify-center shrink-0"
                  style={{
                    width: px(38),
                    height: px(38),
                    border: `${px(1.8)} solid ${palette.badgeStroke}`,
                    backgroundColor: palette.badgeBgTint,
                  }}
                >
                  <svg viewBox="0 0 24 24" style={{ width: px(21), height: px(21) }} fill={palette.badgeStroke}>
                    <path d="M12 3c-2 2-3 4-3 6h6c0-2-1-4-3-6zm-5 5c-1.5 1-2.5 2.5-2.5 4h5c0-1.5-.8-3-2.5-4zm10 0c-1.7 1-2.5 2.5-2.5 4h5c0-1.5-1-3-2.5-4zM11 11h2v10h-2V11z" />
                  </svg>
                </div>
                <div className="flex flex-col text-right leading-tight">
                  <span className="font-black text-slate-800" style={{ fontSize: px(10.5) }}>
                    صناعة سعودية
                  </span>
                  <span className="font-extrabold text-slate-500 uppercase" style={{ fontSize: px(7.8) }}>
                    SAUDI MADE
                  </span>
                </div>
              </div>

              {/* Badge 2: Halal */}
              <div className="flex items-center" style={{ gap: px(7) }}>
                <div
                  className="rounded-full text-white flex flex-col items-center justify-center shrink-0 leading-none"
                  style={{
                    width: px(38),
                    height: px(38),
                    border: `${px(1.8)} solid ${palette.badgeStroke}`,
                    backgroundColor: palette.badgeStroke,
                  }}
                >
                  <span className="font-black" style={{ fontSize: px(10.5) }}>
                    حلال
                  </span>
                  <span className="font-bold uppercase" style={{ fontSize: px(6.5) }}>
                    HALAL
                  </span>
                </div>
                <div className="flex flex-col text-right leading-tight">
                  <span className="font-black text-slate-800" style={{ fontSize: px(10.5) }}>
                    حلال
                  </span>
                  <span className="font-extrabold text-slate-500 uppercase" style={{ fontSize: px(7.8) }}>
                    HALAL
                  </span>
                </div>
              </div>

              {/* Badge 3: High Quality */}
              <div className="flex items-center" style={{ gap: px(7) }}>
                <div
                  className="rounded-full flex items-center justify-center shrink-0"
                  style={{
                    width: px(38),
                    height: px(38),
                    border: `${px(1.8)} solid ${palette.badgeStroke}`,
                    backgroundColor: palette.badgeBgTint,
                  }}
                >
                  <svg viewBox="0 0 24 24" style={{ width: px(20), height: px(20) }} fill={palette.badgeStroke}>
                    <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z" />
                  </svg>
                </div>
                <div className="flex flex-col text-right leading-tight">
                  <span className="font-black text-slate-800" style={{ fontSize: px(10.5) }}>
                    جودة عالية
                  </span>
                  <span className="font-extrabold text-slate-500 uppercase" style={{ fontSize: px(7.8) }}>
                    HIGH QUALITY
                  </span>
                </div>
              </div>

              {/* Badge 4: Frozen to Lock Freshness */}
              <div className="flex items-center" style={{ gap: px(7) }}>
                <div
                  className="rounded-full flex items-center justify-center shrink-0"
                  style={{
                    width: px(38),
                    height: px(38),
                    border: `${px(1.8)} solid ${palette.badgeStroke}`,
                    backgroundColor: palette.badgeBgTint,
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    style={{ width: px(21), height: px(21) }}
                    fill="none"
                    stroke={palette.badgeStroke}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  >
                    <line x1="12" y1="2" x2="12" y2="22" />
                    <line x1="3.34" y1="7" x2="20.66" y2="17" />
                    <line x1="20.66" y1="7" x2="3.34" y2="17" />
                  </svg>
                </div>
                <div className="flex flex-col text-right leading-tight">
                  <span className="font-black text-slate-800" style={{ fontSize: px(9.5) }}>
                    مجمد للحفاظ على الطزاجة
                  </span>
                  <span className="font-extrabold text-slate-500 uppercase" style={{ fontSize: px(7.2) }}>
                    FROZEN TO LOCK FRESHNESS
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Accent Ribbon with Gold Highlight */}
            <div
              className="w-full"
              style={{
                height: px(6),
                marginTop: px(6),
                background: `linear-gradient(90deg, transparent 0%, ${palette.bannerStart} 18%, #FACC15 50%, ${palette.bannerEnd} 82%, transparent 100%)`,
                borderRadius: px(999),
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
