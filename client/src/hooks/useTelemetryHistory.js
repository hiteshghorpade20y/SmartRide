import { useQuery } from "@tanstack/react-query";
import { getTelemetry } from "../api/client";

export function useTelemetryHistory(rangeParams = {}, bucket = "1m") {
  return useQuery({
    queryKey: ["telemetry", rangeParams, bucket],
    queryFn: () => getTelemetry({ ...rangeParams, bucket }),
    staleTime: 10000,
  });
}
