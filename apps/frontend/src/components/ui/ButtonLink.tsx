import Link from "next/link";
import type { ComponentProps } from "react";

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: "primary" | "ghost" };

/** A link that looks like a Button. Use it to go somewhere; use Button to do something. */
export function ButtonLink({ variant = "primary", className = "", ...props }: ButtonLinkProps) {
  const look = variant === "primary" ? "bg-accent text-white" : "border border-border";
  return <Link data-button={variant} className={`px-4 text-sm ${look} ${className}`.trim()} {...props} />;
}
