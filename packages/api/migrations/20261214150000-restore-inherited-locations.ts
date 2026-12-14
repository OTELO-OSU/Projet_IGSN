import { type Kysely, sql } from "kysely";

const ALLOWS_LOCATION = (column: string) =>
  sql.raw(
    `(${column} is null or not (${column} <@ 'rock_and_sediment.synthetic_rock_mineral'::ltree or ${column} <@ 'rock_and_sediment.extraterrestrial_rock.returned_samples'::ltree))`,
  );

// Gives every sole-parented sub-sample that lost its inherited location, or
// was created before its parent had one, its parent's location back, a level
// per pass, so grandchildren follow. Modern published records are queued for
// DataCite; legacy ones (CNRS/TOAE) are left for the historical-import
// resynchronisation, which keeps their IsIdenticalTo link.
export async function up<Database>(db: Kysely<Database>): Promise<void> {
  for (;;) {
    const { numAffectedRows } = await sql`
      update sample child
      set location_id = parent.location_id,
          synchronization_status = case
            when child.status = 'draft' or child.igsn ~ '^(CNRS|TOAE)[0-9]{10}$'
              then child.synchronization_status
            else 'pending'
          end
      from sample_parent link
      join sample parent on parent.id = link.parent_id
      where link.sample_id = child.id
        and child.location_id is null
        and parent.location_id is not null
        and ${ALLOWS_LOCATION("child.material")}
        and ${ALLOWS_LOCATION("parent.material")}
        and not exists (
          select 1 from sample_parent other
          where other.sample_id = link.sample_id
            and other.parent_id <> link.parent_id
        )
    `.execute(db);
    if (!numAffectedRows) return;
  }
}

export async function down(): Promise<void> {}
