import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  GripVertical,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Move,
  PinOff,
  RotateCcw,
  Settings as SettingsIcon,
  Star,
} from 'lucide-react';
import { DesktopAppDef, VfsNode } from './FileManager';
import { RichAppIcon, RichFolderGlyph, RichFolderIcon, RichVfsIcon } from './AppIcons';

export interface DesktopAppItem extends DesktopAppDef {
  gradient?: string;
}

export interface DesktopFolderModel {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  color: string;
  gradient: string;
  apps: DesktopAppItem[];
}

export type DesktopCanvasEntry =
  | { kind: 'folder'; id: string; label: string; groupTitle: string; folder: DesktopFolderModel }
  | { kind: 'app'; id: string; label: string; groupTitle: string; app: DesktopAppItem }
  | { kind: 'vfs'; id: string; label: string; groupTitle: string; node: VfsNode };

export interface DesktopItemPosition {
  /** Distance in px from the RIGHT edge of the RTL desktop canvas */
  right: number;
  /** Distance in px from the TOP edge of the desktop canvas */
  top: number;
}

export interface DesktopFolderSize {
  width: number;
  height: number;
}

export const DEFAULT_FOLDER_SIZE: DesktopFolderSize = { width: 372, height: 280 };

const FOLDER_SIZE_PRESETS: Array<{ key: 'sm' | 'md' | 'lg'; label: string; title: string; size: DesktopFolderSize }> = [
  { key: 'sm', label: 'ص', title: 'حجم صغير', size: { width: 292, height: 220 } },
  { key: 'md', label: 'م', title: 'حجم متوسط', size: { width: 372, height: 280 } },
  { key: 'lg', label: 'ك', title: 'حجم كبير', size: { width: 512, height: 392 } },
];

const MIN_FOLDER_W = 260;
const MAX_FOLDER_W = 720;
const MIN_FOLDER_H = 190;
const MAX_FOLDER_H = 600;

interface DesktopCanvasGridProps {
  entries: DesktopCanvasEntry[];
  positions: Record<string, DesktopItemPosition>;
  folderSizes: Record<string, DesktopFolderSize>;
  expandedFolderIds: string[];
  iconSize: 'sm' | 'md' | 'lg';
  alignFlow: 'vertical' | 'horizontal';
  isLightWallpaper: boolean;
  showDesktopWidgets: boolean;
  selectedId: string | null;
  favorites: string[];
  hasCustomLayout: boolean;
  onSelect: (id: string | null) => void;
  onOpenFolder: (folderId: string) => void;
  onOpenApp: (appId: string, folderOverride?: string) => void;
  onToggleFavorite: (appId: string, e?: React.MouseEvent) => void;
  onToggleFolderExpanded: (folderId: string) => void;
  onExpandAllFolders: () => void;
  onCollapseAllFolders: () => void;
  onResizeFolder: (folderId: string, size: DesktopFolderSize) => void;
  onUnpinDesktopApp: (appId: string) => void;
  onMovePosition: (id: string, pos: DesktopItemPosition) => void;
  onSwapOrder: (sourceId: string, targetId: string) => void;
  onAutoArrange: () => void;
  onToggleAlignFlow: () => void;
  onOpenCustomize: () => void;
  onResetLayout: () => void;
  onItemContextMenu: (
    e: React.MouseEvent,
    payload: { folderId?: string; appId?: string; nodeId?: string }
  ) => void;
}

const SNAP_GRID = 12;
const TOP_BAR_OFFSET = 58;
const EDGE_PAD = 16;

