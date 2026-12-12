import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { onRegistryUpdated } from "@/lib/events";
import { ipc } from "@/lib/ipc";

export const ONBOARDING_KEY = ["onboarding"] as const;

/**
 * What the first-run wizard shows: whether it is the first run, the data folder, the checks and the starter pack.
 *
 * The app fetches a newer version list just after it starts, and the pack names exact versions: a pack read before
 * that finishes can name one the new list no longer has, and installing it fails. So it is read again when the list
 * changes (the event), and every second while a fetch is under way (in case the event was sent before we listened).
 */
export function useOnboarding() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ONBOARDING_KEY,
    queryFn: ipc.onboardingGet,
    refetchInterval: (current) => (current.state.data?.checkingVersions ? 1000 : false),
  });

  useEffect(() => {
    // An object, not a plain boolean: it is set from the cleanup function while the async setup runs.
    const lifecycle = { disposed: false };
    let unsubscribe: (() => void) | undefined;
    void onRegistryUpdated(() => {
      void queryClient.invalidateQueries({ queryKey: ONBOARDING_KEY });
    }).then((off) => {
      if (lifecycle.disposed) off();
      else unsubscribe = off;
    });
    return () => {
      lifecycle.disposed = true;
      unsubscribe?.();
    };
  }, [queryClient]);

  return query;
}

/** Finish or skip the wizard: it is not shown again. */
export function useCompleteOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ipc.onboardingComplete,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ONBOARDING_KEY }),
  });
}

/** Whether a folder can be the data folder. Writes nothing. */
export function useCheckHome() {
  return useMutation({ mutationFn: (path: string) => ipc.onboardingCheckHome(path) });
}

/** Use the folder from the next start, then start again. */
export function useChooseHomeAndRestart() {
  return useMutation({
    mutationFn: async (path: string) => {
      await ipc.onboardingChooseHome(path);
      await ipc.appRestart();
    },
  });
}
