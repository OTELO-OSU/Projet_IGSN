import { SYNTHETIC_MATERIAL_ROOT } from "@projet-igsn/domain/sample/synthetic-details/is-synthetic-material";
import {
  type ExpressionBuilder,
  type SqlBool,
  type Expression,
  sql,
} from "kysely";

import type { DB } from "../../db.ts";

import { type Transactional } from "../../transaction.ts";
import { markForSynchronization } from "./mark-for-synchronization.ts";

// Materials that take no location (allowsLocation): such a sub-sample never
// follows its parent's.
const PLACELESS_MATERIAL_ROOTS = [
  SYNTHETIC_MATERIAL_ROOT,
  "rock_and_sediment.extraterrestrial_rock.returned_samples",
];

const followsLocation = (
  eb: ExpressionBuilder<DB, "sample_parent" | "sample">,
  oldLocationId: string | null,
): Expression<SqlBool> =>
  eb.and([
    eb("sample.location_id", "is not distinct from", oldLocationId),
    ...PLACELESS_MATERIAL_ROOTS.map(
      (root) =>
        sql<SqlBool>`(sample.material is null or not sample.material <@ ${root}::ltree)`,
    ),
    eb.not(
      eb.exists(
        eb
          .selectFrom("sample_parent as other")
          .select("other.parent_id")
          .whereRef("other.sample_id", "=", "sample_parent.sample_id")
          .whereRef("other.parent_id", "<>", "sample_parent.parent_id"),
      ),
    ),
  ]);

// Moves every descendant still following the sample's old location onto its
// new one, then queues them for DataCite, whose records carry that location.
export async function cascadeInheritedLocation(
  db: Transactional<DB>,
  sampleId: string,
  oldLocationId: string | null,
  newLocationId: string | null,
): Promise<void> {
  const followers = await db
    .withRecursive("follower(id)", (qb) =>
      qb
        .selectFrom("sample_parent")
        .innerJoin("sample", "sample.id", "sample_parent.sample_id")
        .select("sample_parent.sample_id as id")
        .where("sample_parent.parent_id", "=", sampleId)
        .where((eb) => followsLocation(eb, oldLocationId))
        .union(
          qb
            .selectFrom("follower")
            .innerJoin(
              "sample_parent",
              "sample_parent.parent_id",
              "follower.id",
            )
            .innerJoin("sample", "sample.id", "sample_parent.sample_id")
            .select("sample_parent.sample_id as id")
            .where((eb) => followsLocation(eb, oldLocationId)),
        ),
    )
    .updateTable("sample")
    .set({ location_id: newLocationId })
    .where("id", "in", (eb) => eb.selectFrom("follower").select("id"))
    .returning("id")
    .execute();
  await markForSynchronization(
    db,
    followers.map(({ id }) => id),
  );
}
