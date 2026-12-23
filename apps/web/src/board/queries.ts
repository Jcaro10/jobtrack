import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  changeStatus,
  createApplication,
  fetchApplications,
  fetchStatusHistory,
  type Application,
  type ApplicationStatus,
} from '../api/applications';
import { moveApplication } from './board-state';

const applicationsKey = ['applications'] as const;
const historyKey = (id: string) => ['applications', id, 'status-history'] as const;

export function useApplications() {
  return useQuery({ queryKey: applicationsKey, queryFn: fetchApplications });
}

export function useStatusHistory(id: string) {
  return useQuery({ queryKey: historyKey(id), queryFn: () => fetchStatusHistory(id) });
}

/** Creates an application; the card shows at once and the refetch puts it in order. */
export function useCreateApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createApplication,
    onSuccess: (created) => {
      queryClient.setQueryData<Application[]>(
        applicationsKey,
        (list) => list && [created, ...list],
      );
      void queryClient.invalidateQueries({ queryKey: applicationsKey, exact: true });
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
