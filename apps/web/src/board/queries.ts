import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  changeStatus,
  createApplication,
  deleteApplication,
  fetchApplications,
  fetchStatusHistory,
  updateApplication,
  type Application,
  type ApplicationChanges,
  type ApplicationStatus,
  type NewApplication,
} from '../api/applications';
import { moveApplication } from './board-state';

const applicationsKey = ['applications'] as const;
/** Under `applications`, so a status change refreshes the insights too. */
export const insightsKey = ['applications', 'insights'] as const;
const historyKey = (id: string) => ['applications', id, 'status-history'] as const;

export function useApplications() {
  return useQuery({ queryKey: applicationsKey, queryFn: fetchApplications });
}

export function useStatusHistory(id: string) {
  return useQuery({ queryKey: historyKey(id), queryFn: () => fetchStatusHistory(id) });
}

type Save = { data: NewApplication } | { id: string; changes: ApplicationChanges };

/** Creates or edits an application; the card shows at once and the refetch puts it in order. */
export function useSaveApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (save: Save) =>
      'id' in save ? updateApplication(save.id, save.changes) : createApplication(save.data),
    onSuccess: (saved, save) => {
      queryClient.setQueryData<Application[]>(applicationsKey, (list) =>
        'id' in save
          ? list?.map((application) => (application.id === saved.id ? saved : application))
          : list && [saved, ...list],
      );
      void queryClient.invalidateQueries({ queryKey: applicationsKey, exact: true });
      void queryClient.invalidateQueries({ queryKey: insightsKey });
    },
  });
}

/**
 * Deletes an application. `onDeleted` is a hook-level callback because removing the card
 * also unmounts the dialog that asked for it, and per-`mutate` callbacks would not run.
 */
export function useDeleteApplication(onDeleted: (application: Application) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (application: Application) => deleteApplication(application.id),
    onSuccess: (_data, deleted) => {
      queryClient.setQueryData<Application[]>(applicationsKey, (list) =>
        list?.filter((application) => application.id !== deleted.id),
      );
      void queryClient.invalidateQueries({ queryKey: applicationsKey, exact: true });
      void queryClient.invalidateQueries({ queryKey: insightsKey });
      onDeleted(deleted);
    },
  });
}

interface Move {
  id: string;
  status: ApplicationStatus;
}

/**
 * Changes an application's status with an optimistic update: the card moves at
 * once, goes back if the API rejects the move (for example a 409), and the
 * board is refetched either way so it matches the server.
 *
 * `onRejected` runs for every failed move. It is a hook-level callback on purpose:
 * TanStack Query only calls per-`mutate` callbacks for the latest call, so a
 * rejection of an earlier move would otherwise go unreported.
 */
export function useChangeStatus(onRejected: (application: Application, error: Error) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: Move) => changeStatus(id, status),
    onMutate: async ({ id, status }: Move) => {
      await queryClient.cancelQueries({ queryKey: applicationsKey });
      const current = queryClient.getQueryData<Application[]>(applicationsKey);
      const previous = current?.find((application) => application.id === id);
      if (current) {
        queryClient.setQueryData(applicationsKey, moveApplication(current, id, status));
      }
      return { previous };
    },
    onError: (error, _move, context) => {
      // Undo only this card, so other moves still in flight are not reverted too.
      const previous = context?.previous;
      if (!previous) return;
      queryClient.setQueryData<Application[]>(applicationsKey, (list) =>
        list?.map((application) => (application.id === previous.id ? previous : application)),
      );
      onRejected(previous, error);
    },
    onSettled: (_data, _error, { id }) => {
      void queryClient.invalidateQueries({ queryKey: applicationsKey });
      void queryClient.invalidateQueries({ queryKey: historyKey(id) });
    },
  });
}
