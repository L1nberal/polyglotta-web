"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { exportErrorKey } from "./transfer-errors";
import type { DownloadOutcome, TemplateFormat } from "./transfer-api";

/** The stable header names of an import file, same as the export's TRANSFER_COLUMNS (D-02, D-09). */
const REQUIRED_COLUMNS = ["word"] as const;
const OPTIONAL_COLUMNS = ["lemma", "phonetic", "pos", "level", "meaning", "example"] as const;

const TEMPLATE_FORMATS: readonly TemplateFormat[] = ["csv", "xlsx"];

type ImportTemplateHelpProps = {
  /** Saves the blank template in this format (the browser client from plan 08-07). */
  download: (format: TemplateFormat) => Promise<DownloadOutcome>;
};

function ColumnNames({ names }: { names: readonly string[] }) {
  return (
    <>
      {names.map((name, index) => (
        <span key={name}>
          {index > 0 ? ", " : null}
          <code lang="en" className="font-mono text-sm">
            {name}
          </code>
        </span>
      ))}
    </>
  );
}

/**
 * Column help in a muted block: which names the first row must hold and two
 * template downloads. The page's status line sits behind the modal overlay, so
 * a successful download is confirmed inside the dialog; a failure reads as an
 * alert under the buttons and is cleared at the next attempt. All text is
 * `text-foreground`: muted text on a muted fill would not reach contrast.
 */
export function ImportTemplateHelp({ download }: ImportTemplateHelpProps) {
  const t = useTranslations("collections");
  const [preparing, setPreparing] = useState<TemplateFormat | null>(null);
  const [done, setDone] = useState<TemplateFormat | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  async function handleDownload(format: TemplateFormat) {
    if (preparing) return;

    setDone(null);
    setErrorKey(null);
    setPreparing(format);

    const outcome = await download(format);

    setPreparing(null);

    if (outcome.ok) {
      setDone(format);
    } else {
      setErrorKey(exportErrorKey(outcome.code));
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted p-4 text-sm text-foreground">
      <p>{t("transfer.import.columnsIntro")}</p>
      <p className="min-w-0 break-words">
        <span className="font-semibold">{t("transfer.import.columnsRequired")}</span>{" "}
        <ColumnNames names={REQUIRED_COLUMNS} />
      </p>
      <p className="min-w-0 break-words">
        <span className="font-semibold">{t("transfer.import.columnsOptional")}</span>{" "}
        <ColumnNames names={OPTIONAL_COLUMNS} />
      </p>
      <p>{t("transfer.import.templateLabel")}</p>
      <div className="flex flex-wrap gap-2">
        {TEMPLATE_FORMATS.map((format) => (
          <Button
            key={format}
            type="button"
            variant="outline"
            size="lg"
            className="max-md:h-11 max-sm:w-full aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            aria-disabled={preparing !== null || undefined}
            onClick={() => void handleDownload(format)}
          >
            <Download aria-hidden="true" />
            {t(format === "csv" ? "transfer.import.templateCsv" : "transfer.import.templateXlsx")}
          </Button>
        ))}
      </div>
      {done ? (
        <p role="status" className="break-words">
          {t("transfer.import.templateDone", { format: done.toUpperCase() })}
        </p>
      ) : null}
      {errorKey ? (
        <p role="alert" className="break-words text-destructive">
          {t(errorKey)}
        </p>
      ) : null}
    </div>
  );
}
