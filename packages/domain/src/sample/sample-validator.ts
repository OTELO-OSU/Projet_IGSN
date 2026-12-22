import { z } from "zod";

import { institutionFilterSchema } from "../institutional-group/institution-filter.ts";
import { manualGroupSchema } from "../manual-group/model.ts";
import { userSampleRoleSchema } from "../user-sample/model.ts";
import { userSchema } from "../user/model.ts";
import { availabilityStatusSchema } from "./curation/availability-status.ts";
import { existenceStatusSchema } from "./curation/existence-status.ts";
import { sampleLineageSchema } from "./lineage/model.ts";
import { sampleParentSchema } from "./parent/model.ts";
import { embargoPublicationDateSchema } from "./publication/embargo-publication-date.ts";
import {
  duplicateCriteriaSchema,
  suspectedDuplicateSchema,
} from "./publication/suspected-duplicate.ts";
import { withdrawnSampleSchema } from "./publication/withdrawn-sample.ts";
import {
  sampleSchema,
  sampleStatusSchema,
  synchronizationStatusSchema,
  updateSampleSchema,
} from "./sample.ts";
import { facetQueryFields } from "./search/facets.ts";
import { searchTermSchema } from "./search/search-tokens.ts";

export const updateSampleBodySchema = updateSampleSchema.extend({
  expectedUpdatedAt: z.coerce.date(),
});

export const contactSampleOwnerBodySchema = z.strictObject({
  name: z.string().trim().min(1),
  firstname: z.string().trim().min(1),
  email: z.email(),
  message: z.string().trim().min(1).max(5000),
});

export type ContactSampleOwnerBody = z.infer<
  typeof contactSampleOwnerBodySchema
>;

export const requestReasonSchema = z.string().trim().min(1).max(5000);

export const requestSampleDeletionBodySchema = z.strictObject({
  reason: requestReasonSchema,
});

export type RequestSampleDeletionBody = z.infer<
  typeof requestSampleDeletionBodySchema
>;

export const sampleConflictSchema = z.object({
  error: z.string(),
  reason: z.enum(["stale", "unpublishable", "locked"]),
});

export type SampleConflict = z.infer<typeof sampleConflictSchema>;

export const checkDuplicatesBodySchema = duplicateCriteriaSchema.extend({
  exclude: z.uuid().optional(),
});

export type CheckDuplicatesBody = z.infer<typeof checkDuplicatesBodySchema>;

export const duplicateConflictSchema = z.object({
  error: z.string().meta({
    description: "Human readable summary of the conflict.",
  }),
  reason: z.literal("duplicates").meta({
    description: "Always duplicates, naming the conflict the api found.",
  }),
  duplicates: z.array(suspectedDuplicateSchema).meta({
    description: "The published samples the record is suspected to duplicate.",
  }),
});

export type DuplicateConflict = z.infer<typeof duplicateConflictSchema>;

export const PAGE_SIZES = [10, 25, 50] as const;
export const ADMIN_PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;
export const ADMIN_DEFAULT_PAGE_SIZE = 50;
export const MAP_LIST_PAGE_SIZE = 20;

export const bboxSchema = z.string().transform((value, ctx) => {
  const parts = value.split(",").map(Number);
  const invalid = () => {
    ctx.addIssue({ code: "custom", message: "Invalid bounding box" });
    return z.NEVER;
  };
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return invalid();
  const [west, south, east, north] = parts as [number, number, number, number];
  if (
    west < -180 ||
    west > 180 ||
    east < -180 ||
    east > 180 ||
    south < -90 ||
    south > 90 ||
    north < -90 ||
    north > 90 ||
    north < south
  )
    return invalid();
  return { west, south, east, north };
});

export type Bbox = z.infer<typeof bboxSchema>;

export const MAX_SEARCH_BBOX_WORLD_FRACTION = 0.25;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

const worldFractionOf = ({ west, south, east, north }: Bbox) => {
  const widthDegrees = west > east ? 360 - west + east : east - west;
  return (
    ((widthDegrees / 360) *
      (Math.sin(radians(north)) - Math.sin(radians(south)))) /
    2
  );
};

export const searchBboxSchema = bboxSchema.refine(
  (bbox) => worldFractionOf(bbox) <= MAX_SEARCH_BBOX_WORLD_FRACTION,
  { message: "Bounding box larger than a quarter of the world" },
);

export const pageSchema = z.coerce.number().int().min(1).default(1).catch(1);

export const pageSizeSchema = (
  fallback: number,
  sizes: readonly number[] = PAGE_SIZES,
) =>
  z.coerce
    .number()
    .default(fallback)
    .catch(fallback)
    .transform((size): number => (sizes.includes(size) ? size : fallback));

