# 0064. DataCite records name registry samples by DOI, and an inherited location follows its parent

Date: 2026-12-14

## Status

Proposed. Amends ADR [0053](0053-ancestor-location-inheritance.md) (inheritance is no longer creation-only) and the DataCite mapping of ADR [0044](0044-doi-registration-on-publication.md).

## Context

Records read back from DataCite (production and pre-production, December 2026) showed eight gaps:

- A parent, child or series of this registry was sent as its bare IGSN, typed `DOI` for a modern one (`01M9G00SEQETA87ATTAEM1WF8E`) and `IGSN` for a legacy one (`TOAE0000000344`). DataCite accepts both and resolves neither, so the lineage was invisible in its graph. A DOI written as a URL was sent as typed.
- A free-text geological or collection context was cut at its last dot, the label being a dot path's leaf.
- No record had an Abstract (read from `samplingPurpose`, which Core never emits) nor a Methods description; `resourceType` was the head material's code (`rock`), the sample type and nature never sent.
- People were named `Given Family`, with no `givenName` nor `familyName`.
- The Creator is emitted only when the owner's account carries a name, and DataCite refuses a record without a creator.
- A sub-sample created before its parent had a location never received one, an edit that carried no location (a `/service` PUT built without one, or a location cell emptied in a bulk edit) dropped the inherited one, and the DataCite records of sub-samples kept their parent's old place after it moved.

## Decision

- **Registry links by DOI.** `syncDoi` and the `/service` DataCite format look up the DOI each linked sample was registered under (`findRegistryDois`, its own snapshotted prefix, never the current one), and the projection sends it typed `DOI`; a sample without a DOI keeps its bare IGSN. Any other DOI is sent as its bare name. Core keeps the bare IGSN.
- **Free-text concepts keep their whole text** as label (`toFreeTextConcept`).
- **Generated descriptions.** An Abstract is always sent, built in English from the resource type, the material, the place, the collection date and the programme; a Methods description carries the collection method and every process step. `resourceType` is the English label of the sample type then the nature, `Material sample` when neither applies; both are also subjects, coded with our id.
- **Names.** A person is `Family, Given`, with `givenName` and `familyName`.
- **Creator fallback.** With no Creator, the Collector is credited, then the Registrant organization (OTELo, ROR), as DataCite advises for IGSNs.
- **Inherited location.** A sub-sample never writes its location: an edit keeps its parent's pointer, takes it back if lost, and drops it only for a material that refuses one. A location created on a parent, or cleared from it, reaches the descendants still following it. A sub-sample whose material refuses a location never follows. Descendants whose shared location moved are queued for DataCite. A migration restores the lost pointers; it queues modern records and leaves legacy ones (`CNRS`/`TOAE`) to the historical-import resynchronisation, which keeps their `IsIdenticalTo` link.

## Consequences

- Every DataCite record carries an Abstract and a resource type a reader understands.
- A parent's location edit now re-sends each sub-sample's record; a large lineage costs one PUT per descendant.
- Until the legacy `IsIdenticalTo 10273/<IGSN>` link is stored as a sample relation, any application resync of a legacy record still drops it, this change included.

## Rejected

- **Writing the DOI into Core.** Core names a registry sample by its IGSN on purpose; the DOI is a DataCite concern.
- **Deriving the target DOI from the sample's own prefix.** A prefix is snapshotted per sample, and a legacy sample may have none.
