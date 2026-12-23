import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { SPRING_SNAPPY } from './motion';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  label?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  openUpward: boolean;
}

const VIEWPORT_MARGIN = 12;
const MENU_GAP = 6;
const MAX_MENU_HEIGHT = 280;

export function SelectField({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  ariaLabel,
  label,
  id,
  disabled = false,
  className = '',
  triggerClassName = '',
  size = 'md',
  align = 'left',
}: SelectFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const listboxId = `${fieldId}-listbox`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedOption = options.find((opt) => opt.value === value);

  const findNextEnabled = useCallback(
    (start: number, delta: 1 | -1): number => {
      if (options.length === 0) return -1;
      let idx = start;
      for (let i = 0; i < options.length; i++) {
        idx = (idx + delta + options.length) % options.length;
        if (!options[idx].disabled) return idx;
      }
      return -1;
    },
    [options]
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const minMenuWidth = Math.max(rect.width, 180);
    const maxAllowedWidth = vw - VIEWPORT_MARGIN * 2;
    const width = Math.min(minMenuWidth, maxAllowedWidth);

    let left = align === 'right' ? rect.right - width : rect.left;
    if (left + width > vw - VIEWPORT_MARGIN) {
      left = vw - VIEWPORT_MARGIN - width;
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN - MENU_GAP;
    const spaceAbove = rect.top - VIEWPORT_MARGIN - MENU_GAP;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    if (openUpward) {
      setCoords({
        left,
        width,
        bottom: vh - rect.top + MENU_GAP,
        maxHeight: Math.max(120, Math.min(MAX_MENU_HEIGHT, spaceAbove)),
        openUpward: true,
      });
    } else {
      setCoords({
        left,
        width,
        top: rect.bottom + MENU_GAP,
        maxHeight: Math.max(120, Math.min(MAX_MENU_HEIGHT, spaceBelow)),
        openUpward: false,
      });
    }
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, options.length]);

  useEffect(() => {
    if (!open) return;

    const handleScrollOrResize = () => updatePosition();
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = optionRefs.current[activeIndex];
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const openMenu = (preferred?: 'selected' | 'first' | 'last') => {
    if (disabled || options.length === 0) return;
    let initial = options.findIndex((opt) => opt.value === value && !opt.disabled);
    if (preferred === 'first' || (initial < 0 && preferred !== 'last')) {
      initial = options.findIndex((opt) => !opt.disabled);
    } else if (preferred === 'last') {
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i].disabled) {
          initial = i;
          break;
        }
      }
    }
    setActiveIndex(initial);
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  const commitSelection = (opt: SelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    closeMenu(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!open) {
          openMenu('selected');
        } else {
          setActiveIndex((prev) => findNextEnabled(prev < 0 ? -1 : prev, 1));
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!open) {
          openMenu('last');
        } else {
          setActiveIndex((prev) => findNextEnabled(prev < 0 ? options.length : prev, -1));
        }
        break;
      case 'Home':
        if (open) {
          e.preventDefault();
          const first = options.findIndex((o) => !o.disabled);
          setActiveIndex(first);
        }
        break;
      case 'End':
        if (open) {
          e.preventDefault();
          for (let i = options.length - 1; i >= 0; i--) {
            if (!options[i].disabled) {
              setActiveIndex(i);
              break;
            }
          }
        }
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (!open) {
          openMenu('selected');
        } else if (activeIndex >= 0 && options[activeIndex]) {
          commitSelection(options[activeIndex]);
        }
        break;
      case 'Escape':
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          closeMenu(true);
        }
        break;
      case 'Tab':
        if (open) {
          setOpen(false);
        }
        break;
      default:
        break;
    }
  };

  const heightClass = size === 'sm' ? 'min-h-[40px] px-3 text-[13px]' : 'min-h-[46px] px-3.5 text-[14px]';

  return (
    <div className={`relative ${className}`}>
      {label && (
        <label
          htmlFor={fieldId}
          className="block text-[13px] font-medium text-[#101A2E]/75 mb-1.5"
        >
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        id={fieldId}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? closeMenu(false) : openMenu('selected'))}
        onKeyDown={handleKeyDown}
        className={`w-full rounded-[12px] border flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${heightClass} ${
          open
            ? 'bg-white border-[#0E6E78] ring-3 ring-[#0E6E78]/14 text-[#101A2E]'
            : 'bg-[#F4F7FA] hover:bg-[#EDF1F6]/80 border-[#101A2E]/[0.1] text-[#101A2E]'
        } ${triggerClassName}`}
      >
        <span className={`truncate ${selectedOption ? 'text-[#101A2E] font-medium' : 'text-[#101A2E]/50'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#0E6E78]' : 'text-[#101A2E]/50'
          }`}
          aria-hidden="true"
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={menuRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel ?? label}
                initial={{ opacity: 0, y: coords.openUpward ? 6 : -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.97 }}
                transition={SPRING_SNAPPY}
                style={{
                  position: 'fixed',
                  left: coords.left,
                  width: coords.width,
                  ...(coords.openUpward
                    ? { bottom: coords.bottom, transformOrigin: 'bottom center' }
                    : { top: coords.top, transformOrigin: 'top center' }),
                  maxHeight: coords.maxHeight,
                  zIndex: 70,
                }}
                className="glass-sheet shadow-sheet rounded-[16px] border border-[#101A2E]/[0.08] p-1.5 overflow-y-auto"
              >
                {options.map((opt, idx) => {
                  const selected = opt.value === value;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={opt.disabled}
                      onMouseEnter={() => {
                        if (!opt.disabled) setActiveIndex(idx);
                      }}
                      onClick={() => commitSelection(opt)}
                      className={`w-full rounded-[10px] px-3 py-2.5 min-h-[40px] flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        selected
                          ? 'bg-[#E4F1F2] text-[#0A565E]'
                          : active
                          ? 'bg-[#EDF1F6] text-[#101A2E]'
                          : 'text-[#101A2E] hover:bg-[#EDF1F6]'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[14px] leading-snug truncate ${selected ? 'font-semibold' : 'font-medium'}`}>
                          {opt.label}
                        </span>
                        {opt.description && (
                          <span className={`block text-[12px] leading-snug truncate mt-0.5 ${selected ? 'text-[#0A565E]/80' : 'text-[#101A2E]/55'}`}>
                            {opt.description}
                          </span>
                        )}
                      </span>
                      {selected && (
                        <Check className="w-4 h-4 shrink-0 text-[#0E6E78]" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
