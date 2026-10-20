import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getConfig, putConfig } from "../api/client";

export function useConfig() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["config"],
    queryFn: getConfig,
  });

  const mutation = useMutation({
    mutationFn: (newConfig) => putConfig(newConfig),
    onSuccess: (data) => {
      queryClient.setQueryData(["config"], data);
    },
  });

  return {
    ...query,
    updateConfig: mutation.mutateAsync,
    isUpdating: mutation.isPending,
  };
}
