"use client";

import { useRef, useState, useTransition } from "react";
import {
  importInventoryCsv,
  previewInventoryCsvImport,
  type InventoryCsvImportResult,
  type InventoryCsvPreviewResult,
} from "@/lib/actions/inventory-csv-import";
import {
  INVENTORY_CSV_DUPLICATE_SKU_RULES,
  INVENTORY_CSV_SAMPLE_HEADER,
} from "@/lib/inventory/csv-import";
import { Button } from "@/components/ui/button";

type DuplicateMode = "skip" | "update";

export function ImportInventoryCsvPanel({
  catalog,
  clientCompanyId,
  open: controlledOpen,
  onOpenChange,
  showTrigger = true,
}: {
  catalog: "org" | "client";
  clientCompanyId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>("skip");
  const [preview, setPreview] = useState<InventoryCsvPreviewResult | null>(
    null
  );
  const [result, setResult] = useState<InventoryCsvImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  const sampleCsv = `${INVENTORY_CSV_SAMPLE_HEADER}\nDOLLY-01,Platform dolly,4,LIC · Rack A1`;

  function resetFeedback() {
    setPreview(null);
    setResult(null);
    setError(null);
  }

  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (!next) resetFeedback();
    (onOpenChange ?? setInternalOpen)(next);
  };

  function buildFormData(): FormData | null {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Choose a CSV file first.");
      return null;
    }
    const fd = new FormData();
    fd.set("catalog", catalog);
    fd.set("duplicateMode", duplicateMode);
    fd.set("csvFile", file);
    if (catalog === "client" && clientCompanyId) {
      fd.set("clientCompanyId", clientCompanyId);
    }
    return fd;
  }

  function runPreview() {
    resetFeedback();
    const fd = buildFormData();
    if (!fd) return;
    startTransition(async () => {
      try {
        const data = await previewInventoryCsvImport(fd);
        setPreview(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Preview failed");
      }
    });
  }

  function runImport() {
    resetFeedback();
    const fd = buildFormData();
    if (!fd) return;
    startTransition(async () => {
      try {
        const data = await importInventoryCsv(fd);
        setResult(data);
        setPreview({
          validCount: data.validCount,
          errorCount: data.errorCount,
          errors: data.errors,
        });
        if (fileRef.current) fileRef.current.value = "";
      } catch (e) {
        setError(e instanceof Error ? e.message : "Import failed");
      }
    });
  }

  const errors = result?.errors ?? preview?.errors ?? [];

  return (
    <div className="space-y-3">
      {showTrigger ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="text-sm font-medium text-neutral-900 hover:underline underline-offset-2"
        >
          {open ? "Cancel import" : "+ Import CSV"}
        </button>
      ) : null}

      {open ? (
        <div className="space-y-3 border-t border-neutral-200 pt-3 text-sm">
          <p className="text-neutral-600">
            Columns: <span className="font-mono text-xs">sku</span>,{" "}
            <span className="font-mono text-xs">name</span>,{" "}
            <span className="font-mono text-xs">total_quantity</span> (or{" "}
            <span className="font-mono text-xs">quantity</span>), optional{" "}
            <span className="font-mono text-xs">warehouse_location</span>.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(sampleCsv)}`}
              download="inventory-import-sample.csv"
              className="text-sm font-medium text-neutral-900 hover:underline underline-offset-2"
            >
              Download sample CSV
            </a>
            <span className="text-xs text-neutral-400 font-mono hidden sm:inline">
              {INVENTORY_CSV_SAMPLE_HEADER}
            </span>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-neutral-700">
              When a SKU already exists in this catalog
            </legend>
            <DuplicateModeRadio
              name="duplicateMode"
              value="skip"
              checked={duplicateMode === "skip"}
              onChange={() => setDuplicateMode("skip")}
              label="Skip existing (default)"
            />
            <DuplicateModeRadio
              name="duplicateMode"
              value="update"
              checked={duplicateMode === "update"}
              onChange={() => setDuplicateMode("update")}
              label="Update existing (name, quantity, location)"
            />
            <p className="text-xs text-neutral-500">
              {INVENTORY_CSV_DUPLICATE_SKU_RULES}
            </p>
          </fieldset>

          <label className="block text-xs text-neutral-500">
            CSV file
            <input
              ref={fileRef}
              name="csvFile"
              type="file"
              accept=".csv,text/csv"
              className="mt-1 block w-full max-w-md text-sm"
              onChange={() => resetFeedback()}
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={runPreview}
            >
              Preview errors
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={runImport}
            >
              {pending ? "Working…" : "Import"}
            </Button>
          </div>

          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}

          {preview && !result ? (
            <p className="text-sm text-neutral-700">
              {preview.validCount} row{preview.validCount === 1 ? "" : "s"} ready
              to import
              {preview.errorCount > 0
                ? ` · ${preview.errorCount} row error${preview.errorCount === 1 ? "" : "s"}`
                : ""}
              .
            </p>
          ) : null}

          {result ? (
            <p className="text-sm text-neutral-800 font-medium">
              Import finished: {result.created} created, {result.updated}{" "}
              updated, {result.skipped} skipped
              {result.errorCount > 0
                ? ` · ${result.errorCount} row error${result.errorCount === 1 ? "" : "s"} not imported`
                : ""}
              .
            </p>
          ) : null}

          {errors.length > 0 ? (
            <CsvImportErrorList errors={errors} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DuplicateModeRadio({
  name,
  value,
  checked,
  onChange,
  label,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-2 cursor-pointer text-sm text-neutral-800">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
      />
      {label}
    </label>
  );
}

function CsvImportErrorList({
  errors,
}: {
  errors: { line: number; reason: string }[];
}) {
  const shown = errors.slice(0, 25);
  return (
    <div className="rounded border border-amber-200 bg-amber-50/80 p-3 text-sm">
      <p className="font-medium text-amber-950 mb-2">Row errors</p>
      <ul className="space-y-1 text-amber-950 font-mono text-xs">
        {shown.map((err) => (
          <li key={`${err.line}-${err.reason}`}>
            Line {err.line}: {err.reason}
          </li>
        ))}
      </ul>
      {errors.length > shown.length ? (
        <p className="mt-2 text-xs text-amber-900">
          …and {errors.length - shown.length} more
        </p>
      ) : null}
    </div>
  );
}