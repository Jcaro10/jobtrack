import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  changeStatus,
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

interface Move {
  id: string;
  status: ApplicationStatus;
}

/**
 * Changes an application's status with an optimistic update: the card moves at
 * once, goes back if the API rejects the move (for example a 409), and the
 * board is refetched either way so it matches the server.
 */
export function useChangeStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: Move) => changeStatus(id, status),
    onMutate: async ({ id, status }: Move) => {
      await queryClient.cancelQueries({ queryKey: applicationsKey });
      const previous = queryClient.getQueryData<Application[]>(applicationsKey);
      if (previous) {
        queryClient.setQueryData(applicationsKey, moveApplication(previous, id, status));
      }
      return { previous };
    },
    onError: (_error, _move, context) => {
      if (context?.previous) queryClient.setQueryData(applicationsKey, context.previous);
    },
    onSettled: (_data, _error, { id }) => {
      void queryClient.invalidateQueries({ queryKey: applicationsKey });
      void queryClient.invalidateQueries({ queryKey: historyKey(id) });
    },
  });
}
