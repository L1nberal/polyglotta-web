import Link from "next/link";
import { BookOpen } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

type StudyButtonProps = {
  /** `/{locale}/collections/{id}/study`. */
  href: string;
  /** Visible label (`study.button`). */
  label: string;
  /** Accessible name carrying the collection name (`study.buttonLabel`). */
  accessibleName: string;
  className?: string;
};

/**
 * Outline link-button that opens a collection's study session (D-18). It is a
 * plain link with no hooks or client directive so the server-rendered tile and
 * detail header can use it; it is never a button nested in an anchor. Outline
 * everywhere keeps the single filled button rule of the collection screens.
 */
export function StudyButton({ href, label, accessibleName, className }: StudyButtonProps) {
  return (
    <Button asChild variant="outline" className={cn("max-md:h-11", className)}>
      <Link href={href} aria-label={accessibleName}>
        <BookOpen aria-hidden="true" className="size-4" />
        {label}
      </Link>
    </Button>
  );
}
