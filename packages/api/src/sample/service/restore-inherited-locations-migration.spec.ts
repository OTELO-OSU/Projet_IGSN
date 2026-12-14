import { describe, expect } from "vitest";

import { up } from "../../../migrations/20261214150000-restore-inherited-locations.ts";
import { pgTest } from "../../tests/pg-test.ts";
import { insertSample } from "./insert-sample.ts";
import { publishSample } from "./publish-sample.ts";
import { updateSample } from "./update-sample.ts";

const base = {
  name: "Inherited location sample",
  nature: "hand_sample" as const,
  type: null,
  collectionMethod: null,
};

const paris = {
  position: { type: "point" as const, longitude: 2.35, latitude: 48.85 },
};

describe("restore-inherited-locations migration", () => {
  pgTest(
    "should give every placeless sole-parented sub-sample down the line its parent's location, queueing a modern record and leaving a legacy one to its own resynchronisation",
    async ({ db }) => {
      // Arrange
      const publish = async (input: Parameters<typeof insertSample>[1]) =>
        (await publishSample(db, (await insertSample(db, input)).id))!;
      const parent = await publish(base);
      const child = await publish({ ...base, parentIds: [parent.id] });
      const grandChild = await publish({ ...base, parentIds: [child.id] });
      const legacy = await publish({ ...base, parentIds: [parent.id] });
      await db
        .updateTable("sample")
        .set({ igsn: "TOAE0000000999" })
        .where("id", "=", legacy.id)
        .execute();
      await updateSample(db, parent.id, { ...base, location: paris });
      await db
        .updateTable("sample")
        .set({ location_id: null, synchronization_status: null })
        .where("id", "in", [child.id, grandChild.id, legacy.id])
        .execute();
      // Act
      await up(db);
      // Assert
      const rows = await db
        .selectFrom("sample")
        .select(["id", "location_id", "synchronization_status"])
        .where("id", "in", [parent.id, child.id, grandChild.id, legacy.id])
        .execute();
      const byId = new Map(rows.map((row) => [row.id, row]));
      const located = byId.get(parent.id)?.location_id;
      expect(located).not.toBeNull();
      expect({
        child: byId.get(child.id),
        grandChild: byId.get(grandChild.id),
        legacy: byId.get(legacy.id),
      }).toEqual({
        child: {
          id: child.id,
          location_id: located,
          synchronization_status: "pending",
        },
        grandChild: {
          id: grandChild.id,
          location_id: located,
          synchronization_status: "pending",
        },
        legacy: {
          id: legacy.id,
          location_id: located,
          synchronization_status: null,
        },
      });
    },
  );
});
