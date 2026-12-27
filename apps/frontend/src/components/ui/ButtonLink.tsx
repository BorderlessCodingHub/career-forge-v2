import Link from "next/link";
import type { ComponentProps } from "react";

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: "primary" | "ghost" | "quiet" };

/** A link that looks like a Button. Use it to go somewhere; use Button to do something. */
export function ButtonLink({ variant = "primary", className = "", ...props }: ButtonLinkProps) {
  return <Link data-button={variant} className={className} {...props} />;
}
