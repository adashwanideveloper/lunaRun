import { CircleAlert, Database, LoaderCircle, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useJobProgressText } from "@/features/jobs/job-progress";
import { useErrorCategory } from "@/lib/errors";
import type { DatabaseAdmin } from "./use-database-admin";

/** The button that opens phpMyAdmin. `name` says which database server it is for, to people who cannot see the row. */
export function DatabaseAdminButton({
  admin,
  service,
  database,
  name,
  label,
}: {
  admin: DatabaseAdmin;
  service: string | null;
  database: string | null;
  name: string;
  label: string;
}) {
  const { t } = useTranslation();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={admin.busy}
      aria-label={t("admin.openLabel", { name })}
      onClick={() => {
        admin.open(service, database);
      }}
    >
      {admin.busy ? (
        <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden />
      ) : (
        <Database aria-hidden />
      )}
      {label}
    </Button>
  );
}

/** What is happening with phpMyAdmin: the progress of the first download, or why it could not be opened. */
export function DatabaseAdminStatus({ admin }: { admin: DatabaseAdmin }) {
  const { t } = useTranslation();
  const progressText = useJobProgressText();
  const categoryOf = useErrorCategory();

  if (admin.job) {
    const progress = progressText(admin.job);
    return (
      <div role="status" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[13px] text-muted-foreground tabular-nums">
            {t("admin.opening")} · {progress.phase}
            {progress.bytes ? ` · ${progress.bytes}` : ""}
          </p>
          <Progress className="h-1.5" value={progress.value} label={t("admin.opening")} />
        </div>
        <Button variant="outline" size="sm" onClick={admin.cancel}>
          {t("admin.cancel")}
        </Button>
      </div>
    );
  }

  const error = admin.problem;
  if (!error) return null;
  const reason = error.code === "NOT_FOUND" ? error.details?.reason : undefined;
  let advice: string;
  if (reason === "database") advice = t("admin.needsDatabase");
  else if (reason === "php") advice = t("admin.needsPhp");
  else if (reason === "caddy") advice = t("admin.needsCaddy");
  else advice = categoryOf(error.code);
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3"
    >
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{t("admin.failed")}</p>
        <p className="mt-1 text-[13px] text-muted-foreground">{advice}</p>
        <p className="mt-2 rounded-md bg-muted px-3 py-2 font-mono text-xs break-words text-muted-foreground">
          {error.message}
        </p>
      </div>
      <Button variant="ghost" size="sm" onClick={admin.dismiss} aria-label={t("admin.dismiss")}>
        <X aria-hidden />
      </Button>
    </div>
  );
}
