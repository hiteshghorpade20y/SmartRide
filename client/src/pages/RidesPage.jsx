import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSessions, getSummary } from "../api/client";
import { StatsSummary } from "../components/rides/StatsSummary";
import { RideList } from "../components/rides/RideList";
import { Pagination } from "../components/common/Pagination";
import { Spinner } from "../components/common/Spinner";
import { Route } from "lucide-react";

export function RidesPage() {
  const [statsRange, setStatsRange] = useState("7d");
  const [page, setPage] = useState(1);

  const { data: statsData } = useQuery({
    queryKey: ["stats", statsRange],
    queryFn: () => getSummary(statsRange),
  });

  const { data: sessionsData, isLoading: sessionsLoading } = useQuery({
    queryKey: ["sessions", page],
    queryFn: () => getSessions({ page, limit: 15 }),
    placeholderData: (prev) => prev,
  });

  return (
    <div className="space-y-6">
      {/* Overview Statistics */}
      <StatsSummary
        stats={statsData}
        range={statsRange}
        onRangeChange={setStatsRange}
      />

      {/* Ride Sessions List */}
      <div>
        <div className="flex items-center gap-2 mb-3.5">
          <Route size={17} className="text-sky-400" />
          <h3 className="text-base font-bold text-white tracking-tight">
            Logged Trip Registry
          </h3>
        </div>

        {sessionsLoading ? (
          <Spinner message="Loading ride sessions..." />
        ) : (
          <>
            <RideList sessions={sessionsData?.data || []} />
            <Pagination
              page={page}
              limit={sessionsData?.limit || 15}
              total={sessionsData?.total || 0}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
