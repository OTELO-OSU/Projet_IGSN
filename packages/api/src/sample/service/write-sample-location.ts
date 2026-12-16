import type { Location } from "@projet-igsn/domain/sample/location/model";
import type { MaterialPath } from "@projet-igsn/domain/sample/material/classification";

import { allowsLocation } from "@projet-igsn/domain/sample/location/allows-location";
import { soleParent } from "@projet-igsn/domain/sample/parent/sole-parent";
import { v7 as uuidv7 } from "uuid";

import type { DB } from "../../db.ts";

import { type Transactional } from "../../transaction.ts";
import { cascadeInheritedLocation } from "./cascade-inherited-location.ts";
import { deleteOrphanLocations } from "./delete-orphan-locations.ts";
import { hasParent } from "./has-parent.ts";
import { inheritParentLocation } from "./inherit-parent-location.ts";
import { markForSynchronization } from "./mark-for-synchronization.ts";
import { replaceLocationVerticalPositions } from "./replace-location-vertical-positions.ts";
import {
  hasLocationData,
  LOCATION_COLUMNS,
  locationColumns,
} from "./to-location.ts";

function setLocationId(
  db: Transactional<DB>,
  sampleId: string,
  locationId: string | null,
) {
  return db
    .updateTable("sample")
    .set({ location_id: locationId })
    .where("id", "=", sampleId)
    .execute();
}

export async function writeSampleLocation(
  db: Transactional<DB>,
  sampleId: string,
  location: Location | null | undefined,
): Promise<void> {
  const columns = locationColumns(location);
  const { location_id: locationId, material } = await db
    .selectFrom("sample")
    .select(["location_id", "material"])
    .where("id", "=", sampleId)
    .executeTakeFirstOrThrow();

  // The location row belongs to the parent and every sibling reads it, so a
  // child never writes it: whatever its payload, it keeps its parent's pointer
  // (an edit carrying none, a /service PUT built without it or an emptied
  // bulk-edit cell, no longer drops it), takes it back if it had lost it, and
  // drops it only for a material that refuses a location.
  if (await hasParent(db, sampleId)) {
    if (!allowsLocation(material as MaterialPath | null)) {
      if (locationId !== null) await setLocationId(db, sampleId, null);
      return;
    }
    if (locationId !== null) return;
    const parents = await db
      .selectFrom("sample_parent")
      .select("parent_id")
      .where("sample_id", "=", sampleId)
      .execute();
    const parentId = soleParent(parents.map(({ parent_id }) => parent_id));
    if (parentId === undefined) return;
    const inherited = await inheritParentLocation(db, sampleId, parentId);
    if (inherited !== null) {
      await cascadeInheritedLocation(db, sampleId, null, inherited);
    }
    return;
  }

  if (!hasLocationData(columns)) {
    if (locationId === null) return;
    await setLocationId(db, sampleId, null);
    await cascadeInheritedLocation(db, sampleId, locationId, null);
    await deleteOrphanLocations(db, locationId);
    return;
  }
  if (locationId !== null) {
    // Sub-samples share this row and read the change at once; their DataCite
    // records do not, so they are queued, but only when the place moved.
    const moved = await db
      .updateTable("location")
      .set(columns)
      .where("id", "=", locationId)
      .where((eb) =>
        eb.or(
          LOCATION_COLUMNS.map((column) =>
            eb(column, "is distinct from", columns[column]),
          ),
        ),
      )
      .returning("id")
      .executeTakeFirst();
    await replaceLocationVerticalPositions(
      db,
      locationId,
      location?.verticalPositions ?? [],
    );
    if (moved) {
      const sharers = await db
        .selectFrom("sample")
        .select("id")
        .where("location_id", "=", locationId)
        .where("id", "<>", sampleId)
        .execute();
      await markForSynchronization(
        db,
        sharers.map(({ id }) => id),
      );
    }
    return;
  }
  const id = uuidv7();
  await db
    .insertInto("location")
    .values({ id, ...columns })
    .execute();
  await replaceLocationVerticalPositions(
    db,
    id,
    location?.verticalPositions ?? [],
  );
  await setLocationId(db, sampleId, id);
  // A parent placed only now: its sub-samples, created placeless, follow it.
  await cascadeInheritedLocation(db, sampleId, null, id);
}
