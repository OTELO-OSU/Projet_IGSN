import { z } from "zod";

import { igsnSchema } from "../igsn/model.ts";
import { institutionalGroupsFields } from "../institutional-group/model.ts";
import { manualGroupSchema } from "../manual-group/model.ts";
import { userSchema } from "../user/model.ts";
import { ageSchema } from "./age/model.ts";
import { updateSampleAttachmentSchema } from "./attachment/attachment-validator.ts";
import { sampleAttachmentSchema } from "./attachment/model.ts";
import { collectionMethodSchema } from "./collection-method/vocabulary.ts";
import { conditionSchema } from "./condition/model.ts";
import { allowedAvailabilityStatuses } from "./curation/allowed-availability-statuses.ts";
import { availabilityStatusSchema } from "./curation/availability-status.ts";
import { existenceStatusSchema } from "./curation/existence-status.ts";
import { descriptionSchema } from "./description/model.ts";
import { elementSchema } from "./element/vocabulary.ts";
import { freeTextSchema } from "./free-text.ts";
import { allowsLocation } from "./location/allows-location.ts";
import { locationSchema } from "./location/model.ts";
import { allowsSpecificName } from "./material/allows-specific-name.ts";
import { materialPathSchema } from "./material/classification.ts";
import {
  fabricsFor,
  metamorphicFabricSchema,
} from "./metamorphic-fabric/vocabulary.ts";
import {
  faciesFor,
  metamorphicFaciesSchema,
} from "./metamorphic-facies/vocabulary.ts";
import { allowsMineralClassifications } from "./mineral/allows-mineral-classifications.ts";
import { toMineralPath } from "./mineral/mineral-hierarchy.ts";
import { mineralClassificationSchema } from "./mineral/model.ts";
import { natureSchema } from "./nature.ts";
import { sampleParentSchema } from "./parent/model.ts";
import { physiographicEnvironmentSchema } from "./physiographic-environment/vocabulary.ts";
import { sampleProcessStepSchema } from "./process-step/model.ts";
import {
  createSampleRelationSchema,
  sampleRelationSchema,
} from "./relation/model.ts";
import {
  createRepositorySchema,
  repositorySchema,
} from "./repository/model.ts";
import { resourceTypeSchema } from "./resource-type/vocabulary.ts";
import {
  createScientificContextSchema,
  scientificContextSchema,
} from "./scientific-context/model.ts";
import { securitySchema } from "./security/model.ts";
import { sampleSeriesSchema } from "./series/model.ts";
import { isSyntheticMaterial } from "./synthetic-details/is-synthetic-material.ts";
import {
  createSyntheticDetailsSchema,
  syntheticDetailsSchema,
} from "./synthetic-details/model.ts";
import { textureSchema, texturesFor } from "./texture/vocabulary.ts";
import { isVirtualSample } from "./type/is-virtual-sample.ts";
import { sampleTypeSchema } from "./type/vocabulary.ts";

export const nameSchema = z.string().trim().min(1);

export const sampleStatusSchema = z.enum([
  "draft",
  "embargo",
  "published",
  "withdrawn",
  "tombstone",
]);

export type SampleStatus = z.infer<typeof sampleStatusSchema>;

export const synchronizationStatusSchema = z.enum([
  "pending",
  "synced",
  "failed",
]);

export type SynchronizationStatus = z.infer<typeof synchronizationStatusSchema>;

export const publicationYearSchema = z.number().int().positive();

