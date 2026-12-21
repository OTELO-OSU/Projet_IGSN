# 0065. A legacy IGSN's 10273 handle is derived as IsIdenticalTo

Date: 2026-12-21

## Status

Proposed.

## Context

- The old registry registered every legacy IGSN (`CNRS`/`TOAE` plus ten digits) as a handle under prefix `10273`, and its DataCite record names that handle as `IsIdenticalTo 10273/<IGSN>`, typed `IGSN`.
- The historical import stored no such relation: the import script copied the link from the original DataCite record at each send.
- Any resync by the application (an edit, a sub-sample registered under a legacy parent, a retry) therefore dropped the link, and ADR 0064 multiplies those resyncs.

## Decision

- `toCoreRelations` derives `IsIdenticalTo 10273/<IGSN>`, typed `IGSN`, targeting a `PhysicalObject`, for every legacy IGSN, unless a stored relation already names that handle, bare or as a resolver URL.
- `fromCoreSample` never stores the sample's own handle, so a `/service` GET then PUT adds no stored copy.
- Every projection (DataCite, iSamples, `/service`) carries it through Core.

## Consequences

- No edit, `/service` PUT or bulk edit can drop the link, and the application resyncs a legacy record like any other.
- The historical-import script is no longer needed to keep the link; its own copy is recognized as the same link, never doubled.
- The admin form does not show the link, since it is not a stored relation.

## Rejected

- **Storing the link as a sample relation by migration.** An edit or a `/service` PUT rewriting the relations would drop it again, and a later legacy import would need the same step.
- **Adding it in the DataCite projection alone.** Core is the pivot every projection reads; a DataCite-only link would differ from `/service`.