export const listSamplesQuerySchema = z.object({
  page: pageSchema,
  perPage: pageSizeSchema(ADMIN_DEFAULT_PAGE_SIZE, ADMIN_PAGE_SIZES),
  sort: z.enum(["status", "igsn"]).optional().catch(undefined),
  order: z.enum(["asc", "desc"]).optional().catch(undefined),
  search: searchTermSchema,
  ownership: z.enum(["mine", "shared"]).optional().catch(undefined),
  status: sampleStatusSchema.optional().catch(undefined),
  existenceStatus: existenceStatusSchema.optional().catch(undefined),
  availabilityStatus: availabilityStatusSchema.optional().catch(undefined),
  synchronizationStatus: synchronizationStatusSchema
    .optional()
    .catch(undefined),
  ownerId: z.uuid().optional().catch(undefined),
  institution: institutionFilterSchema.optional().catch(undefined),
  ...facetQueryFields(),
  bbox: searchBboxSchema.optional().catch(undefined),
  viewport: bboxSchema.optional().catch(undefined),
});

export type ListSamplesQuery = z.infer<typeof listSamplesQuerySchema>;

export const retrySynchronizationResponseSchema = z.object({
  count: z.number().int(),
});

export type RetrySynchronizationResponse = z.infer<
  typeof retrySynchronizationResponseSchema
>;

export const listSamplesResponseSchema = z.object({
  data: z.array(sampleSchema),
  meta: z.object({ total: z.number() }),
});

export type ListSamplesResponse = z.infer<typeof listSamplesResponseSchema>;

export const publicListedSampleSchema = sampleSchema.omit({
  synchronizationStatus: true,
  synchronizationError: true,
});

export type PublicListedSample = z.infer<typeof publicListedSampleSchema>;

export const publicListSamplesResponseSchema = z.object({
  data: z.array(publicListedSampleSchema),
  meta: z.object({ total: z.number().optional() }),
});

export type PublicListSamplesResponse = z.infer<
  typeof publicListSamplesResponseSchema
>;

// Counts are disjunctive, each facet ignoring its own filter, and a hierarchy node's count includes its descendants.
export const sampleFacetCountsSchema = z.record(
  z.string(),
  z.record(z.string(), z.number()),
);

export type SampleFacetCounts = z.infer<typeof sampleFacetCountsSchema>;

export const sampleFacetCountsResponseSchema = z.object({
  data: sampleFacetCountsSchema,
});

export type SampleFacetCountsResponse = z.infer<
  typeof sampleFacetCountsResponseSchema
>;

export const sampleResponseSchema = z.object({ data: sampleSchema });

export type SampleResponse = z.infer<typeof sampleResponseSchema>;

export const searchEligibleParentsQuerySchema = z.object({
  search: searchTermSchema,
  exclude: z.uuid().optional().catch(undefined),
  childId: z.uuid().optional(),
});

export type SearchEligibleParentsQuery = z.infer<
  typeof searchEligibleParentsQuerySchema
>;

export const eligibleParentsResponseSchema = z.object({
  data: z.array(sampleParentSchema),
});

export type EligibleParentsResponse = z.infer<
  typeof eligibleParentsResponseSchema
>;

export const publicSampleResponseSchema = z.object({
  data: z.discriminatedUnion("status", [
    publicListedSampleSchema.extend({
      status: z.literal("published"),
      canContactArchive: z.boolean(),
    }),
    withdrawnSampleSchema,
  ]),
});

export type PublicSampleResponse = z.infer<typeof publicSampleResponseSchema>;

export type PublicSample = PublicSampleResponse["data"];

export const sampleLineageResponseSchema = z.object({
  data: sampleLineageSchema,
});

export type SampleLineageResponse = z.infer<typeof sampleLineageResponseSchema>;

export const setSampleStatusBodySchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.enum(["published", "withdrawn", "tombstone"]) }),
  z.strictObject({
    status: z.literal("embargo"),
    publishedAt: embargoPublicationDateSchema,
  }),
]);

export type SetSampleStatusBody = z.infer<typeof setSampleStatusBodySchema>;

export const publishStatusSchema = z.enum([
  "published",
  "withdrawn",
  "embargo",
]);

export type PublishStatus = z.infer<typeof publishStatusSchema>;

export const publishQuerySchema = z
  .object({
    status: publishStatusSchema.default("published"),
    publishedAt: embargoPublicationDateSchema.optional(),
  })
  .refine(
    ({ status, publishedAt }) =>
      (status === "embargo") === (publishedAt !== undefined),
    {
      message: "a publication date goes with an embargo, and only with one",
      path: ["publishedAt"],
    },
  );

export type PublishQuery = z.infer<typeof publishQuerySchema>;

const adminSampleListItemSchema = sampleSchema.extend({
  owner: userSchema
    .pick({ name: true, firstname: true })
    .extend({
      orcid: userSchema.shape.orcid.default(null),
      status: userSchema.shape.status.optional(),
    })
    .nullable(),
});

export type AdminSampleListItem = z.infer<typeof adminSampleListItemSchema>;

export const adminListSamplesResponseSchema = z.object({
  data: z.array(adminSampleListItemSchema),
  meta: z.object({ total: z.number() }),
});

export type AdminListSamplesResponse = z.infer<
  typeof adminListSamplesResponseSchema
>;

export const adminSampleResponseSchema = z.object({
  data: sampleSchema,
  role: userSampleRoleSchema,
  managed: z.boolean(),
  manualGroupOptions: z.array(manualGroupSchema).default([]),
});

export type AdminSampleResponse = z.infer<typeof adminSampleResponseSchema>;