function snap(v: number): number {
  return Math.round(v / SNAP_GRID) * SNAP_GRID;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const DesktopCanvasGrid: React.FC<DesktopCanvasGridProps> = ({
  entries,
  positions,
  folderSizes,
  expandedFolderIds,
  iconSize,
  alignFlow,
  isLightWallpaper,
  showDesktopWidgets,
  selectedId,
  favorites,
  hasCustomLayout,
  onSelect,
  onOpenFolder,
  onOpenApp,
  onToggleFavorite,
  onToggleFolderExpanded,
  onExpandAllFolders,
  onCollapseAllFolders,
  onResizeFolder,
  onUnpinDesktopApp,
  onMovePosition,
  onSwapOrder,
  onAutoArrange,
  onToggleAlignFlow,
  onOpenCustomize,
  onResetLayout,
  onItemContextMenu,
}) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 760,
  }));

  const [dragState, setDragState] = useState<{
    id: string;
    right: number;
    top: number;
    moved: boolean;
    swapTargetId: string | null;
  } | null>(null);

  const [resizeState, setResizeState] = useState<{
    folderId: string;
    width: number;
    height: number;
  } | null>(null);

  const suppressNextClickRef = useRef<string | null>(null);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isDesktop = viewport.w >= 768;
  const expandedSet = useMemo(() => new Set(expandedFolderIds), [expandedFolderIds]);

  const folderEntriesCount = useMemo(
    () => entries.filter((e) => e.kind === 'folder').length,
    [entries]
  );
  const allFoldersExpanded = folderEntriesCount > 0 && expandedFolderIds.length >= folderEntriesCount;

  // Sizing tokens
  const standalonePx = iconSize === 'sm' ? 50 : iconSize === 'lg' ? 66 : 58;
  const cellW = iconSize === 'sm' ? 116 : iconSize === 'lg' ? 148 : 132;
  const cellH = iconSize === 'sm' ? 128 : iconSize === 'lg' ? 156 : 142;

  const leftWidgetsReserve = showDesktopWidgets && viewport.w >= 1280 ? 356 : 16;
  const usableWidth = Math.max(360, viewport.w - leftWidgetsReserve - EDGE_PAD * 2);
  const usableHeight = Math.max(360, viewport.h - 48 - TOP_BAR_OFFSET - EDGE_PAD);

  const getEffectiveFolderSize = (folderId: string): DesktopFolderSize => {
    if (resizeState?.folderId === folderId) {
      return { width: resizeState.width, height: resizeState.height };
    }
    const saved = folderSizes[folderId];
    if (saved) {
      return {
        width: clamp(saved.width, MIN_FOLDER_W, Math.min(MAX_FOLDER_W, usableWidth)),
        height: clamp(saved.height, MIN_FOLDER_H, MAX_FOLDER_H),
      };
    }
    return {
      width: Math.min(DEFAULT_FOLDER_SIZE.width, usableWidth),
      height: DEFAULT_FOLDER_SIZE.height,
    };
  };

  // Compute deterministic non-overlapping default grid slots for items without saved free positions
  const computedPositions = useMemo(() => {
    const out: Record<string, DesktopItemPosition> = {};
    const maxCols = Math.max(2, Math.floor(usableWidth / cellW));
    const maxRows = Math.max(2, Math.floor(usableHeight / cellH));

    // Separate auto-flow cursor for expanded glass folders so expanding all folders never clips/overlaps
    let expCursorRight = EDGE_PAD;
    let expCursorTop = TOP_BAR_OFFSET;
    let expRowMaxH = 0;

    let col = 0;
    let row = 0;

    entries.forEach((entry) => {
      const saved = positions[entry.id];
      const isExpanded = entry.kind === 'folder' && expandedSet.has(entry.id);
      const fSize = isExpanded ? getEffectiveFolderSize(entry.id) : null;
      const itemW = fSize ? fSize.width : cellW;

      if (saved) {
        const maxRight = Math.max(EDGE_PAD, viewport.w - leftWidgetsReserve - itemW - 12);
        out[entry.id] = {
          right: Math.min(maxRight, Math.max(EDGE_PAD, saved.right)),
          top: Math.max(TOP_BAR_OFFSET, saved.top),
        };
        return;
      }

      if (isExpanded && fSize) {
        if (expCursorRight + fSize.width > EDGE_PAD + usableWidth && expCursorRight > EDGE_PAD) {
          expCursorRight = EDGE_PAD;
          expCursorTop += expRowMaxH + 16;
          expRowMaxH = 0;
        }
        const maxRight = Math.max(EDGE_PAD, viewport.w - leftWidgetsReserve - fSize.width - 12);
        out[entry.id] = {
          right: Math.min(maxRight, expCursorRight),
          top: expCursorTop,
        };
        expCursorRight += fSize.width + 16;
        expRowMaxH = Math.max(expRowMaxH, fSize.height);
        return;
      }

      const compactBaseTop = expRowMaxH > 0 ? expCursorTop + expRowMaxH + 20 : TOP_BAR_OFFSET;
      out[entry.id] = {
        right: EDGE_PAD + col * cellW,
        top: compactBaseTop + row * cellH,
      };

      if (alignFlow === 'vertical') {
        row += 1;
        if (row >= maxRows) {
          row = 0;
          col += 1;
        }
      } else {
        col += 1;
        if (col >= maxCols) {
          col = 0;
          row += 1;
        }
      }
    });

    return out;
  }, [
    entries,
    positions,
    folderSizes,
    resizeState,
    expandedSet,
    alignFlow,
    cellW,
    cellH,
    usableWidth,
    usableHeight,
    viewport.w,
    leftWidgetsReserve,
  ]);

  // Ensure scrollable height covers the lowest placed item
  const minCanvasHeight = useMemo(() => {
    let maxBottom = 540;
    entries.forEach((entry) => {
      const pos = dragState?.id === entry.id ? { top: dragState.top } : computedPositions[entry.id];
      if (!pos) return;
      const isExpanded = entry.kind === 'folder' && expandedSet.has(entry.id);
      const estH = isExpanded ? getEffectiveFolderSize(entry.id).height : cellH;
      maxBottom = Math.max(maxBottom, pos.top + estH + 40);
    });
    return maxBottom;
  }, [entries, computedPositions, dragState, expandedSet, folderSizes, resizeState, cellH]);

  const startFolderResize = (
    folderId: string,
    mode: 'width' | 'height' | 'both',
    e: React.PointerEvent
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    const startSize = getEffectiveFolderSize(folderId);
    const startX = e.clientX;
    const startY = e.clientY;
    const maxW = Math.min(MAX_FOLDER_W, Math.max(MIN_FOLDER_W, usableWidth));

    let latestW = startSize.width;
    let latestH = startSize.height;

    document.body.style.userSelect = 'none';
    setResizeState({ folderId, width: latestW, height: latestH });

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      if (mode === 'width' || mode === 'both') {
        // In RTL canvas anchored from RIGHT edge, dragging LEFT (dx < 0) widens the folder card
        latestW = clamp(Math.round(startSize.width - dx), MIN_FOLDER_W, maxW);
      }
      if (mode === 'height' || mode === 'both') {
        latestH = clamp(Math.round(startSize.height + dy), MIN_FOLDER_H, MAX_FOLDER_H);
      }

      setResizeState({ folderId, width: latestW, height: latestH });
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.body.style.userSelect = '';

      setResizeState(null);
      onResizeFolder(folderId, {
        width: clamp(snap(latestW), MIN_FOLDER_W, maxW),
        height: clamp(snap(latestH), MIN_FOLDER_H, MAX_FOLDER_H),
      });
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const startPointerDrag = (entry: DesktopCanvasEntry, e: React.PointerEvent) => {
    if (!isDesktop) return;
    if (e.button !== 0) return;

    // Don't start drag when interacting with buttons, inner app icons, or resize handles
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-no-drag="true"]')) return;

    const currentPos = computedPositions[entry.id] || { right: EDGE_PAD, top: TOP_BAR_OFFSET };
    const startX = e.clientX;
    const startY = e.clientY;
    const itemEl = itemRefs.current[entry.id];
    const itemW = itemEl ? Math.round(itemEl.getBoundingClientRect().width) : cellW;
    const maxRight = Math.max(EDGE_PAD, viewport.w - leftWidgetsReserve - itemW - 12);

    let moved = false;
    let latestRight = currentPos.right;
    let latestTop = currentPos.top;
    let swapTargetId: string | null = null;

    const findSwapTarget = (clientX: number, clientY: number): string | null => {
      for (const other of entries) {
        if (other.id === entry.id) continue;
        const el = itemRefs.current[other.id];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const padX = r.width * 0.14;
        const padY = r.height * 0.14;
        if (
          clientX >= r.left + padX &&
          clientX <= r.right - padX &&
          clientY >= r.top + padY &&
          clientY <= r.bottom - padY
        ) {
          return other.id;
        }
      }
      return null;
    };

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      if (!moved && Math.hypot(dx, dy) < 6) return;

      if (!moved) {
        moved = true;
        onSelect(entry.id);
        document.body.style.userSelect = 'none';
      }

      latestRight = Math.min(maxRight, Math.max(EDGE_PAD, Math.round(currentPos.right - dx)));
      latestTop = Math.max(TOP_BAR_OFFSET, Math.round(currentPos.top + dy));
      swapTargetId = findSwapTarget(moveEvent.clientX, moveEvent.clientY);

      setDragState({
        id: entry.id,
        right: latestRight,
        top: latestTop,
        moved: true,
        swapTargetId,
      });
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.body.style.userSelect = '';

      if (moved) {
        suppressNextClickRef.current = entry.id;
        window.setTimeout(() => {
          if (suppressNextClickRef.current === entry.id) {
            suppressNextClickRef.current = null;
          }
        }, 120);

        if (swapTargetId) {
          onSwapOrder(entry.id, swapTargetId);
        } else {
          onMovePosition(entry.id, {
            right: Math.min(maxRight, Math.max(EDGE_PAD, snap(latestRight))),
            top: Math.max(TOP_BAR_OFFSET, snap(latestTop)),
          });
        }
      }

      setDragState(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const openEntry = (entry: DesktopCanvasEntry) => {
    if (suppressNextClickRef.current === entry.id) return;
    if (entry.kind === 'folder') {
      onOpenFolder(entry.folder.id);
    } else if (entry.kind === 'app') {
      onOpenApp(entry.app.id);
    } else {
      onOpenApp('file_manager', entry.node.kind === 'folder' ? entry.node.id : 'desktop');
    }
  };

  const renderCompactFolderCard = (entry: Extract<DesktopCanvasEntry, { kind: 'folder' }>) => {
    const isSelected = selectedId === entry.id;
    const isDragging = dragState?.id === entry.id;
    const isSwapTarget = dragState?.swapTargetId === entry.id;

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(entry.id);
          openEntry(entry);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            openEntry(entry);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSelect(entry.id);
          onItemContextMenu(e, { folderId: entry.folder.id });
        }}
        className={`group/tile relative ${
          isDesktop ? 'w-[124px]' : 'w-full'
        } p-2.5 rounded-[20px] flex flex-col items-center gap-2 transition-all border text-center cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isDragging
            ? 'scale-105 shadow-2xl ring-2 ring-blue-500/80 bg-white/55 backdrop-blur-xl border-blue-300'
            : isSwapTarget
            ? 'ring-2 ring-blue-500 bg-blue-500/18 border-blue-400 scale-105'
            : isSelected
            ? isLightWallpaper
              ? 'bg-white/58 backdrop-blur-xl border-blue-400/70 shadow-[0_8px_22px_-8px_rgba(37,99,235,0.22)]'
              : 'bg-white/18 border-white/35 backdrop-blur-md'
            : isLightWallpaper
            ? 'bg-white/32 backdrop-blur-xl border-white/65 hover:bg-white/55 hover:border-blue-300/70 shadow-[0_6px_20px_-10px_rgba(79,70,229,0.16)]'
            : 'bg-white/[0.06] backdrop-blur-md border-white/12 hover:bg-white/14'
        }`}
      >
        {/* Quick Expand Transparent Glass Folder on Desktop Button */}
        <button
          type="button"
          data-no-drag="true"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFolderExpanded(entry.folder.id);
          }}
          title="توسيع المجلد كلوحة زجاجية شفافة قابلة لتغيير الحجم"
          aria-label={`توسيع مجلد ${entry.folder.title}`}
          className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 transition-all z-20 shadow-xs ${
            isLightWallpaper
              ? 'bg-white/85 text-blue-600 border border-white hover:bg-blue-600 hover:text-white'
              : 'bg-slate-900/75 text-white/85 hover:bg-blue-600 hover:text-white'
          }`}
        >
          <Maximize2 size={11} />
        </button>

        {/* Dimensional 3D Folder with Peeking Miniature App Icons */}
        <div className="transition-transform duration-200 group-hover/tile:-translate-y-0.5">
          <RichFolderIcon
            folderId={entry.folder.id}
            count={entry.folder.apps.length}
            previewAppIds={entry.folder.apps.map((a) => a.id)}
            size={iconSize}
          />
        </div>

        {/* Folder Arabic Title & Count */}
        <div className="w-full pointer-events-none">
          <span
            className={`block text-xs font-extrabold leading-snug line-clamp-2 break-words ${
              isLightWallpaper
                ? 'text-slate-900'
                : 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]'
            }`}
          >
            {entry.folder.title}
          </span>
          <span
            className={`block text-[10px] font-bold mt-0.5 tabular-nums ${
              isLightWallpaper ? 'text-slate-600' : 'text-white/75'
            }`}
          >
            {entry.folder.apps.length}{' '}
            {entry.folder.apps.length === 2 ? 'برنامجان' : entry.folder.apps.length <= 10 ? 'برامج' : 'برنامج'}
          </span>
        </div>

        {isSwapTarget && (
          <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold shadow-md whitespace-nowrap pointer-events-none">
            تبديل المكان
          </span>
        )}
      </div>
    );
  };

  const renderExpandedFolderCard = (entry: Extract<DesktopCanvasEntry, { kind: 'folder' }>) => {
    const isDragging = dragState?.id === entry.id;
    const isResizing = resizeState?.folderId === entry.id;
    const isSwapTarget = dragState?.swapTargetId === entry.id;
    const size = getEffectiveFolderSize(entry.id);

    const activePresetKey = FOLDER_SIZE_PRESETS.find(
      (p) => Math.abs(p.size.width - size.width) <= 20 && Math.abs(p.size.height - size.height) <= 20
    )?.key;

    return (
      <div
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSelect(entry.id);
          onItemContextMenu(e, { folderId: entry.folder.id });
        }}
        style={
          isDesktop
            ? { width: `${size.width}px`, height: `${size.height}px` }
            : { height: `${Math.max(210, Math.min(440, size.height))}px` }
        }
        className={`relative flex flex-col ${
          isDesktop ? '' : 'w-full'
        } rounded-[24px] backdrop-blur-2xl border overflow-hidden transition-shadow ${
          isLightWallpaper
            ? 'bg-white/80 border-[#EEEEEE] shadow-[0_8px_28px_-10px_rgba(0,0,0,0.06)]'
            : 'bg-slate-950/38 border-white/22 shadow-[0_18px_44px_rgba(0,0,0,0.38)]'
        } ${isDragging ? 'ring-2 ring-[#111111] scale-[1.01] shadow-2xl' : ''} ${
          isResizing ? 'ring-2 ring-[#111111] shadow-2xl' : ''
        } ${isSwapTarget ? 'ring-2 ring-[#111111]' : ''}`}
      >
        {/* Draggable Glass Card Header */}
        <div
          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b shrink-0 cursor-grab active:cursor-grabbing ${
            isLightWallpaper
              ? 'border-[#EEEEEE] bg-white/75'
              : 'border-white/12 bg-white/[0.05]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripVertical
              size={14}
              className={isLightWallpaper ? 'text-[#999999] shrink-0' : 'text-white/45 shrink-0'}
            />
            <RichFolderGlyph folderId={entry.folder.id} size={28} className="shrink-0" />
            <div className="min-w-0">
              <div
                className={`text-xs font-extrabold truncate ${
                  isLightWallpaper ? 'text-[#111111]' : 'text-white'
                }`}
              >
                {entry.folder.title}
              </div>
              <div
                className={`text-[10px] font-semibold tabular-nums ${
                  isLightWallpaper ? 'text-[#777777]' : 'text-white/65'
                }`}
              >
                {entry.folder.apps.length} برنامج
                {isResizing && ` · ${size.width}×${size.height}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0" data-no-drag="true">
            {/* Compact S / M / L Size Controls (Touch + Desktop) */}
            <div
              className={`flex items-center p-0.5 rounded-full border text-[10px] font-bold ${
                isLightWallpaper
                  ? 'bg-[#F4F4F6] border-[#EEEEEE]'
                  : 'bg-black/25 border-white/15'
              }`}
              role="group"
              aria-label="تغيير حجم المجلد"
            >
              {FOLDER_SIZE_PRESETS.map((preset) => {
                const isActive = activePresetKey === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onResizeFolder(entry.folder.id, preset.size);
                    }}
                    title={preset.title}
                    className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                      isActive
                        ? 'bg-[#111111] text-white'
                        : isLightWallpaper
                        ? 'text-[#777777] hover:bg-white hover:text-[#111111]'
                        : 'text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFolder(entry.folder.id);
              }}
              title="فتح في نافذة"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                isLightWallpaper
                  ? 'text-[#777777] hover:bg-[#F4F4F6] hover:text-[#111111]'
                  : 'text-white/75 hover:bg-white/14 hover:text-white'
              }`}
            >
              <ExternalLink size={13} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFolderExpanded(entry.folder.id);
              }}
              title="تصغير كأيقونة على سطح المكتب"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                isLightWallpaper
                  ? 'text-[#777777] hover:bg-[#F4F4F6] hover:text-[#111111]'
                  : 'text-white/75 hover:bg-white/14 hover:text-white'
              }`}
            >
              <Minimize2 size={13} />
            </button>
          </div>
        </div>

        {/* Auto-Reflowing Apps Grid Inside Transparent Glass Card */}
        <div
          className="flex-1 p-2.5 overflow-y-auto custom-scrollbar"
          data-no-drag="true"
        >
          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))',
            }}
          >
            {entry.folder.apps.map((app) => {
              const isFav = favorites.includes(app.id);
              return (
                <div key={app.id} className="group/mini relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenApp(app.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onItemContextMenu(e, { appId: app.id });
                    }}
                    title={app.label}
                    className={`w-full p-2 rounded-2xl flex flex-col items-center gap-1.5 transition-all text-center ${
                      isLightWallpaper
                        ? 'hover:bg-[#F7F7FA]'
                        : 'hover:bg-white/14'
                    }`}
                  >
                    <RichAppIcon
                      appId={app.id}
                      size={44}
                      className="transition-transform duration-150 group-hover/mini:scale-105"
                    />
                    <span
                      className={`text-[10.5px] font-bold leading-snug line-clamp-2 break-words w-full ${
                        isLightWallpaper
                          ? 'text-[#111111]'
                          : 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]'
                      }`}
                    >
                      {app.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(app.id, e);
                    }}
                    title={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                    className={`absolute top-1 left-1 w-4 h-4 rounded-full flex items-center justify-center transition-opacity ${
                      isFav
                        ? 'opacity-100 text-amber-500'
                        : isLightWallpaper
                        ? 'opacity-0 group-hover/mini:opacity-100 text-slate-400 hover:text-amber-500'
                        : 'opacity-0 group-hover/mini:opacity-100 text-white/60 hover:text-amber-400'
                    }`}
                  >
                    <Star size={10} className={isFav ? 'fill-amber-400' : ''} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Interactive Width & Height Resize Handles */}
        {isDesktop && (
          <div
            data-no-drag="true"
            onPointerDown={(e) => startFolderResize(entry.folder.id, 'width', e)}
            title="اسحب لتغيير العرض"
            aria-label="تغيير عرض المجلد"
            className="absolute top-10 bottom-4 left-0 w-2.5 cursor-ew-resize z-30 group/rw flex items-center justify-start pl-0.5 touch-none"
          >
            <span className="w-1 h-9 rounded-full bg-blue-500/0 group-hover/rw:bg-blue-500/60 transition-colors" />
          </div>
        )}

        <div
          data-no-drag="true"
          onPointerDown={(e) => startFolderResize(entry.folder.id, 'height', e)}
          title="اسحب لتغيير الارتفاع"
          aria-label="تغيير ارتفاع المجلد"
          className="absolute bottom-0 left-5 right-5 h-2.5 cursor-ns-resize z-30 group/rh flex items-end justify-center pb-0.5 touch-none"
        >
          <span className="h-1 w-10 rounded-full bg-blue-500/0 group-hover/rh:bg-blue-500/60 transition-colors" />
        </div>

        {isDesktop && (
          <div
            data-no-drag="true"
            onPointerDown={(e) => startFolderResize(entry.folder.id, 'both', e)}
            title="اسحب لتغيير العرض والارتفاع معًا"
            aria-label="تغيير عرض وارتفاع المجلد"
            className="absolute bottom-0 left-0 w-5 h-5 cursor-nesw-resize z-40 flex items-end justify-start p-1 touch-none group/rc"
          >
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              className={`transition-colors ${
                isLightWallpaper
                  ? 'text-slate-400 group-hover/rc:text-blue-600'
                  : 'text-white/40 group-hover/rc:text-blue-400'
              }`}
            >
              <path
                d="M1 2L8 9M1 6L4 9"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}
      </div>
    );
  };

  const renderStandaloneAppTile = (entry: Extract<DesktopCanvasEntry, { kind: 'app' }>) => {
    const isSelected = selectedId === entry.id;
    const isDragging = dragState?.id === entry.id;
    const isSwapTarget = dragState?.swapTargetId === entry.id;

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(entry.id);
          openEntry(entry);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            openEntry(entry);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSelect(entry.id);
          onItemContextMenu(e, { appId: entry.app.id });
        }}
        className={`group/tile relative ${
          isDesktop ? 'w-[116px]' : 'w-full'
        } p-2.5 rounded-[20px] flex flex-col items-center gap-2 transition-all border text-center cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isDragging
            ? 'scale-105 shadow-2xl ring-2 ring-blue-500/80 bg-white/55 backdrop-blur-xl border-blue-300'
            : isSwapTarget
            ? 'ring-2 ring-blue-500 bg-blue-500/18 border-blue-400 scale-105'
            : isSelected
            ? isLightWallpaper
              ? 'bg-white/60 backdrop-blur-xl border-blue-400/70'
              : 'bg-white/18 border-white/30 backdrop-blur-md'
            : isLightWallpaper
            ? 'bg-white/28 backdrop-blur-xl border-white/55 hover:bg-white/55 hover:border-blue-300/70'
            : 'border-transparent hover:bg-white/12'
        }`}
      >
        <button
          type="button"
          data-no-drag="true"
          onClick={(e) => {
            e.stopPropagation();
            onUnpinDesktopApp(entry.app.id);
          }}
          title="إزالة الاختصار من سطح المكتب (يبقى داخل مجلده)"
          aria-label={`إزالة ${entry.app.label} من سطح المكتب`}
          className={`absolute top-1.5 left-1.5 w-5 h-5 rounded-full flex items-center justify-center opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 transition-all z-10 ${
            isLightWallpaper
              ? 'bg-white/90 text-slate-500 hover:text-red-600'
              : 'bg-slate-900/75 text-white/75 hover:bg-red-600 hover:text-white'
          }`}
        >
          <PinOff size={10} />
        </button>

        <RichAppIcon
          appId={entry.app.id}
          size={standalonePx}
          className="pointer-events-none transition-transform duration-200 group-hover/tile:-translate-y-1"
        />
        <span
          className={`text-[11.5px] font-bold leading-snug line-clamp-2 break-words w-full pointer-events-none ${
            isLightWallpaper
              ? 'text-[#111111]'
              : 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]'
          }`}
        >
          {entry.app.label}
        </span>

        {isSwapTarget && (
          <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold shadow-md whitespace-nowrap pointer-events-none">
            تبديل المكان
          </span>
        )}
      </div>
    );
  };

  const renderVfsTile = (entry: Extract<DesktopCanvasEntry, { kind: 'vfs' }>) => {
    const isSelected = selectedId === entry.id;
    const isDragging = dragState?.id === entry.id;
    const isSwapTarget = dragState?.swapTargetId === entry.id;

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(entry.id);
          openEntry(entry);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            openEntry(entry);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSelect(entry.id);
          onItemContextMenu(e, { nodeId: entry.id });
        }}
        className={`group/tile relative ${
          isDesktop ? 'w-[116px]' : 'w-full'
        } p-2.5 rounded-[20px] flex flex-col items-center gap-2 transition-all border text-center cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isDragging
            ? 'scale-105 shadow-2xl ring-2 ring-blue-500/80 bg-white/55 backdrop-blur-xl border-blue-300'
            : isSwapTarget
            ? 'ring-2 ring-blue-500 bg-blue-500/18 border-blue-400 scale-105'
            : isSelected
            ? isLightWallpaper
              ? 'bg-white/60 backdrop-blur-xl border-blue-400/70'
              : 'bg-white/18 border-white/30 backdrop-blur-md'
            : isLightWallpaper
            ? 'bg-white/28 backdrop-blur-xl border-white/55 hover:bg-white/55 hover:border-blue-300/70'
            : 'border-transparent hover:bg-white/12'
        }`}
      >
        <div className="pointer-events-none transition-transform duration-200 group-hover/tile:-translate-y-0.5">
          <RichVfsIcon kind={entry.node.kind} size={standalonePx} />
        </div>
        <span
          className={`text-[11.5px] font-extrabold leading-snug line-clamp-2 break-words w-full pointer-events-none ${
            isLightWallpaper
              ? 'text-slate-900'
              : 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]'
          }`}
        >
          {entry.label}
        </span>
      </div>
    );
  };

  return (
    <div
      ref={canvasRef}
      className={`relative z-10 h-full w-full overflow-y-auto overflow-x-hidden custom-scrollbar ${
        showDesktopWidgets ? 'xl:pl-[356px]' : ''
      }`}
    >
      {/* Compact Muse Glass Desktop Control Strip */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="sticky top-0 z-30 px-4 pt-3 pb-1.5 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
      >
        <div
          className={`pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full backdrop-blur-xl border text-[11.5px] font-semibold ${
            isLightWallpaper
              ? 'bg-white/90 border-[#EEEEEE] text-[#777777] shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)]'
              : 'bg-slate-950/38 border-white/16 text-white/90 shadow-md'
          }`}
        >
          <Move size={13} className={isLightWallpaper ? 'text-[#111111]' : 'text-white/80'} />
          <span className="hidden sm:inline">اسحب المجلدات للترتيب أو اسحب الحواف لتغيير العرض والارتفاع</span>
          <span className="sm:hidden">الأقسام والمجلدات</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap">
          {folderEntriesCount > 0 && (
            <button
              type="button"
              onClick={allFoldersExpanded ? onCollapseAllFolders : onExpandAllFolders}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-xl border text-[11.5px] font-bold transition-colors ${
                allFoldersExpanded
                  ? 'bg-[#111111] border-[#111111] text-white hover:bg-[#262626]'
                  : isLightWallpaper
                  ? 'bg-white/95 border-[#EEEEEE] text-[#111111] hover:bg-[#F7F7FA]'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
              title={
                allFoldersExpanded
                  ? 'تصغير جميع المجلدات إلى أيقونات'
                  : 'عرض جميع المجلدات كلوحات زجاجية شفافة قابلة لتغيير الحجم'
              }
            >
              {allFoldersExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span>{allFoldersExpanded ? 'تصغير كأيقونات' : 'توسيع كل المجلدات'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCustomize}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-xl border text-[11.5px] font-bold transition-colors ${
              isLightWallpaper
                ? 'bg-white/95 border-[#EEEEEE] text-[#111111] hover:bg-[#F7F7FA]'
                : 'bg-slate-950/40 border-white/18 text-white hover:bg-white/16'
            }`}
            title="تثبيت أي برنامج كأيقونة مباشرة على سطح المكتب"
          >
            <SettingsIcon size={13} className={isLightWallpaper ? 'text-[#555555]' : 'text-white/80'} />
            <span>أيقونات سطح المكتب</span>
          </button>

          {isDesktop && (
            <button
              type="button"
              onClick={onToggleAlignFlow}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-xl border text-[11.5px] font-bold transition-colors ${
                isLightWallpaper
                  ? 'bg-white/95 border-[#EEEEEE] text-[#777777] hover:text-[#111111] hover:bg-[#F7F7FA]'
                  : 'bg-slate-950/38 border-white/16 text-white/85 hover:bg-white/14'
              }`}
              title="التبديل بين الترتيب العمودي والأفقي"
            >
              <LayoutGrid size={13} />
              <span>{alignFlow === 'vertical' ? 'أعمدة' : 'صفوف'}</span>
            </button>
          )}

          {Object.keys(positions).length > 0 && isDesktop && (
            <button
              type="button"
              onClick={onAutoArrange}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-xl border text-[11.5px] font-bold transition-colors ${
                isLightWallpaper
                  ? 'bg-white/95 border-[#EEEEEE] text-[#111111] hover:bg-[#F7F7FA]'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
              title="ترتيب جميع المجلدات والأيقونات تلقائيًا في شبكة منتظمة"
            >
              <LayoutGrid size={13} />
              <span>ترتيب تلقائي</span>
            </button>
          )}

          {hasCustomLayout && (
            <button
              type="button"
              onClick={onResetLayout}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-xl border text-[11.5px] font-bold transition-colors ${
                isLightWallpaper
                  ? 'bg-white/95 border-[#EEEEEE] text-[#777777] hover:text-[#111111] hover:bg-[#F7F7FA]'
                  : 'bg-slate-950/40 border-white/18 text-white/85 hover:bg-white/16'
              }`}
              title="إعادة ضبط الأماكن والأحجام والترتيب للافتراضي"
            >
              <RotateCcw size={13} />
              <span>إعادة ضبط</span>
            </button>
          )}
        </div>
      </div>

      {/* DESKTOP FREE-DRAG + RESIZABLE GLASS FOLDERS + SMART-SWAP CANVAS (md+) */}
      {isDesktop ? (
        <div
          className="relative w-full"
          style={{ minHeight: `${minCanvasHeight}px` }}
        >
          {entries.map((entry) => {
            const isDragging = dragState?.id === entry.id;
            const isResizing = resizeState?.folderId === entry.id;
            const pos = isDragging
              ? { right: dragState.right, top: dragState.top }
              : computedPositions[entry.id] || { right: EDGE_PAD, top: TOP_BAR_OFFSET };

            const isExpanded = entry.kind === 'folder' && expandedSet.has(entry.id);

            return (
              <div
                key={entry.id}
                ref={(el) => {
                  itemRefs.current[entry.id] = el;
                }}
                onPointerDown={(e) => startPointerDrag(entry, e)}
                style={{
                  position: 'absolute',
                  right: `${pos.right}px`,
                  top: `${pos.top}px`,
                  zIndex: isDragging || isResizing ? 60 : isExpanded ? 20 : 10,
                  touchAction: 'none',
                }}
                className={
                  isDragging || isResizing
                    ? 'transition-none'
                    : 'transition-[right,top] duration-200 ease-out'
                }
              >
                {entry.kind === 'folder'
                  ? isExpanded
                    ? renderExpandedFolderCard(entry)
                    : renderCompactFolderCard(entry)
                  : entry.kind === 'app'
                  ? renderStandaloneAppTile(entry)
                  : renderVfsTile(entry)}
              </div>
            );
          })}
        </div>
      ) : (
        /* MOBILE CLEAN RESPONSIVE GRID (< 768px) */
        <div className="px-3.5 pb-24 pt-2 grid grid-cols-3 sm:grid-cols-4 gap-3 items-start">
          {entries.map((entry) => {
            const isExpanded = entry.kind === 'folder' && expandedSet.has(entry.id);
            return (
              <div key={entry.id} className={isExpanded ? 'col-span-full' : ''}>
                {entry.kind === 'folder'
                  ? isExpanded
                    ? renderExpandedFolderCard(entry)
                    : renderCompactFolderCard(entry)
                  : entry.kind === 'app'
                  ? renderStandaloneAppTile(entry)
                  : renderVfsTile(entry)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
