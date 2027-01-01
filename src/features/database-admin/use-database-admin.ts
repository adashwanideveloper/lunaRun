import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { JobInfo } from "@/bindings/JobInfo";
import type { LunaError } from "@/bindings/LunaError";
import { JOBS_KEY, useCancelJob, useJobList } from "@/features/jobs/use-jobs";
import { SERVICES_KEY } from "@/features/services/use-services";
import { IpcError, ipc, toLunaError } from "@/lib/ipc";

/** The key of the job that opens phpMyAdmin, as the backend names it. */
export const ADMIN_JOB_KEY = "tool:phpmyadmin";

export interface DatabaseAdmin {
  /** Open phpMyAdmin, on this database service and database when given. */
  open: (service: string | null, database: string | null) => void;
  busy: boolean;
  /** The running job, for its progress (the first time it downloads). */
  job: JobInfo | undefined;
  /** Why the last attempt failed, until it is dismissed or tried again. */
  problem: LunaError | null;
  cancel: () => void;
  dismiss: () => void;
}

/**
 * phpMyAdmin for lunaRun's databases (D-050). It is one background job, followed through the job list like a project's
 * start, so the page can be left while it downloads. The page that uses this must follow the jobs (`useJobs`).
 */
export function useDatabaseAdmin(): DatabaseAdmin {
  const queryClient = useQueryClient();
  const jobs = useJobList();
  const cancelJob = useCancelJob();
  const [refused, setRefused] = useState<LunaError | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const job = jobs.data?.find((candidate) => candidate.key === ADMIN_JOB_KEY);

  const mutation = useMutation({
    mutationFn: ({ service, database }: { service: string | null; database: string | null }) =>
      ipc.databaseAdminOpen(service, database),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: JOBS_KEY });
      void queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
    },
  });

  const failed = job?.state === "failed" && job.id !== dismissed ? job.error : null;
  return {
    open: (service, database) => {
      setRefused(null);
      setDismissed(job?.id ?? null);
      mutation.mutate(
        { service, database },
        {
          onError: (thrown) => {
            setRefused(thrown instanceof IpcError ? thrown.error : toLunaError(thrown));
          },
        },
      );
    },
    busy: job?.state === "running" || mutation.isPending,
    job: job?.state === "running" ? job : undefined,
    problem: refused ?? failed ?? null,
    cancel: () => {
      if (job?.state === "running") cancelJob.mutate(job.id);
    },
    dismiss: () => {
      setRefused(null);
      setDismissed(job?.id ?? null);
    },
  };
}
