"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTourReplay } from "./TourProvider";

/**
 * Help menu in the app header with one item, Show tour (D-19). On Analyze it
 * starts the tour at once; on any other (app) page it links to Analyze with
 * ?tour=1 and TourLoader starts the replay there. Replay never records anything.
 */
export function TourHelpMenu({
  locale,
  helpLabel,
  showTourLabel,
}: {
  locale: string;
  helpLabel: string;
  showTourLabel: string;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const { requestReplay } = useTourReplay();
  const onAnalyze = pathname.endsWith("/analyze");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* -my-0.5: the 32px button must not grow the 52px header row (button is 28px tall + 24px padding). */}
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="icon"
          className="-my-0.5"
          aria-label={helpLabel}
        >
          <CircleHelp className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onAnalyze ? (
          <DropdownMenuItem onSelect={() => requestReplay(triggerRef.current)}>
            {showTourLabel}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem asChild onSelect={() => requestReplay(triggerRef.current)}>
            <Link href={`/${locale}/analyze?tour=1`}>{showTourLabel}</Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
