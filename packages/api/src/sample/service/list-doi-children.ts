import type { DoiChild } from "@projet-igsn/domain/sample/datacite/to-datacite-related-identifiers";

import { sampleDoi } from "@projet-igsn/domain/sample/core/sample-doi";

import type { DB } from "../../db.ts";

import { type Transactional } from "../../transaction.ts";

export async function listDoiChildren(
  db: Transactional<DB>,
  sampleId: string,
): Promise<DoiChild[]> {
  const rows = await db
    .selectFrom("sample_parent")
    .innerJoin("sample", "sample.id", "sample_parent.sample_id")
    .select(["sample.igsn", "sample.doi_prefix"])
    .where("sample_parent.parent_id", "=", sampleId)
    .where("sample.igsn", "is not", null)
    .orderBy("sample.igsn")
    .$narrowType<{ igsn: string }>()
    .execute();
  return rows.map(({ igsn, doi_prefix }) => ({
    igsn,
    doi: doi_prefix == null ? null : sampleDoi(igsn, doi_prefix),
  }));
}
