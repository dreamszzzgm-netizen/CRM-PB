import React from "react";

export type PearlButtonVariant =
  | "primary"
  | "dark"
  | "secondary"
  | "emerald"
  | "amber"
  | "danger"
  | "ghost"
  | "showcase";

export type PearlButtonSize = "xs" | "sm" | "md" | "lg";

export type PearlButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label?: string;
  icon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  variant?: PearlButtonVariant;
  size?: PearlButtonSize;
  fullWidth?: boolean;
  showSparkle?: boolean;
};

const SIZE_CLASSES: Record<PearlButtonSize, string> = {
  xs: "h-7 px-2.5 text-[11px] gap-1.5 rounded-lg",
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-9 px-4 text-xs sm:text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-base gap-2.5 rounded-full",
};

const VARIANT_CLASSES: Record<PearlButtonVariant, string> = {
  primary: "pearl-btn-primary",
  dark: "pearl-btn-dark",
  secondary: "pearl-btn-secondary",
  emerald: "pearl-btn-emerald",
  amber: "pearl-btn-amber",
  danger: "pearl-btn-danger",
  ghost: "pearl-btn-ghost",
  showcase: "pearl-btn-showcase",
};

export const PearlButton: React.FC<PearlButtonProps> = ({
  label,
  children,
  icon,
  trailingIcon,
  variant = "dark",
  size = "sm",
  fullWidth = false,
  showSparkle = false,
  className = "",
  type = "button",
  ...props
}) => {
  const displaySparkle = showSparkle || variant === "showcase";

  return (
    <button
      type={type}
      className={`pearl-btn ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${
        fullWidth ? "w-full justify-between" : ""
      } ${className}`}
      {...props}
    >
      <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
        {displaySparkle && (
          <span aria-hidden="true" className="text-[0.95em] leading-none opacity-85">
            ✦
          </span>
        )}
        {icon && <span className="inline-flex items-center shrink-0">{icon}</span>}
        {children ?? label ?? "Pearl Button"}
      </span>
      {trailingIcon && (
        <span className="relative z-10 inline-flex items-center shrink-0">
          {trailingIcon}
        </span>
      )}
    </button>
  );
};