export const sampleSchema = z.object({
  id: z.uuid(),
  name: nameSchema,
  localId: nameSchema.nullable(),
  localIdDescription: nameSchema.nullable(),
  nature: natureSchema.nullable(),
  type: sampleTypeSchema.nullable(),
  material: materialPathSchema.nullable(),
  texture: textureSchema.nullable(),
  metamorphicFacies: metamorphicFaciesSchema.nullable(),
  metamorphicFabric: metamorphicFabricSchema.nullable(),
  collectionMethod: collectionMethodSchema.nullable(),
  collectionMethodDescription: nameSchema.nullable(),
  specificName: nameSchema.nullable(),
  location: locationSchema.nullable(),
  description: descriptionSchema.nullable(),
  condition: conditionSchema.nullable(),
  repository: repositorySchema.nullable().default(null),
  geologicalContextDescription: freeTextSchema.nullable().default(null),
  physiographicEnvironment: physiographicEnvironmentSchema
    .nullable()
    .default(null),
  scientificContext: scientificContextSchema.nullable().default(null),
  syntheticDetails: syntheticDetailsSchema.nullable().default(null),
  age: ageSchema.nullable().default(null),
  relations: z.array(sampleRelationSchema).default([]),
  processSteps: z.array(sampleProcessStepSchema).default([]),
  attachments: z.array(sampleAttachmentSchema).default([]),
  security: securitySchema.nullable(),
  existenceStatus: existenceStatusSchema.nullable(),
  availabilityStatus: availabilityStatusSchema.nullable(),
  publicationYear: publicationYearSchema.nullable(),
  resourceType: resourceTypeSchema.nullable(),
  economicInterestElements: z.array(elementSchema).default([]),
  economicResourceTypePrecision: nameSchema.nullable(),
  economicDepositName: nameSchema.nullable(),
  economicDepositDescription: nameSchema.nullable(),
  mineralClassifications: z.array(mineralClassificationSchema).default([]),
  igsn: igsnSchema.nullable(),
  doiPrefix: z.string().nullable(),
  internalNumber: z.number().int().positive().nullable(),
  owner: userSchema
    .pick({ name: true, firstname: true })
    .extend({ orcid: userSchema.shape.orcid.default(null) })
    .nullable()
    .default(null),
  manualGroups: z.array(manualGroupSchema).default([]),
  parents: z.array(sampleParentSchema).default([]),
  children: z.array(sampleParentSchema).default([]),
  series: sampleSeriesSchema.nullable().default(null),
  hasSubSamples: z.boolean().default(false),
  // ponytail: snapshot of the owner's groups at creation, never edited afterwards, so it stays out of createSampleSchema
  ...institutionalGroupsFields,
  status: sampleStatusSchema,
  synchronizationStatus: synchronizationStatusSchema.nullable(),
  synchronizationError: z.string().nullable(),
  createdAt: z.coerce.date(),
  publishedAt: z.coerce.date().nullable().optional(),
  updatedAt: z.coerce.date(),
});

export type Sample = z.infer<typeof sampleSchema>;

export const MAX_SAMPLE_PARENTS = 2;

const createSampleFieldsSchema = z.strictObject({
  name: nameSchema,
  localId: nameSchema.nullish(),
  localIdDescription: nameSchema.nullish(),
  nature: natureSchema.nullable().default(null),
  type: sampleTypeSchema.nullable().default(null),
  material: materialPathSchema.nullish(),
  texture: textureSchema.nullish(),
  metamorphicFacies: metamorphicFaciesSchema.nullish(),
  metamorphicFabric: metamorphicFabricSchema.nullish(),
  collectionMethod: collectionMethodSchema.nullish(),
  collectionMethodDescription: nameSchema.nullish(),
  specificName: nameSchema.nullish(),
  location: locationSchema.nullish(),
  description: descriptionSchema.nullish(),
  condition: conditionSchema.nullish(),
  repository: createRepositorySchema.nullish(),
  geologicalContextDescription: freeTextSchema.nullish(),
  physiographicEnvironment: physiographicEnvironmentSchema.nullish(),
  scientificContext: createScientificContextSchema.nullish(),
  syntheticDetails: createSyntheticDetailsSchema.nullish(),
  age: ageSchema.nullish(),
  relations: z.array(createSampleRelationSchema).optional(),
  processSteps: z.array(sampleProcessStepSchema).optional(),
  attachments: z.array(updateSampleAttachmentSchema).optional(),
  security: securitySchema.nullish(),
  existenceStatus: existenceStatusSchema.nullish(),
  availabilityStatus: availabilityStatusSchema.nullish(),
  resourceType: resourceTypeSchema.nullish(),
  economicInterestElements: z.array(elementSchema).optional(),
  economicResourceTypePrecision: nameSchema.nullish(),
  economicDepositName: nameSchema.nullish(),
  economicDepositDescription: nameSchema.nullish(),
  mineralClassifications: z.array(mineralClassificationSchema).optional(),
  manualGroupIds: z.array(z.uuid()).optional(),
  parentIds: z.array(z.uuid()).max(MAX_SAMPLE_PARENTS).optional(),
  childIds: z.array(z.uuid()).optional(),
  seriesId: z.uuid().nullish(),
});

