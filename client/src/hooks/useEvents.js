import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getEvents, ackEvent } from "../api/client";

export function useEvents(filters = {}, page = 1) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["events", filters, page],
    queryFn: () => getEvents({ ...filters, page }),
    placeholderData: (prev) => prev,
  });

  const ackMutation = useMutation({
    mutationFn: (id) => ackEvent(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });

  return {
    ...query,
    acknowledge: ackMutation.mutateAsync,
    isAcknowledging: ackMutation.isPending,
  };
}
