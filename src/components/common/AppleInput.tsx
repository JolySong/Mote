import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface AppleInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  hint?: React.ReactNode;
  leadingIcon?: React.ReactNode;
  compact?: boolean;
  monospace?: boolean;
  containerClassName?: string;
}

/**
 * Apple-inspired modal input field with floating label and smooth
 * focus-magnification (compositor scale + luminous elevation ring).
 */
export const AppleInput = React.forwardRef<HTMLInputElement, AppleInputProps>(
  (
    {
      id,
      label,
      hint,
      leadingIcon,
      compact = false,
      monospace = false,
      type = 'text',
      value,
      defaultValue,
      placeholder,
      disabled,
      className = '',
      containerClassName = '',
      onFocus,
      onBlur,
      ...rest
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const [focused, setFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const isPassword = type === 'password';
    const effectiveType = isPassword ? (showPassword ? 'text' : 'password') : type;
    const currentValue = value !== undefined ? String(value) : String(defaultValue ?? '');
    const hasValue = currentValue.length > 0;
    const isFloating = Boolean(label) && (focused || hasValue);

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      onBlur?.(e);
    };

    // Compact mode (no floating label, used in search / inline security fields)
    if (!label) {
      return (
        <div
          className={`relative origin-center will-change-transform transition-[transform,box-shadow,border-color,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] rounded-[14px] border ${
            focused
              ? 'z-20 scale-[1.025] sm:scale-[1.04] bg-white dark:bg-[#1B2431] border-teal-600/85 dark:border-teal-400/85 ring-[3.5px] ring-teal-600/15 dark:ring-teal-400/20 shadow-[0_14px_32px_-10px_rgba(15,23,42,0.18)] dark:shadow-[0_16px_36px_-10px_rgba(0,0,0,0.68)]'
              : 'z-0 scale-100 bg-slate-100/75 dark:bg-white/[0.05] border-slate-200/90 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/[0.18]'
          } ${disabled ? 'opacity-55 pointer-events-none' : ''} ${containerClassName}`}
        >
          {leadingIcon && (
            <span
              className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-200 ${
                focused ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'
              }`}
              aria-hidden="true"
            >
              {leadingIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            type={effectiveType}
            value={value}
            defaultValue={defaultValue}
            disabled={disabled}
            placeholder={placeholder}
            onFocus={handleFocus}
            onBlur={handleBlur}
            className={`w-full bg-transparent outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 ${
              compact ? 'h-11 sm:h-10 text-[16px] sm:text-[13.5px]' : 'h-12 text-[16px] sm:text-[15px]'
            } ${leadingIcon ? 'pl-10' : 'pl-4'} ${isPassword ? 'pr-11' : 'pr-4'} ${
              monospace ? 'font-mono placeholder:font-sans' : ''
            } ${className}`}
            {...rest}
          />
          {isPassword && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      );
    }

    return (
      <div className={`relative ${focused ? 'z-20' : 'z-0'} ${containerClassName}`}>
        <div
          className={`relative origin-center will-change-transform transition-[transform,box-shadow,border-color,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] rounded-[15px] border ${
            focused
              ? 'scale-[1.028] sm:scale-[1.045] bg-white dark:bg-[#1B2431] border-teal-600/90 dark:border-teal-400/85 ring-[3.5px] ring-teal-600/15 dark:ring-teal-400/20 shadow-[0_16px_36px_-10px_rgba(15,23,42,0.2)] dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.72)]'
              : 'scale-100 bg-slate-100/75 dark:bg-white/[0.055] border-slate-200/95 dark:border-white/[0.1] hover:border-slate-300/95 dark:hover:border-white/[0.18]'
          } ${disabled ? 'opacity-55 pointer-events-none' : ''}`}
        >
          {leadingIcon && (
            <span
              className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-200 ${
                focused ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'
              }`}
              aria-hidden="true"
            >
              {leadingIcon}
            </span>
          )}

          <label
            htmlFor={inputId}
            className={`pointer-events-none absolute ${
              leadingIcon ? 'left-10' : 'left-4'
            } right-11 truncate select-none origin-left transition-[top,transform,font-size,color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isFloating
                ? compact
                  ? 'top-[6px] translate-y-0 text-[10.5px] font-medium'
                  : 'top-[7px] translate-y-0 text-[11px] font-medium'
                : 'top-1/2 -translate-y-1/2 text-[14.5px] font-normal'
            } ${
              focused
                ? 'text-teal-700 dark:text-teal-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {label}
          </label>

          {hint && (
            <span
              className={`pointer-events-none absolute right-3.5 top-[7px] text-[10.5px] transition-opacity duration-200 ${
                isFloating ? 'opacity-100' : 'opacity-0'
              } text-slate-400 dark:text-slate-500`}
            >
              {hint}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            type={effectiveType}
            value={value}
            defaultValue={defaultValue}
            disabled={disabled}
            placeholder={focused ? placeholder : ''}
            onFocus={handleFocus}
            onBlur={handleBlur}
            className={`w-full bg-transparent outline-none text-slate-950 dark:text-slate-50 placeholder:text-slate-400/80 dark:placeholder:text-slate-500/80 transition-[opacity] duration-150 ${
              compact
                ? 'h-[52px] sm:h-[50px] pt-[20px] sm:pt-[19px] pb-[5px] text-[16px] sm:text-[14px]'
                : 'h-[56px] pt-[22px] pb-[6px] text-[16px] sm:text-[15.5px]'
            } ${leadingIcon ? 'pl-10' : 'pl-4'} ${isPassword ? 'pr-11' : 'pr-4'} ${
              monospace ? 'font-mono text-[15px] sm:text-[14px] placeholder:font-sans' : ''
            } ${className}`}
            {...rest}
          />

          {isPassword && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  },
);

AppleInput.displayName = 'AppleInput';

export interface AppleTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  containerClassName?: string;
}

/**
 * Apple-inspired modal textarea with smooth focus-magnification.
 */
export const AppleTextarea = React.forwardRef<HTMLTextAreaElement, AppleTextareaProps>(
  (
    {
      id,
      label,
      value,
      defaultValue,
      placeholder,
      disabled,
      className = '',
      containerClassName = '',
      onFocus,
      onBlur,
      ...rest
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const [focused, setFocused] = useState(false);

    const currentValue = value !== undefined ? String(value) : String(defaultValue ?? '');
    const isFloating = Boolean(label) && (focused || currentValue.length > 0);

    return (
      <div className={`relative ${focused ? 'z-20' : 'z-0'} ${containerClassName}`}>
        <div
          className={`relative origin-center will-change-transform transition-[transform,box-shadow,border-color,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] rounded-[15px] border ${
            focused
              ? 'scale-[1.02] sm:scale-[1.03] bg-white dark:bg-[#1B2431] border-teal-600/90 dark:border-teal-400/85 ring-[3.5px] ring-teal-600/15 dark:ring-teal-400/20 shadow-[0_14px_32px_-10px_rgba(15,23,42,0.18)] dark:shadow-[0_16px_36px_-10px_rgba(0,0,0,0.68)]'
              : 'scale-100 bg-slate-100/75 dark:bg-white/[0.055] border-slate-200/95 dark:border-white/[0.1] hover:border-slate-300/95 dark:hover:border-white/[0.18]'
          } ${disabled ? 'opacity-55 pointer-events-none' : ''}`}
        >
          {label && (
            <label
              htmlFor={inputId}
              className={`pointer-events-none absolute left-3.5 right-3.5 truncate select-none transition-[top,font-size,color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                isFloating
                  ? 'top-[7px] text-[10.5px] font-medium'
                  : 'top-3 text-[13.5px] font-normal'
              } ${
                focused
                  ? 'text-teal-700 dark:text-teal-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {label}
            </label>
          )}
          <textarea
            ref={ref}
            id={inputId}
            value={value}
            defaultValue={defaultValue}
            disabled={disabled}
            placeholder={label ? (focused ? placeholder : '') : placeholder}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            className={`w-full bg-transparent outline-none text-slate-950 dark:text-slate-50 placeholder:text-slate-400/80 dark:placeholder:text-slate-500/80 resize-none ${
              label
                ? 'pt-[24px] pb-2.5 px-3.5 text-[16px] sm:text-[13.5px]'
                : 'p-3 text-[16px] sm:text-[13.5px]'
            } ${className}`}
            {...rest}
          />
        </div>
      </div>
    );
  },
);

AppleTextarea.displayName = 'AppleTextarea';
