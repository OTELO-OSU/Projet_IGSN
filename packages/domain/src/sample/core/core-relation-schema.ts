import { z } from "zod";

import { igsnSchema, igsnSuffixSchema } from "../../igsn/model.ts";
import { manualGroupNameSchema } from "../../manual-group/model.ts";
import { freeTextSchema } from "../free-text.ts";
import {
  IDENTIFIER_TYPES,
  identifierTypeLabel,
} from "../relation/identifier-type.ts";
import { RELATION_TYPES } from "../relation/relation-type.ts";
import { RELATION_TARGET_RESOURCE_TYPES } from "../relation/target-resource-type.ts";
import { coreEnum, toPascalCase } from "./core-enum.ts";

export const coreRelationType = coreEnum(RELATION_TYPES, toPascalCase);
export const coreTargetResourceType = coreEnum(
  [...RELATION_TARGET_RESOURCE_TYPES, "physical_object"],
  toPascalCase,
);
export const coreIdentifierType = coreEnum(
  IDENTIFIER_TYPES,
  (type) => identifierTypeLabel[type],
);

export const PARENT_RELATION_TYPE = coreRelationType.toCore("is_derived_from");

export const CHILD_RELATION_TYPE = coreRelationType.toCore("has_part");

export const SERIES_RELATION_TYPE = coreRelationType.toCore("is_part_of");

export const coreTitleSchema = z.strictObject({
  value: freeTextSchema.meta({ description: "Name of the titled resource." }),
  titleType: z
    .literal("Main")
    .meta({ description: "Kind of title, always the main one." }),
});

export const coreRelationSchema = z.strictObject({
  relationType: coreRelationType.schema.meta({
    description:
      "How this sample relates to the target resource, IsDerivedFrom naming a parent sample, HasPart a member of this series of samples and IsPartOf the series of samples this member belongs to.",
  }),
  targetIdentifier: z
    .strictObject({
      value: z.string().trim().min(1).meta({
        description:
          "The identifier itself, the parent IGSN on an IsDerivedFrom relation.",
      }),
      identifierType: coreIdentifierType.schema.meta({
        description:
          "Kind of identifier the value is written as, DOI for a minted IGSN and IGSN for a legacy handle or an IGSN from another agent.",
      }),
    })
    .meta({ description: "Identifier of the related resource." }),
  targetURI: z.url().optional().meta({
    description:
      "Navigable form of the identifier, for a DOI or a URL only; emit only.",
  }),
  targetTitles: z.array(coreTitleSchema).max(1).optional().meta({
    description: "Name of the related resource, one title at most.",
  }),
  targetResourceType: coreTargetResourceType.schema.meta({
    description:
      "Kind of resource the relation points at, PhysicalObject for a parent sample.",
  }),
  relatedMetadataScheme: freeTextSchema
    .meta({
      description:
        "Metadata scheme the target follows, accepted on a HasMetadata relation alone.",
    })
    .optional(),
  schemeURI: z
    .url()
    .meta({ description: "URI of that metadata scheme." })
    .optional(),
  schemeType: freeTextSchema
    .meta({ description: "Format of that metadata scheme." })
    .optional(),
  description: freeTextSchema
    .meta({ description: "Free-text description of the related resource." })
    .optional(),
});

export type CoreRelation = z.infer<typeof coreRelationSchema>;

const isLegacyIgsn = (value: string): boolean =>
  igsnSchema.safeParse(value).success &&
  !igsnSuffixSchema.safeParse(value).success;

const relatedIgsnOf = (
  relation: CoreRelation,
  relationType: string,
): string | null => {
  if (relation.relationType !== relationType) return null;
  const { value, identifierType } = relation.targetIdentifier;
  if (identifierType === "DOI" && igsnSuffixSchema.safeParse(value).success) {
    return value;
  }
  if (identifierType === "IGSN" && isLegacyIgsn(value)) return value;
  return null;
};

export const parentIgsnOf = (relation: CoreRelation): string | null =>
  relatedIgsnOf(relation, PARENT_RELATION_TYPE);

export const childIgsnOf = (relation: CoreRelation): string | null =>
  relatedIgsnOf(relation, CHILD_RELATION_TYPE);

export const seriesIgsnOf = (relation: CoreRelation): string | null =>
  relatedIgsnOf(relation, SERIES_RELATION_TYPE);

// The IGSN of a parent, series member or series a relation points at, for a
// relation naming a sample of this registry.
export const registryIgsnOf = (relation: CoreRelation): string | null =>
  parentIgsnOf(relation) ?? childIgsnOf(relation) ?? seriesIgsnOf(relation);

export const toParentIdentifierType = (igsn: string): string =>
  isLegacyIgsn(igsn) ? "IGSN" : "DOI";

// Every legacy IGSN was registered as a handle under prefix 10273 by the old
// registry; its DataCite record has always named it as IsIdenticalTo.
const LEGACY_IGSN_HANDLE_PREFIX = "10273";

const IDENTICAL_RELATION_TYPE = coreRelationType.toCore("is_identical_to");

export const legacyIgsnHandle = (igsn: string | null): string | null =>
  igsn != null && isLegacyIgsn(igsn)
    ? `${LEGACY_IGSN_HANDLE_PREFIX}/${igsn}`
    : null;

export const isLegacyHandleRelation = (
  relation: Pick<CoreRelation, "relationType" | "targetIdentifier">,
  igsn: string | null | undefined,
): boolean => {
  const handle = legacyIgsnHandle(igsn ?? null)?.toUpperCase();
  if (handle == null || relation.relationType !== IDENTICAL_RELATION_TYPE) {
    return false;
  }
  const value = relation.targetIdentifier.value.trim().toUpperCase();
  return value === handle || value.endsWith(`/${handle}`);
};

// Derived from the IGSN and never stored, so no edit or /service PUT drops it.
export const toLegacyHandleRelation = (handle: string): CoreRelation => ({
  relationType: IDENTICAL_RELATION_TYPE,
  targetIdentifier: { value: handle, identifierType: "IGSN" },
  targetResourceType: coreTargetResourceType.toCore("physical_object"),
});

export const coreManualGroupSchema = z.strictObject({
  id: z.uuid().meta({
    description:
      "Identifier of the manual group, the value the sample is attached by.",
  }),
  name: manualGroupNameSchema.meta({
    description: "Name of the manual group; ignored on input.",
  }),
});