const checkSample = (
  value: z.infer<typeof createSampleFieldsSchema>,
  ctx: z.RefinementCtx,
) => {
  if (
    value.texture != null &&
    !texturesFor(value.material ?? null).includes(value.texture)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["texture"],
      message: "texture is not valid for the selected material",
    });
  }
  if (value.localIdDescription != null && value.localId == null) {
    ctx.addIssue({
      code: "custom",
      path: ["localIdDescription"],
      message: "a local name description needs a local name",
    });
  }
  if (value.specificName != null && !allowsSpecificName(value.material)) {
    ctx.addIssue({
      code: "custom",
      path: ["specificName"],
      message: "an unknown material carries no specific name",
    });
  }
  if (
    value.metamorphicFacies != null &&
    !faciesFor(value.material ?? null).includes(value.metamorphicFacies)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["metamorphicFacies"],
      message: "metamorphic facies is not valid for the selected material",
    });
  }
  if (
    value.metamorphicFabric != null &&
    !fabricsFor(value.material ?? null).includes(value.metamorphicFabric)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["metamorphicFabric"],
      message: "metamorphic fabric is not valid for the selected material",
    });
  }
  if (
    value.availabilityStatus != null &&
    !allowedAvailabilityStatuses(value.existenceStatus).includes(
      value.availabilityStatus,
    )
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["availabilityStatus"],
      message: "availability status is not valid for the existence status",
    });
  }
  if (!allowsLocation(value.material ?? null)) {
    for (const field of [
      "location",
      "geologicalContextDescription",
      "physiographicEnvironment",
    ] as const) {
      if (value[field] != null) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: `a synthetic or returned extraterrestrial sample must not have a ${field}`,
        });
      }
    }
  }
  if (
    value.parentIds != null &&
    new Set(value.parentIds).size !== value.parentIds.length
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["parentIds"],
      message: "a parent is listed twice",
    });
  }
  if (
    (value.parentIds?.length ?? 0) > 1 &&
    !isSyntheticMaterial(value.material ?? null)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["material"],
      message: "a sample with two parents must be synthetic",
    });
  }
  if (
    value.childIds != null &&
    new Set(value.childIds).size !== value.childIds.length
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["childIds"],
      message: "a child is listed twice",
    });
  }
  if ((value.childIds?.length ?? 0) > 0 && !isVirtualSample(value.type)) {
    ctx.addIssue({
      code: "custom",
      path: ["childIds"],
      message: "only a series of samples carries children",
    });
  }
  if (value.seriesId != null && isVirtualSample(value.type)) {
    ctx.addIssue({
      code: "custom",
      path: ["seriesId"],
      message: "a series of samples is in no series",
    });
  }
  if (value.seriesId != null && (value.parentIds?.length ?? 0) > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["seriesId"],
      message: "a sub-sample is in no series",
    });
  }
  if ((value.parentIds?.length ?? 0) > 0 && isVirtualSample(value.type)) {
    ctx.addIssue({
      code: "custom",
      path: ["type"],
      message: "a series of samples has no parent nor sub-sample",
    });
  }
  const rows = value.mineralClassifications ?? [];
  if (rows.length > 0 && !allowsMineralClassifications(value.material)) {
    ctx.addIssue({
      code: "custom",
      path: ["mineralClassifications"],
      message: "only a mineral sample carries mineral classifications",
    });
  }
  const rowPaths = rows.map(toMineralPath);
  for (const [index, path] of rowPaths.entries()) {
    if (rowPaths.indexOf(path) !== index) {
      ctx.addIssue({
        code: "custom",
        path: ["mineralClassifications", index],
        message: "a mineral classification is listed twice",
      });
    }
  }
  if (
    value.syntheticDetails != null &&
    !isSyntheticMaterial(value.material ?? null)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["syntheticDetails"],
      message: "only a synthetic sample carries synthesis details",
    });
  }
};

export const createSampleSchema =
  createSampleFieldsSchema.superRefine(checkSample);

export type CreateSample = z.infer<typeof createSampleSchema>;

export const updateSampleSchema = createSampleSchema;
