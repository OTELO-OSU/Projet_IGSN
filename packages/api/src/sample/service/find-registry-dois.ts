import type { RegistryDois } from "@projet-igsn/domain/sample/datacite/to-datacite-related-identifiers";

import { sampleDoi } from "@projet-igsn/domain/sample/core/sample-doi";

import type { DB } from "../../db.ts";

import { type Transactional } from "../../transaction.ts";

// The DOI each of these samples was registered under, its own snapshotted
// prefix and never the current one; a sample without a DOI is left out.
export async function findRegistryDois(
  db: Transactional<DB>,
  igsns: readonly string[],
): Promise<RegistryDois> {
  if (igsns.length === 0) return new Map();
  const rows = await db
    .selectFrom("sample")
    .select(["igsn", "doi_prefix"])
    .where("igsn", "in", [...new Set(igsns)])
    .where("doi_prefix", "is not", null)
    .$narrowType<{ igsn: string; doi_prefix: string }>()
    .execute();
  return new Map(
    rows.map(({ igsn, doi_prefix }) => [igsn, sampleDoi(igsn, doi_prefix)]),
  );
}
