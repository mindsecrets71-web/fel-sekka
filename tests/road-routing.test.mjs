import assert from "node:assert/strict";
import test from "node:test";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { getRoadDistanceMeters, parseOsrmDistanceMeters } from "../lib/road-routing.ts";

test("reads the road distance from an OSRM-compatible response", () => {
  assert.equal(parseOsrmDistanceMeters({ code: "Ok", routes: [{ distance: 12500 }] }), 12500);
});

test("rejects unsuccessful or malformed road responses", () => {
  assert.throws(() => parseOsrmDistanceMeters({ code: "NoRoute", routes: [] }));
  assert.throws(() => parseOsrmDistanceMeters({ code: "Ok", routes: [{ distance: "12500" }] }));
});

const originAreaId = Number(process.env.ROUTING_TEST_ORIGIN_AREA_ID);
const destinationAreaId = Number(process.env.ROUTING_TEST_DESTINATION_AREA_ID);
const integrationReady =
  Number.isInteger(originAreaId) &&
  originAreaId > 0 &&
  Number.isInteger(destinationAreaId) &&
  destinationAreaId > 0 &&
  Boolean(process.env.ROUTING_API_BASE_URL?.trim());

test(
  "calculates road distance between two approved Suez areas",
  { skip: integrationReady ? false : "Needs routing service configuration and two approved area IDs." },
  async () => {
    assert.notEqual(originAreaId, destinationAreaId);

    const prisma = new PrismaClient();
    try {
      const areas = await prisma.area.findMany({
        where: {
          id: { in: [originAreaId, destinationAreaId] },
          isActive: true,
          coordinateStatus: "APPROVED",
          latitude: { not: null },
          longitude: { not: null },
          governorate: { nameAr: "السويس", isActive: true },
        },
        select: { id: true, latitude: true, longitude: true },
      });

      assert.equal(areas.length, 2, "Both areas must have approved coordinates.");
      const origin = areas.find((area) => area.id === originAreaId);
      const destination = areas.find((area) => area.id === destinationAreaId);
      assert.ok(origin?.latitude !== null && origin?.latitude !== undefined);
      assert.ok(origin?.longitude !== null && origin?.longitude !== undefined);
      assert.ok(destination?.latitude !== null && destination?.latitude !== undefined);
      assert.ok(destination?.longitude !== null && destination?.longitude !== undefined);

      const distanceMeters = await getRoadDistanceMeters(
        { latitude: Number(origin.latitude), longitude: Number(origin.longitude) },
        { latitude: Number(destination.latitude), longitude: Number(destination.longitude) },
      );
      assert.ok(Number.isFinite(distanceMeters) && distanceMeters >= 0);
    } finally {
      await prisma.$disconnect();
    }
  },
);
