"use client";

// A student's bus route, hostel room and library books.

import { useQuery } from "@tanstack/react-query";
import { BedDouble, BookOpen, Bus } from "lucide-react";
import { api } from "@/lib/api_client";
import { formatDate } from "@/lib/format";
import { useSampleMode } from "@/providers/sample_mode";
import { DataCard } from "@/components/data/data_card";
import { StatusPill } from "@/components/records/status_pil";

interface Services {
  transport: {
    route: string;
    vehicleNumber: string;
    driverName: string;
    driverPhone: string;
    stop: string | null;
    pickupTime: string | null;
  } | null;
  hostel: {
    building: string;
    roomNumber: string;
    floor: string;
    since: string;
  } | null;
  loans: { _id: string; title: string; dueAt: string; overdue: boolean }[];
}

export function ServicesCard({ studentId }: { studentId: string }) {
  const sample = useSampleMode();
  const q = useQuery({
    queryKey: ["student-record", studentId, "services"],
    queryFn: () => api.get<Services>(`/student-records/${studentId}/services`),
    // The demo school doesn't model transport, hostel or library.
    enabled: !sample.on,
    retry: false,
  });
  if (sample.on || q.isError) return null;
  const d = q.data;
  return (
    <DataCard title="Bus, room & library">
      {q.isLoading ? (
        <div
          className="bg-muted m-5 h-16 animate-pulse rounded-lg"
          aria-busy="true"
        />
      ) : (
        <ul className="divide-y text-sm">
          <li className="flex gap-3 px-5 py-3">
            <Bus
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
              aria-hidden
            />
            {d?.transport ? (
              <span>
                <span className="font-medium">{d.transport.route}</span>
                <span className="text-muted-foreground block text-xs">
                  {[
                    d.transport.stop &&
                      `${d.transport.pickupTime ? `${d.transport.pickupTime} at ` : ""}${d.transport.stop}`,
                    d.transport.vehicleNumber,
                    d.transport.driverName &&
                      `${d.transport.driverName}${d.transport.driverPhone ? ` (${d.transport.driverPhone})` : ""}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">
                Doesn&apos;t take the school bus
              </span>
            )}
          </li>
          <li className="flex gap-3 px-5 py-3">
            <BedDouble
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
              aria-hidden
            />
            {d?.hostel ? (
              <span>
                <span className="font-medium">
                  {d.hostel.building} · room {d.hostel.roomNumber}
                </span>
                <span className="text-muted-foreground block text-xs">
                  Since {formatDate(d.hostel.since)}
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">Day student</span>
            )}
          </li>
          <li className="flex gap-3 px-5 py-3">
            <BookOpen
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
              aria-hidden
            />
            {d && d.loans.length > 0 ? (
              <ul className="min-w-0 flex-1 space-y-1.5">
                {d.loans.map((l) => (
                  <li
                    key={l._id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="truncate">{l.title}</span>
                    {l.overdue ? (
                      <StatusPill
                        status="absent"
                        label={`Overdue · ${formatDate(l.dueAt)}`}
                      />
                    ) : (
                      <span className="text-muted-foreground text-xs">
                        Due {formatDate(l.dueAt)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-muted-foreground">
                No library books out
              </span>
            )}
          </li>
        </ul>
      )}
    </DataCard>
  );
}
