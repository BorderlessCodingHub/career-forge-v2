import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ComponentProps } from "react";

export function BackLink({ children, className = "", ...props }: ComponentProps<typeof Link>) {
  return (
    <Link className={`st-back w-fit ${className}`.trim()} {...props}>
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
      {children}
    </Link>
  );
}
