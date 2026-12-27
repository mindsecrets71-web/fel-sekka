import assert from "node:assert/strict";
import test from "node:test";
import { mergeOrderTimeline } from "../lib/admin-order-tracking.ts";

test("merges order events and status history in chronological order", () => {
  const timeline = mergeOrderTimeline(
    [
      {
        id: "event-2",
        orderId: "order-1",
        type: "ASSIGNED",
        actor: "COURIER",
        actorId: "courier-1",
        note: null,
        createdAt: new Date("2026-12-27T10:00:02.000Z"),
      },
      {
        id: "event-1",
        orderId: "order-1",
        type: "WAITING_ASSIGNMENT",
        actor: "SYSTEM",
        actorId: null,
        note: null,
        createdAt: new Date("2026-12-27T10:00:00.000Z"),
      },
    ],
    [
      {
        id: 12n,
        orderId: "order-1",
        statusId: 3,
        changedByAdminId: null,
        note: "Assigned",
        createdAt: new Date("2026-12-27T10:00:02.000Z"),
        status: { code: "assigned", nameAr: "تم الإسناد" },
        admin: null,
      },
    ],
  );

  assert.deepEqual(
    timeline.map(({ source, id }) => [source, id]),
    [
      ["order_event", "event-1"],
      ["status_history", "12"],
      ["order_event", "event-2"],
    ],
  );
  assert.equal(timeline[1].createdAt, "2026-12-27T10:00:02.000Z");
});
