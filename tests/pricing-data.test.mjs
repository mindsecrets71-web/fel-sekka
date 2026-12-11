import assert from "node:assert/strict";
import test from "node:test";
import { mapPricingData } from "../app/admin/fares/pricingData.ts";

test("maps active database fares to the route pricing shape", () => {
  const firstArea = { id: 2, nameAr: "الهاوس" };
  const secondArea = { id: 8, nameAr: "الأربعين" };

  assert.deepEqual(
    mapPricingData({
      areas: [firstArea, secondArea],
      fares: [
        {
          id: 4,
          lowerAreaId: firstArea.id,
          upperAreaId: secondArea.id,
          currentPriceEgp: "40.00",
          lowerArea: firstArea,
          upperArea: secondArea,
        },
        {
          id: 5,
          lowerAreaId: firstArea.id,
          upperAreaId: secondArea.id,
          currentPriceEgp: null,
          lowerArea: firstArea,
          upperArea: secondArea,
        },
      ],
    }),
    {
      areas: [firstArea, secondArea],
      routes: [
        {
          id: 4,
          fromAreaId: firstArea.id,
          toAreaId: secondArea.id,
          from: "الهاوس",
          to: "الأربعين",
          price: 40,
          isActive: true,
        },
      ],
    },
  );
});
