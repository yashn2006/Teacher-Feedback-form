import React from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { PRESS_TAP, SPRING_SNAPPY } from './motion';

export type ButtonVariant = 'primary' | 'navy' | 'secondary' | 'ghost' | 'danger' | 'danger-subtle';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-[#0E6E78] text-white hover:bg-[#0A565E] shadow-[0_6px_18px_-8px_rgba(14,110,120,0.55)]',
  navy: 'bg-[#101A2E] text-white hover:bg-[#182744] shadow-[0_6px_18px_-8px_rgba(16,26,46,0.45)]',
  secondary: 'bg-[#F5F7FA] text-[#101A2E] hover:bg-[#E7ECF3] border border-[#101A2E]/10',
  ghost: 'bg-transparent text-[#101A2E] hover:bg-[#101A2E]/[0.06]',
  danger: 'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
  'danger-subtle': 'bg-[#FCECEB] text-[#7F1D1D] hover:bg-[#F8D9D7]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-4 py-2 text-sm rounded-[12px] gap-1.5',
  md: 'min-h-[44px] px-5 py-2.5 text-sm rounded-[12px] gap-2',
  lg: 'min-h-[50px] px-6 py-3 text-[15px] rounded-[14px] gap-2',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingLabel?: string;
  fullWidth?: boolean;
  children?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    loadingLabel,
    fullWidth = false,
    disabled,
    className = '',
    children,
    type = 'button',
    ...rest
  },
  ref
) {
  const isDisabled = disabled || loading;
  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={isDisabled}
      whileTap={isDisabled ? undefined : PRESS_TAP}
      transition={SPRING_SNAPPY}
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap select-none transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>{loadingLabel ?? children}</span>
        </>
      ) : (
        children
      )}
    </motion.button>
  );
});
