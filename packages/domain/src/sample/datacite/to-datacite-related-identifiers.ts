import type { CoreRelation } from "../core/core-relation-schema.ts";
import type { DataCiteSample } from "./datacite-schema.ts";

import {
  coreRelationType,
  coreTargetResourceType,
  registryIgsnOf,
  toParentIdentifierType,
} from "../core/core-relation-schema.ts";

// DOI name (prefix/suffix) of each sample of this registry a record links to,
// keyed by its IGSN; a sample without a registered DOI is absent.
export type RegistryDois = ReadonlyMap<string, string>;

export type DoiChild = { igsn: string; doi: string | null };

type RelatedIdentifier = DataCiteSample["relatedIdentifiers"][number];

const OUTSIDE_DATACITE_RESOURCE_TYPES = new Set([
  "FieldNotebook",
  "SamplingManagementPlan",
]);

const HAS_METADATA = coreRelationType.toCore("has_metadata");

const OTHER_RELATION = coreRelationType.toCore("other");

const DOI_URI_PREFIX = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)/i;

// DataCite expects a related DOI as its bare name, 10.xxxx/suffix.
export const toDoiName = (doi: string): string =>
  doi.trim().replace(DOI_URI_PREFIX, "");

// Our Core names a registry sample by its bare IGSN, which no resolver knows:
// DataCite gets the DOI the sample was registered under instead.
const toRegistryTarget = (
  igsn: string,
  doi: string | null | undefined,
): Pick<RelatedIdentifier, "relatedIdentifier" | "relatedIdentifierType"> =>
  doi == null
    ? {
        relatedIdentifier: igsn,
        relatedIdentifierType: toParentIdentifierType(igsn),
      }
    : { relatedIdentifier: doi, relatedIdentifierType: "DOI" };

const toTarget = (
  relation: CoreRelation,
  registryDois: RegistryDois,
): Pick<RelatedIdentifier, "relatedIdentifier" | "relatedIdentifierType"> => {
  const igsn = registryIgsnOf(relation);
  if (igsn != null) return toRegistryTarget(igsn, registryDois.get(igsn));
  const { value, identifierType } = relation.targetIdentifier;
  return {
    relatedIdentifier: identifierType === "DOI" ? toDoiName(value) : value,
    relatedIdentifierType: identifierType,
  };
};

// DataCite reads a metadata scheme on HasMetadata alone and the relation type
// information mainly on Other, where the description says what the link is.
const toRelationDetails = (
  relation: CoreRelation,
): Partial<RelatedIdentifier> => {
  if (relation.relationType === HAS_METADATA) {
    return {
      ...(relation.relatedMetadataScheme == null
        ? {}
        : { relatedMetadataScheme: relation.relatedMetadataScheme }),
      ...(relation.schemeURI == null ? {} : { schemeUri: relation.schemeURI }),
      ...(relation.schemeType == null
        ? {}
        : { schemeType: relation.schemeType }),
    };
  }
  if (
    relation.relationType === OTHER_RELATION &&
    relation.description != null
  ) {
    return { relationTypeInformation: relation.description };
  }
  return {};
};

export const registryIgsnsOf = (
  relations: readonly CoreRelation[] | undefined,
): string[] =>
  (relations ?? []).flatMap((relation) => registryIgsnOf(relation) ?? []);

export function toDataCiteRelatedIdentifiers(
  relations: readonly CoreRelation[] | undefined,
  children: readonly DoiChild[],
  registryDois: RegistryDois,
): RelatedIdentifier[] {
  return [
    ...(relations ?? []).map((relation) => ({
      ...toTarget(relation, registryDois),
      relationType: relation.relationType,
      resourceTypeGeneral: OUTSIDE_DATACITE_RESOURCE_TYPES.has(
        relation.targetResourceType,
      )
        ? "Other"
        : relation.targetResourceType,
      ...toRelationDetails(relation),
    })),
    ...children.map(({ igsn, doi }) => ({
      ...toRegistryTarget(igsn, doi),
      relationType: coreRelationType.toCore("is_source_of"),
      resourceTypeGeneral: coreTargetResourceType.toCore("physical_object"),
    })),
  ];
}
