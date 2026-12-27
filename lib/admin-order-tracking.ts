type OrderEventRecord = {
  id: string;
  orderId: string;
  type: string;
  actor: string;
  actorId: string | null;
  note: string | null;
  createdAt: Date;
};

type OrderStatusHistoryRecord = {
  id: bigint;
  orderId: string;
  statusId: number;
  changedByAdminId: string | null;
  note: string | null;
  createdAt: Date;
  status: { code: string; nameAr: string };
  admin: { email: string } | null;
};

export type AdminOrderTimelineItem =
  | {
      source: "order_event";
      id: string;
      orderId: string;
      type: string;
      actor: string;
      actorId: string | null;
      note: string | null;
      createdAt: string;
    }
  | {
      source: "status_history";
      id: string;
      orderId: string;
      statusId: number;
      changedByAdminId: string | null;
      note: string | null;
      status: { code: string; nameAr: string };
      admin: { email: string } | null;
      createdAt: string;
    };

export function mergeOrderTimeline(
  orderEvents: OrderEventRecord[],
  statusHistory: OrderStatusHistoryRecord[],
): AdminOrderTimelineItem[] {
  const timeline: AdminOrderTimelineItem[] = [
    ...orderEvents.map((event) => ({
      source: "order_event" as const,
      ...event,
      createdAt: event.createdAt.toISOString(),
    })),
    ...statusHistory.map((entry) => ({
      source: "status_history" as const,
      id: entry.id.toString(),
      orderId: entry.orderId,
      statusId: entry.statusId,
      changedByAdminId: entry.changedByAdminId,
      note: entry.note,
      status: entry.status,
      admin: entry.admin,
      createdAt: entry.createdAt.toISOString(),
    })),
  ];

  return timeline.sort((left, right) => {
    const timeDifference =
      new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
    if (timeDifference !== 0) return timeDifference;
    if (left.source === right.source) return left.id.localeCompare(right.id);
    return left.source === "status_history" ? -1 : 1;
  });
}
