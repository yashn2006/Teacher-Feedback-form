import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SPRING_SNAPPY } from './motion';

export interface FloatingFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'placeholder' | 'size'> {
  label: string;
  error?: string | null;
  hint?: string;
  allowPasswordToggle?: boolean;
  uppercaseValue?: boolean;
}

export const FloatingField = React.forwardRef<HTMLInputElement, FloatingFieldProps>(
  function FloatingField(
    {
      label,
      error,
      hint,
      type = 'text',
      allowPasswordToggle = false,
      uppercaseValue = false,
      id,
      value,
      defaultValue,
      className = '',
      onFocus,
      onBlur,
      onChange,
      ...rest
    },
    ref
  ) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    const [focused, setFocused] = useState(false);
    const [uncontrolledHasValue, setUncontrolledHasValue] = useState(
      defaultValue !== undefined && String(defaultValue).length > 0
    );
    const [showPassword, setShowPassword] = useState(false);

    const isControlled = value !== undefined;
    const hasValue = isControlled ? String(value).length > 0 : uncontrolledHasValue;
    const isFloating = focused || hasValue;

    const isPassword = type === 'password' && allowPasswordToggle;
    const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;

    return (
      <div className="w-full">
        <div
          className={`relative flex items-center rounded-[12px] bg-[#F5F7FA] transition-colors border ${
            error
              ? 'border-[#B91C1C] bg-[#FCECEB]/40'
              : focused
              ? 'border-[#0E6E78] bg-white shadow-[0_0_0_3px_rgba(14,110,120,0.12)]'
              : 'border-[#101A2E]/12 hover:border-[#101A2E]/24'
          }`}
        >
          <input
            ref={ref}
            id={inputId}
            type={resolvedType}
            value={value}
            defaultValue={defaultValue}
            placeholder=" "
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : hint ? hintId : undefined}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            onChange={(e) => {
              if (!isControlled) setUncontrolledHasValue(e.target.value.length > 0);
              onChange?.(e);
            }}
            className={`peer w-full min-h-[56px] bg-transparent px-4 pt-5 pb-1.5 text-[15px] text-[#101A2E] focus:outline-none tabular-nums ${
              isPassword ? 'pr-12' : 'pr-4'
            } ${uppercaseValue ? 'uppercase placeholder:normal-case' : ''} ${className}`}
            {...rest}
          />
          <label
            htmlFor={inputId}
            className={`pointer-events-none absolute left-4 origin-left select-none transition-all duration-150 ${
              isFloating
                ? 'top-2 text-[11px] font-semibold tracking-normal'
                : 'top-1/2 -translate-y-1/2 text-[15px] font-normal'
            } ${
              error
                ? 'text-[#B91C1C]'
                : focused
                ? 'text-[#0E6E78]'
                : 'text-[#101A2E]/55'
            }`}
          >
            {label}
          </label>
          {isPassword && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={SPRING_SNAPPY}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
              className="absolute right-1 min-w-[44px] min-h-[44px] rounded-[10px] flex items-center justify-center text-[#101A2E]/55 hover:text-[#101A2E] hover:bg-[#101A2E]/[0.05] cursor-pointer transition-colors"
            >
              {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
            </motion.button>
          )}
        </div>
        <AnimatePresence initial={false}>
          {error ? (
            <motion.p
              key="err"
              id={errorId}
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="mt-1.5 px-1 text-[13px] font-medium text-[#B91C1C]"
            >
              {error}
            </motion.p>
          ) : hint ? (
            <p id={hintId} className="mt-1.5 px-1 text-[12px] text-[#101A2E]/55">
              {hint}
            </p>
          ) : null}
        </AnimatePresence>
      </div>
    );
  }
);
