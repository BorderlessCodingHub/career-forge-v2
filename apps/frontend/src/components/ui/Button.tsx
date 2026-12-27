import { forwardRef, type ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "quiet";
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", className = "", ...props },
  ref,
) {
  const base =
    variant === "primary"
      ? "bg-accent text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:opacity-45"
      : variant === "ghost"
        ? "border border-border bg-surface text-text-secondary disabled:cursor-not-allowed disabled:opacity-45"
        : "text-text-primary disabled:cursor-not-allowed disabled:opacity-45";
  return (
    <button
      ref={ref}
      data-button={variant}
      className={`rounded-md px-4 py-2 text-sm font-medium transition ${base} ${className}`}
      {...props}
    />
  );
});
