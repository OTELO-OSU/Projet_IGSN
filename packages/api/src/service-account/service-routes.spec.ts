import type { SampleAdditionalRole } from "@projet-igsn/domain/sample/additional-role/model";
import type {
  CoreAgentRole,
  CoreSample,
} from "@projet-igsn/domain/sample/core/core-sample-schema";
import type { CreateSample, Sample } from "@projet-igsn/domain/sample/sample";
import type { Kysely } from "kysely";

import { generateIgsnSuffix } from "@projet-igsn/domain/igsn/generate-igsn-suffix";
import { laboratoryIdOf } from "@projet-igsn/domain/institutional-group/laboratory-id-of";
import { osuIdOf } from "@projet-igsn/domain/institutional-group/osu-id-of";
import { ageSchema } from "@projet-igsn/domain/sample/age/model";
import { toConcept } from "@projet-igsn/domain/sample/core/concept";
import {
  parentIgsnOf,
  toParentIdentifierType,
} from "@projet-igsn/domain/sample/core/core-relation-schema";
import {
  COLLECTION_SPECIMEN,
  RESEARCH_PROJECT_SAMPLE,
  SYNTHETIC_SAMPLE,
} from "@projet-igsn/domain/sample/core/core-sample-fixture";
import { coreSampleSchema } from "@projet-igsn/domain/sample/core/core-sample-schema";
import {
  DATELESS_COLLECTION_SPECIMEN,
  SUB_SAMPLE,
} from "@projet-igsn/domain/sample/core/core-sample-variant-fixture";
import { toCoreSample } from "@projet-igsn/domain/sample/core/to-core-sample";
import {
  DATACITE_MEDIA_TYPE,
  dataCiteSampleSchema,
} from "@projet-igsn/domain/sample/datacite/datacite-schema";
import { toDataCiteSample } from "@projet-igsn/domain/sample/datacite/to-datacite-sample";
import { formatInternalId } from "@projet-igsn/domain/sample/format-internal-id";
import {
  ISAMPLES_MEDIA_TYPE,
  iSamplesSampleSchema,
} from "@projet-igsn/domain/sample/isamples/isamples-schema";
import { toISamplesSample } from "@projet-igsn/domain/sample/isamples/to-isamples-sample";
import {
  OMS_MEDIA_TYPE,
  omsSampleCollectionSchema,
  omsSampleSchema,
} from "@projet-igsn/domain/sample/oms/oms-schema";
import {
  toOmsSample,
  toOmsSampleCollection,
} from "@projet-igsn/domain/sample/oms/to-oms-sample";
import { redactPrivateContacts } from "@projet-igsn/domain/sample/publication/redact-private-contacts";
import {
  coreListSamplesResponseSchema,
  dataCiteListSamplesResponseSchema,
  frozenServiceSampleSchema,
  iSamplesListSamplesResponseSchema,
} from "@projet-igsn/domain/service-account/service-sample-validator";
import { afterEach, describe, expect, vi } from "vitest";

import type { DB } from "../db.ts";

import { createApp } from "../app.ts";
import { insertSample } from "../sample/service/insert-sample.ts";
import { publishSample } from "../sample/service/publish-sample.ts";
import { setSampleStatus } from "../sample/service/set-sample-status.ts";
import { drainSynchronizationQueue } from "../sample/service/synchronization-worker.ts";
import { insertServiceAccount } from "../tests/insert-service-account.ts";
import { insertUser } from "../tests/insert-user.ts";
import { pgTest } from "../tests/pg-test.ts";
import { readSample } from "../tests/read-sample.ts";
import { publishableSample } from "../tests/sample-fixtures.ts";
import { seriesIdOf } from "../tests/series-id-of.ts";
import {
  doiOf,
  doiUrlOf,
  registerDois,
  relationPutsOf,
  STUB_DATACITE_CONFIG,
  stubDataCite,
} from "../tests/stub-datacite.ts";
import { insertSampleOwner } from "../user-sample/insert-sample-owner.ts";
import { hashApiKey } from "./api-key.ts";

const KEY = "9tPqk1n0RmWvJ8LxUeYb3sQaZc7Hd2Fg";

const FRONTEND_URL = "http://localhost:3000/";

const ADMIN_URL = "http://localhost:3001/admin/";

const IN_REACH = "UMR7358";
const OUT_OF_REACH = "UMR5275";
const FOREIGN_GROUP_ID = "01890a5d-ac96-774b-8fb4-b302099a9003";
const FOREIGN_GROUP_NAME = "Alpine Campaign 2026";
const ACCOUNT_ID = "01890a5d-ac96-774b-8fb4-b302099a9004";

const OWNER = {
  firstname: "Jean",
  name: "Martin",
  institutionalOrganization: "04vfs2w97",
  institutionalOsu: "OTELo",
  institutionalLaboratory: IN_REACH,
};

const core = (sample: Sample) => toCoreSample(sample, FRONTEND_URL);

const storedCore = async (db: Kysely<DB>, id: string) =>
  core((await readSample(db, id))!);

const archivedSample = {
  ...publishableSample,
  repository: {
    ...publishableSample.repository,
    currentArchiveContactFirstname: "Camille",
    currentArchiveContactLastname: "Durand",
  },
} satisfies CreateSample;

async function arrangeAccount(db: Kysely<DB>) {
  const owner = await insertUser(db, "jean.martin-fb4@univ-lorraine.fr", OWNER);
  const keyHolder = await insertUser(db, "key.holder-fb4@univ-lorraine.fr");
  const account = await insertServiceAccount(
    db,
    "Harvester",
    keyHolder.id,
    hashApiKey(KEY),
    owner.id,
  );
  await db
    .insertInto("service_account_managed_institutional_group")
    .values({
      service_account_id: account.id,
      kind: "laboratory",
      code: laboratoryIdOf(IN_REACH),
    })
    .execute();
  return { app: createApp(db).app, owner };
}

const inLaboratory = (
  db: Kysely<DB>,
  input: CreateSample,
  laboratory: string,
) =>
  insertSample(db, input, {
    institutionalOrganization: null,
    institutionalOsu: null,
    institutionalLaboratory: laboratory,
  });

const ownedParent = async (db: Kysely<DB>, ownerId: string) => {
  const parent = await inLaboratory(db, publishableSample, IN_REACH);
  await insertSampleOwner(db, parent.id, ownerId);
  return (await publishSample(db, parent.id))!;
};

const serviceRequest = (
  app: ReturnType<typeof createApp>["app"],
  method: "GET" | "POST" | "PUT",
  path: string,
  input?: unknown,
  accept?: string,
) =>
  app.request(`/service/samples${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(accept === undefined ? {} : { Accept: accept }),
    },
    body: input === undefined ? undefined : JSON.stringify(input),
  });

const anonymousRequest = (
  app: ReturnType<typeof createApp>["app"],
  path: string,
) => app.request(`/service/samples${path}`);

const postSample = (app: ReturnType<typeof createApp>["app"], input: unknown) =>
  serviceRequest(app, "POST", "", input);

const putSample = (
  app: ReturnType<typeof createApp>["app"],
  igsn: string,
  input: unknown,
) => serviceRequest(app, "PUT", `/${igsn}`, input);

const getSample = (
  app: ReturnType<typeof createApp>["app"],
  igsn: string,
  accept?: string,
) => serviceRequest(app, "GET", `/${igsn}`, undefined, accept);

const listSamples = (
  app: ReturnType<typeof createApp>["app"],
  params: Record<string, string> = {},
  accept?: string,
) =>
  serviceRequest(
    app,
    "GET",
    `?${new URLSearchParams({ page: "1", perPage: "10", ...params }).toString()}`,
    undefined,
    accept,
  );

const researchProjectSample = {
  ...publishableSample,
  scientificContext: {
    provenanceStatus: "research_project_sample" as const,
    additionalRoles: [],
    collectorFirstname: "Georges",
    collectorLastname: "Cuvier",
  },
} satisfies CreateSample;

const RESEARCHERS = [
  {
    email: "ada.lovelace@univ-lorraine.fr",
    firstname: "Ada",
    name: "Lovelace",
  },
  {
    email: "grace.hopper@univ-lorraine.fr",
    firstname: "Grace",
    name: "Hopper",
  },
];

const insertResearchers = (db: Kysely<DB>) =>
  Promise.all(
    RESEARCHERS.map(({ email, ...names }) => insertUser(db, email, names)),
  );

const withAdditionalRoles = (additionalRoles: SampleAdditionalRole[]) =>
  ({
    ...researchProjectSample,
    scientificContext: {
      ...researchProjectSample.scientificContext,
      additionalRoles,
    },
  }) satisfies CreateSample;

const researcherAgentRole = (firstname: string, lastname: string) => ({
  agent: { agentType: "Person" as const, firstname, lastname },
  roles: ["Researcher" as const],
});

const isResearcher = ({ roles }: CoreAgentRole) => roles[0] === "Researcher";

const withResearchers = (body: CoreSample, researchers: CoreAgentRole[]) => ({
  ...body,
  responsibility: [
    ...body.responsibility.filter((agentRole) => !isResearcher(agentRole)),
    ...researchers,
  ],
});

const NEW_BODY = core(COLLECTION_SPECIMEN);

const HALF_GEOLOGICAL_AGE = ageSchema.parse({ geologicalAgeMin: 30 });

const parentRelation = (igsn: string) => ({
  relationType: "IsDerivedFrom",
  targetIdentifier: {
    value: igsn,
    identifierType: toParentIdentifierType(igsn),
  },
  targetTitles: [{ value: "Parent block", titleType: "Main" }],
  targetResourceType: "PhysicalObject",
});

const subSampleBody = (...igsns: string[]) => {
  const { location: _inherited, ...production } = NEW_BODY.production;
  return { ...NEW_BODY, production, relations: igsns.map(parentRelation) };
};

const PROCESS_STEPS = core(SUB_SAMPLE).production.processSteps?.filter(
  (step) => step.timestampStart != null,
);

const PROCESS_STEPS_ON_ROOT = {
  error: "Invalid sample",
  issues: [
    {
      path: "production.processSteps",
      code: "custom",
      message: expect.any(String),
    },
  ],
};

const MINERAL_CLASSIFICATIONS = [
  { strunzId: "2.B-E", mindatId: null, abundance: "minor" as const },
  { strunzId: "9", mindatId: null, abundance: null },
  { strunzId: "9.E", mindatId: 2815, abundance: "major" as const },
];

const MINERAL_BODY = core({
  ...COLLECTION_SPECIMEN,
  material: "rock_and_sediment.mineral",
  mineralClassifications: MINERAL_CLASSIFICATIONS,
});

const SYNTHETIC_BODY = core(SYNTHETIC_SAMPLE);

const syntheticSubSampleBody = (...igsns: string[]) => ({
  ...SYNTHETIC_BODY,
  relations: igsns.map(parentRelation),
});

const SYNTHETIC_EXPERIMENT = SYNTHETIC_BODY.extensions!.experiment!;

const { operator: OPERATOR, ...EXPERIMENT_WITHOUT_OPERATOR } =
  SYNTHETIC_EXPERIMENT;

const syntheticBodyWith = (experiment: unknown) => ({
  ...SYNTHETIC_BODY,
  extensions: { ...SYNTHETIC_BODY.extensions, experiment },
});

describe("GET /service/samples", () => {
  pgTest(
    "should list every published sample whatever the account's managed groups, archive contacts included",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const inReach = await inLaboratory(db, archivedSample, IN_REACH);
      const outOfReach = await inLaboratory(db, archivedSample, OUT_OF_REACH);
      const published = [
        await publishSample(db, inReach.id),
        await publishSample(db, outOfReach.id),
      ].sort((a, b) => a!.igsn!.localeCompare(b!.igsn!));
      // Act
      const res = await listSamples(app);
      // Assert
      expect(res.status).toBe(200);
      expect(coreListSamplesResponseSchema.parse(await res.json())).toEqual({
        data: published.map((sample) => core(sample!)),
        meta: { total: 2 },
      });
    },
  );

  pgTest(
    "should list only published samples to an anonymous caller, redacted",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const published = await publishSample(
        db,
        (await inLaboratory(db, archivedSample, IN_REACH)).id,
      );
      await inLaboratory(db, archivedSample, IN_REACH);
      for (const status of ["withdrawn", "tombstone"] as const) {
        const sample = await inLaboratory(db, archivedSample, IN_REACH);
        await publishSample(db, sample.id);
        await setSampleStatus(db, sample.id, { status });
      }
      // Act
      const res = await anonymousRequest(app, "");
      // Assert
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(coreListSamplesResponseSchema.parse(body)).toEqual({
        data: [core(redactPrivateContacts(published!))],
        meta: { total: 1 },
      });
    },
  );

  pgTest(
    "should list every published sample to an anonymous caller sending editable=true",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      await publishSample(
        db,
        (await inLaboratory(db, publishableSample, IN_REACH)).id,
      );
      await publishSample(
        db,
        (await inLaboratory(db, publishableSample, OUT_OF_REACH)).id,
      );
      // Act
      const res = await anonymousRequest(app, "?editable=true");
      // Assert
      expect(
        coreListSamplesResponseSchema.parse(await res.json()).meta.total,
      ).toBe(2);
    },
  );

  pgTest(
    "should omit a published sample outside the account's managed groups when editable is true",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const inReach = await inLaboratory(db, archivedSample, IN_REACH);
      const published = await publishSample(db, inReach.id);
      const outOfReach = await inLaboratory(db, archivedSample, OUT_OF_REACH);
      await publishSample(db, outOfReach.id);
      // Act
      const res = await listSamples(app, { editable: "true" });
      // Assert
      expect(coreListSamplesResponseSchema.parse(await res.json())).toEqual({
        data: [core(published!)],
        meta: { total: 1 },
      });
    },
  );

  pgTest(
    "should window the page while meta.total counts every match",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      for (let index = 0; index < 11; index += 1) {
        const sample = await inLaboratory(
          db,
          { ...publishableSample, name: `Sample ${index}` },
          IN_REACH,
        );
        await publishSample(db, sample.id);
      }
      // Act
      const res = await listSamples(app, { page: "2" });
      // Assert
      const body = coreListSamplesResponseSchema.parse(await res.json());
      expect(body.data).toHaveLength(1);
      expect(body.meta.total).toBe(11);
    },
  );

  pgTest("should list samples in ascending igsn order", async ({ db }) => {
    // Arrange
    const { app } = await arrangeAccount(db);
    const igsns = ["C".repeat(26), "A".repeat(26), "B".repeat(26)];
    for (const igsn of igsns) {
      const sample = await inLaboratory(
        db,
        { ...publishableSample, name: igsn },
        IN_REACH,
      );
      await publishSample(db, sample.id);
      await db
        .updateTable("sample")
        .set({ igsn })
        .where("id", "=", sample.id)
        .execute();
    }
    // Act
    const res = await listSamples(app);
    // Assert
    const body = coreListSamplesResponseSchema.parse(await res.json());
    expect(
      body.data.map((sample) => sample.identification.sampleIdentifier),
    ).toEqual([...igsns].sort());
  });

  pgTest("should ignore a status sent by the caller", async ({ db }) => {
    // Arrange
    const { app } = await arrangeAccount(db);
    const published = await inLaboratory(db, publishableSample, IN_REACH);
    await publishSample(db, published.id);
    await inLaboratory(db, publishableSample, IN_REACH);
    // Act
    const res = await listSamples(app, { status: "draft" });
    // Assert
    const body = coreListSamplesResponseSchema.parse(await res.json());
    expect(body.data.map((sample) => sample.record.recordId)).toEqual([
      `urn:uuid:${published.id}`,
    ]);
    expect(body.meta.total).toBe(1);
  });

  pgTest.for([
    {
      rule: "the nature vocabulary",
      param: "natureOfSample",
      value: "powder",
      matching: { nature: "powder" as const },
      other: { nature: "thin_section" as const },
    },
    {
      rule: "an ancestor material path, keeping its whole subtree",
      param: "materialCategory",
      value: "rock_and_sediment.sediment",
      matching: {
        material: "rock_and_sediment.sediment.exogenous_detritic.clay",
      },
      other: { material: "rock_and_sediment.rock.igneous" },
    },
    {
      rule: "the collector full name in either order",
      param: "collector",
      value: "cuvier georges",
      matching: { scientificContext: researchProjectSample.scientificContext },
      other: {
        scientificContext: {
          ...researchProjectSample.scientificContext,
          collectorFirstname: "Alfred",
          collectorLastname: "Wegener",
        },
      },
    },
    {
      rule: "a lower bound on the numeric age",
      param: "numericAgeMin",
      value: "100",
      matching: {
        age: ageSchema.parse({
          numericAgeMin: 150,
          numericAgeMax: 200,
          numericAgeUnit: "ma",
        }),
      },
      other: {
        age: ageSchema.parse({
          numericAgeMin: 1,
          numericAgeMax: 2,
          numericAgeUnit: "ma",
        }),
      },
    },
    {
      rule: "a Strunz class, keeping the minerals under it",
      param: "mineralogy",
      value: "9",
      matching: {
        material: "rock_and_sediment.mineral",
        mineralClassifications: [{ strunzId: "9.E", mindatId: 2815 }],
      },
      other: {
        material: "rock_and_sediment.mineral",
        mineralClassifications: [{ strunzId: "2.F" }],
      },
    },
    {
      rule: "a manual group of the sample",
      param: "manualGroup",
      value: FOREIGN_GROUP_ID,
      matching: { manualGroupIds: [FOREIGN_GROUP_ID] },
      other: { manualGroupIds: [] },
    },
    {
      rule: "a free-text search",
      param: "search",
      value: "gres",
      matching: { name: "Grès de Fontainebleau" },
      other: { name: "Basalte du Massif Central" },
    },
    {
      rule: "a bounding box",
      param: "bbox",
      value: "2,44,4,46",
      matching: {
        location: {
          position: { type: "point" as const, longitude: 3, latitude: 45 },
        },
      },
      other: {
        location: {
          position: { type: "point" as const, longitude: -60, latitude: 10 },
        },
      },
    },
  ])(
    "should keep and count only the samples matching $rule",
    async ({ param, value, matching, other }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      await db
        .insertInto("manual_group")
        .values({ id: FOREIGN_GROUP_ID, name: FOREIGN_GROUP_NAME })
        .execute();
      const kept = await inLaboratory(
        db,
        { ...publishableSample, ...matching },
        IN_REACH,
      );
      const dropped = await inLaboratory(
        db,
        { ...publishableSample, ...other },
        IN_REACH,
      );
      await publishSample(db, kept.id);
      await publishSample(db, dropped.id);
      // Act
      const res = await listSamples(app, { [param]: value });
      // Assert
      expect(res.status).toBe(200);
      const body = coreListSamplesResponseSchema.parse(await res.json());
      expect({
        ids: body.data.map((sample) => sample.record.recordId),
        total: body.meta.total,
      }).toEqual({ ids: [`urn:uuid:${kept.id}`], total: 1 });
    },
  );

  pgTest(
    "should answer 400 for a filter value outside its vocabulary",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await listSamples(app, { natureOfSample: "lava" });
      // Assert
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid query parameters" });
    },
  );
});

describe("GET /service/samples/:igsn", () => {
  pgTest(
    "should answer the Core record of a published sample outside the account's reach",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const sample = await inLaboratory(db, archivedSample, OUT_OF_REACH);
      await insertSampleOwner(db, sample.id, owner.id);
      const published = (await publishSample(db, sample.id))!;
      // Act
      const res = await getSample(app, published.igsn!);
      // Assert
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(await storedCore(db, sample.id));
    },
  );

  pgTest.for([
    { rule: "an IGSN matching no sample", igsnOf: async () => "A".repeat(26) },
    {
      rule: "a withdrawn sample's IGSN",
      igsnOf: async (db: Kysely<DB>) => {
        const sample = await inLaboratory(db, publishableSample, IN_REACH);
        const published = (await publishSample(db, sample.id))!;
        await setSampleStatus(db, sample.id, { status: "withdrawn" });
        return published.igsn!;
      },
    },
  ])("should answer 404 for $rule", async ({ igsnOf }, { db }) => {
    // Arrange
    const { app } = await arrangeAccount(db);
    const igsn = await igsnOf(db);
    // Act
    const res = await getSample(app, igsn);
    // Assert
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  pgTest(
    "should answer an anonymous caller the published sample, redacted",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const sample = await inLaboratory(db, archivedSample, IN_REACH);
      const published = (await publishSample(db, sample.id))!;
      // Act
      const res = await anonymousRequest(app, `/${published.igsn!}`);
      // Assert
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual(
        core(redactPrivateContacts((await readSample(db, sample.id))!)),
      );
    },
  );

  pgTest.for(["draft", "withdrawn", "tombstone"] as const)(
    "should answer an anonymous caller 404 for a %s sample",
    async (status, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const sample = await inLaboratory(db, publishableSample, IN_REACH);
      await db
        .updateTable("sample")
        .set({ igsn: "A".repeat(26) })
        .where("id", "=", sample.id)
        .execute();
      if (status !== "draft") {
        await publishSample(db, sample.id);
        await setSampleStatus(db, sample.id, { status });
      }
      const { igsn } = (await readSample(db, sample.id))!;
      // Act
      const res = await anonymousRequest(app, `/${igsn!}`);
      // Assert
      expect(res.status).toBe(404);
    },
  );

  pgTest(
    "should answer the name a person's account resolved to and never the account link",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const [collector, researcher] = await insertResearchers(db);
      const sample = await inLaboratory(
        db,
        {
          ...researchProjectSample,
          scientificContext: {
            provenanceStatus: "research_project_sample",
            collectorUserId: collector!.id,
            additionalRoles: [
              { role: "researcher", personUserId: researcher!.id },
            ],
          },
        },
        IN_REACH,
      );
      const published = (await publishSample(db, sample.id))!;
      // Act
      const res = await getSample(app, published.igsn!);
      // Assert
      expect(res.status).toBe(200);
      const payload = JSON.stringify(await res.json());
      expect(payload).toContain("Lovelace");
      expect(payload).toContain("Hopper");
      expect(payload).not.toContain(collector!.id);
      expect(payload).not.toContain(researcher!.id);
      expect(payload).not.toMatch(/userId/i);
    },
  );
});

describe("the Accept header of the /service GET routes", () => {
  const envelope = (records: unknown[]) => ({
    data: records,
    meta: { total: records.length },
  });

  const VENDOR_FORMATS = [
    {
      format: "DataCite",
      mediaType: DATACITE_MEDIA_TYPE,
      map: toDataCiteSample,
      schema: dataCiteSampleSchema,
      listSchema: dataCiteListSamplesResponseSchema,
      listOf: (cores: CoreSample[]) =>
        envelope(cores.map((record) => toDataCiteSample(record))),
    },
    {
      format: "iSamples",
      mediaType: ISAMPLES_MEDIA_TYPE,
      map: toISamplesSample,
      schema: iSamplesSampleSchema,
      listSchema: iSamplesListSamplesResponseSchema,
      listOf: (cores: CoreSample[]) => envelope(cores.map(toISamplesSample)),
    },
    {
      format: "OMS",
      mediaType: OMS_MEDIA_TYPE,
      map: toOmsSample,
      schema: omsSampleSchema,
      listSchema: omsSampleCollectionSchema,
      listOf: (cores: CoreSample[]) =>
        toOmsSampleCollection(cores, cores.length),
    },
  ];

  pgTest.for(VENDOR_FORMATS)(
    "should answer the list as $format records under the $format media type",
    async ({ mediaType, listSchema, listOf }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const sample = await inLaboratory(db, archivedSample, IN_REACH);
      const published = (await publishSample(db, sample.id))!;
      // Act
      const res = await listSamples(app, {}, mediaType);
      // Assert
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe(mediaType);
      expect(listSchema.parse(await res.json())).toEqual(
        listOf([core(published)]),
      );
    },
  );

  pgTest.for(VENDOR_FORMATS)(
    "should answer one sample as a $format record under the $format media type",
    async ({ mediaType, map, schema }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const sample = await inLaboratory(db, archivedSample, IN_REACH);
      const published = (await publishSample(db, sample.id))!;
      // Act
      const res = await getSample(app, published.igsn!, mediaType);
      // Assert
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe(mediaType);
      expect(schema.parse(await res.json())).toEqual(
        map(await storedCore(db, sample.id)),
      );
    },
  );

  pgTest.for([
    {
      rule: "its DOI when the sample carries a prefix",
      prefix: "10.5072",
      doi: (igsn: string) => `10.5072/${igsn}`,
    },
    {
      rule: "its bare IGSN when it carries none",
      prefix: null,
      doi: (igsn: string) => igsn,
    },
  ])(
    "should identify the DataCite record by $rule",
    async ({ prefix, doi }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const sample = await inLaboratory(db, archivedSample, IN_REACH);
      const published = (await publishSample(db, sample.id))!;
      await db
        .updateTable("sample")
        .set({ doi_prefix: prefix })
        .where("id", "=", sample.id)
        .execute();
      // Act
      const res = await getSample(app, published.igsn!, DATACITE_MEDIA_TYPE);
      // Assert
      expect(res.status).toBe(200);
      expect(dataCiteSampleSchema.parse(await res.json())).toMatchObject({
        doi: doi(published.igsn!),
      });
    },
  );

  pgTest.for([
    {
      route: "the list",
      request: (app: ReturnType<typeof createApp>["app"]) =>
        listSamples(app, {}, "text/csv"),
    },
    {
      route: "one sample",
      request: (app: ReturnType<typeof createApp>["app"]) =>
        getSample(app, "A".repeat(26), "text/csv"),
    },
  ])(
    "should answer 406 to an Accept it does not serve on $route",
    async ({ request }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await request(app);
      // Assert
      expect(res.status).toBe(406);
      expect(await res.json()).toEqual({ error: "Not acceptable" });
    },
  );

  pgTest.for([
    `*/*, ${DATACITE_MEDIA_TYPE}`,
    `application/*, ${DATACITE_MEDIA_TYPE}`,
  ])(
    "should serve the record named beside a wildcard in Accept %s",
    async (accept, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const sample = await inLaboratory(db, archivedSample, IN_REACH);
      await publishSample(db, sample.id);
      // Act
      const res = await listSamples(app, {}, accept);
      // Assert
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe(DATACITE_MEDIA_TYPE);
    },
  );

  pgTest.for(["application/json", "application/*", "*/*"])(
    "should answer Core records as application/json for Accept %s",
    async (accept, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const sample = await inLaboratory(db, archivedSample, IN_REACH);
      const published = (await publishSample(db, sample.id))!;
      // Act
      const res = await listSamples(app, {}, accept);
      // Assert
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(coreListSamplesResponseSchema.parse(await res.json())).toEqual({
        data: [core(published)],
        meta: { total: 1 },
      });
    },
  );
});

const createdId = (body: CoreSample) =>
  body.record.recordId.replace("urn:uuid:", "");

describe("POST /service/samples", () => {
  pgTest(
    "should refuse process steps on a sample with no parent relation",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, {
        ...NEW_BODY,
        production: { ...NEW_BODY.production, processSteps: PROCESS_STEPS },
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual(PROCESS_STEPS_ON_ROOT);
    },
  );

  pgTest(
    "should publish the sample at once, owned by the account's samples owner and snapshotting their institutional codes",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, NEW_BODY);
      // Assert
      expect(res.status).toBe(201);
      const body = coreSampleSchema.parse(await res.json());
      const id = createdId(body);
      expect(body).toEqual(await storedCore(db, id));
      expect(body.identification.sampleIdentifier).toBe(generateIgsnSuffix(id));
      expect(
        await db
          .selectFrom("sample")
          .select([
            "status",
            "institutional_organization",
            "institutional_osu",
            "institutional_laboratory",
          ])
          .executeTakeFirstOrThrow(),
      ).toEqual({
        status: "published",
        institutional_organization: "04vfs2w97",
        institutional_osu: osuIdOf("OTELo"),
        institutional_laboratory: laboratoryIdOf(IN_REACH),
      });
      expect(
        await db
          .selectFrom("user_sample")
          .select(["user_id", "role"])
          .where("sample_id", "=", id)
          .execute(),
      ).toEqual([{ user_id: owner.id, role: "owner" }]);
    },
  );

  pgTest(
    "should publish a collection specimen posted with no collection date",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, core(DATELESS_COLLECTION_SPECIMEN));
      // Assert
      expect(res.status).toBe(201);
      const body = coreSampleSchema.parse(await res.json());
      expect(body.production).not.toHaveProperty("collection_date_start");
      expect(body).toEqual(await storedCore(db, createdId(body)));
    },
  );

  pgTest(
    "should refuse a research project sample posted with no collection date at its Core path",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(
        app,
        core({
          ...DATELESS_COLLECTION_SPECIMEN,
          scientificContext: RESEARCH_PROJECT_SAMPLE.scientificContext,
        }),
      );
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "production.collection_date_start",
            code: "collection_date_missing",
          },
        ],
      });
      expect(await db.selectFrom("sample").selectAll().execute()).toEqual([]);
    },
  );

  pgTest(
    "should store an archive laboratory posted under a former code at its RNSR id, emitting its current code",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(
        app,
        core({
          ...COLLECTION_SPECIMEN,
          repository: {
            ...COLLECTION_SPECIMEN.repository,
            currentArchiveOsu: "OVSQ",
            currentArchiveLaboratory: "UPS2074",
          },
        }),
      );
      // Assert
      expect(res.status).toBe(201);
      expect(
        coreSampleSchema
          .parse(await res.json())
          .curation.currentRepository?.organizations?.map(({ id }) => id),
      ).toEqual(["urn:otelo:osu:OVSQ", "urn:otelo:laboratory:UAR2074"]);
      expect(
        await db
          .selectFrom("sample")
          .select(["rep_current_archive_osu", "rep_current_archive_laboratory"])
          .executeTakeFirstOrThrow(),
      ).toEqual({
        rep_current_archive_osu: osuIdOf("OVSQ"),
        rep_current_archive_laboratory: laboratoryIdOf("UAR2074"),
      });
    },
  );

  pgTest(
    "should assign the created sample an internal number the Core body never carries",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, NEW_BODY);
      // Assert
      const body = await res.json();
      const stored = await readSample(
        db,
        createdId(coreSampleSchema.parse(body)),
      );
      expect(stored?.internalNumber).toEqual(expect.any(Number));
      const serialized = JSON.stringify(body);
      expect(serialized).not.toContain("internalNumber");
      expect(serialized).not.toContain(
        formatInternalId(stored!.internalNumber!),
      );
    },
  );

  pgTest(
    "should emit back the mineral classifications a mineral sample was posted with",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const posted = await postSample(app, MINERAL_BODY);
      const igsn = coreSampleSchema.parse(await posted.json()).identification
        .sampleIdentifier;
      const res = await getSample(app, igsn);
      // Assert
      expect(posted.status).toBe(201);
      expect(
        coreSampleSchema.parse(await res.json()).extensions?.geology
          ?.mineralogy,
      ).toEqual(MINERAL_BODY.extensions?.geology?.mineralogy);
    },
  );

  pgTest(
    "should store a research programme named in projects[0].campaign and read it back as projects[0].name",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const body = core({
        ...COLLECTION_SPECIMEN,
        scientificContext: RESEARCH_PROJECT_SAMPLE.scientificContext,
      });
      const { name, ...project } = body.production.projects![0]!;
      // Act
      const res = await postSample(app, {
        ...body,
        production: {
          ...body.production,
          projects: [{ ...project, campaign: name }],
        },
      });
      // Assert
      expect(res.status).toBe(201);
      expect(
        coreSampleSchema.parse(await res.json()).production.projects,
      ).toEqual([{ ...project, name }]);
    },
  );

  pgTest(
    "should refuse mineral classifications on a non-mineral sample at their Core path",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(
        app,
        core({
          ...COLLECTION_SPECIMEN,
          mineralClassifications: MINERAL_CLASSIFICATIONS,
        }),
      );
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "extensions.geology.mineralogy",
            code: "custom",
            message: expect.any(String),
          },
        ],
      });
    },
  );

  pgTest(
    "should list every publication blocker at its Core path and write no sample when the body is incomplete",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      await db
        .insertInto("manual_group")
        .values({ id: FOREIGN_GROUP_ID, name: FOREIGN_GROUP_NAME })
        .execute();
      // Act
      const res = await postSample(app, {
        ...core({ ...COLLECTION_SPECIMEN, age: HALF_GEOLOGICAL_AGE }),
        manualGroups: [{ id: FOREIGN_GROUP_ID, name: FOREIGN_GROUP_NAME }],
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "extensions.geology",
            code: "geological_age_range_incomplete",
          },
          { path: "manualGroups.0.id", code: "manual_group_not_attachable" },
        ],
      });
      expect(await db.selectFrom("sample").selectAll().execute()).toEqual([]);
    },
  );

  pgTest.for([
    {
      rule: "an unknown vocabulary value",
      body: {
        ...NEW_BODY,
        classification: {
          ...NEW_BODY.classification,
          natureOfSample: {
            ...NEW_BODY.classification.natureOfSample,
            id: "pebble",
          },
        },
      },
      issues: [
        {
          path: "classification.natureOfSample.id",
          code: "invalid_value",
          message: expect.any(String),
        },
      ],
    },
    {
      rule: "a research programme name in two slots",
      body: {
        ...core(RESEARCH_PROJECT_SAMPLE),
        production: {
          ...core(RESEARCH_PROJECT_SAMPLE).production,
          samplingPurpose: "Second slot",
        },
      },
      issues: [
        {
          path: "production.samplingPurpose",
          code: "custom",
          message: expect.any(String),
        },
      ],
    },
    {
      rule: "attachments",
      body: { ...NEW_BODY, attachments: [] },
      issues: [{ code: "unrecognized_keys", message: expect.any(String) }],
    },
    {
      rule: "an original repository",
      body: {
        ...NEW_BODY,
        curation: {
          ...NEW_BODY.curation,
          originalRepository: { collectionName: "Former collection" },
        },
      },
      issues: [
        {
          path: "curation",
          code: "unrecognized_keys",
          message: expect.any(String),
        },
      ],
    },
  ])(
    "should name the offending field when the body carries $rule",
    async ({ body, issues }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, body);
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({ error: "Invalid sample", issues });
    },
  );

  pgTest(
    "should report a domain rule the Core schema cannot express at its Core path",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, {
        ...NEW_BODY,
        classification: {
          ...NEW_BODY.classification,
          contextCategories: [
            ...NEW_BODY.classification.contextCategories,
            toConcept("texture", "phaneritic"),
          ],
        },
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "classification.contextCategories",
            code: "custom",
            message: expect.any(String),
          },
        ],
      });
    },
  );

  pgTest.for([
    {
      rule: "an IGSN matching no sample",
      igsnOf: async () => "ABCDEFGHJKMNPQRSTVWXYZ0123",
    },
    {
      rule: "a draft sample's IGSN",
      igsnOf: async (db: Kysely<DB>) =>
        generateIgsnSuffix(
          (await inLaboratory(db, publishableSample, IN_REACH)).id,
        ),
    },
    {
      rule: "a withdrawn sample's IGSN",
      igsnOf: async (db: Kysely<DB>) => {
        const parent = await inLaboratory(db, publishableSample, IN_REACH);
        const published = (await publishSample(db, parent.id))!;
        await setSampleStatus(db, parent.id, { status: "withdrawn" });
        return published.igsn!;
      },
    },
    {
      rule: "a series of samples' IGSN",
      igsnOf: async (db: Kysely<DB>) => {
        const series = await inLaboratory(
          db,
          { ...publishableSample, type: "serie_of_sample.core" },
          IN_REACH,
        );
        return (await publishSample(db, series.id))!.igsn!;
      },
    },
  ])(
    "should report a parent relation that does not resolve, $rule",
    async ({ igsnOf }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const igsn = await igsnOf(db);
      // Act
      const res = await postSample(app, subSampleBody(igsn));
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "relations.0.targetIdentifier.value",
            code: "parent_not_found",
          },
        ],
      });
    },
  );

  pgTest(
    "should refuse a body carrying both a parent and a location",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const parent = await ownedParent(db, owner.id);
      // Act
      const res = await postSample(app, {
        ...NEW_BODY,
        relations: [parentRelation(parent.igsn!)],
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "production.location",
            code: "location_inherited_from_parent",
          },
        ],
      });
    },
  );

  pgTest.for([
    { rule: "a minted IGSN", legacy: null, identifierType: "DOI" },
    { rule: "a legacy IGSN", legacy: "CNRS1234567890", identifierType: "IGSN" },
  ])(
    "should resolve the parent by $rule and publish the sub-sample with its location",
    async ({ legacy, identifierType }, { db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const parent = await ownedParent(db, owner.id);
      if (legacy !== null) {
        await db
          .updateTable("sample")
          .set({ igsn: legacy })
          .where("id", "=", parent.id)
          .execute();
      }
      const igsn = legacy ?? parent.igsn!;
      // Act
      const res = await postSample(app, subSampleBody(igsn));
      // Assert
      expect(res.status).toBe(201);
      const body = coreSampleSchema.parse(await res.json());
      expect(body).toEqual(await storedCore(db, createdId(body)));
      expect(
        body.relations?.find(
          (relation) => relation.relationType === "IsDerivedFrom",
        )?.targetIdentifier,
      ).toEqual({ value: igsn, identifierType });
      expect(body.production.location).toEqual(
        core(parent).production.location,
      );
    },
  );

  pgTest(
    "should publish a sub-sample of a location-less parent without a location",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const created = await inLaboratory(
        db,
        {
          ...publishableSample,
          material:
            "rock_and_sediment.extraterrestrial_rock.returned_samples.lunar_sample.rock",
          location: undefined,
        },
        IN_REACH,
      );
      await insertSampleOwner(db, created.id, owner.id);
      const parent = (await publishSample(db, created.id))!;
      // Act
      const res = await postSample(app, subSampleBody(parent.igsn!));
      // Assert
      const body = (await res.json()) as {
        issues?: unknown;
        production?: { location?: unknown };
      };
      expect({
        status: res.status,
        issues: body.issues,
        location: body.production?.location,
      }).toEqual({ status: 201, issues: undefined, location: undefined });
    },
  );

  pgTest(
    "should publish a synthetic sub-sample linked to both its parents",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const first = await ownedParent(db, owner.id);
      const second = await ownedParent(db, owner.id);
      // Act
      const res = await postSample(
        app,
        syntheticSubSampleBody(first.igsn!, second.igsn!),
      );
      // Assert
      expect(res.status).toBe(201);
      const body = coreSampleSchema.parse(await res.json());
      expect(
        (body.relations ?? [])
          .flatMap((relation) => parentIgsnOf(relation) ?? [])
          .sort(),
      ).toEqual([first.igsn!, second.igsn!].sort());
      expect(body.production.location).toEqual(
        SYNTHETIC_BODY.production.location,
      );
    },
  );

  pgTest(
    "should name the relation of the parent that does not resolve",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const parent = await ownedParent(db, owner.id);
      // Act
      const res = await postSample(
        app,
        syntheticSubSampleBody(parent.igsn!, "ABCDEFGHJKMNPQRSTVWXYZ0123"),
      );
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "relations.1.targetIdentifier.value",
            code: "parent_not_found",
          },
        ],
      });
    },
  );

  pgTest(
    "should refuse PhysicalObject on a relation that is not a parent",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, {
        ...NEW_BODY,
        relations: [
          {
            relationType: "References",
            targetIdentifier: {
              value: "https://example.com/specimen",
              identifierType: "URL",
            },
            targetResourceType: "PhysicalObject",
          },
        ],
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "relations.0",
            code: "invalid_value",
            message: expect.any(String),
          },
        ],
      });
    },
  );

  pgTest("should refuse the same parent listed twice", async ({ db }) => {
    // Arrange
    const { app, owner } = await arrangeAccount(db);
    const parent = await ownedParent(db, owner.id);
    // Act
    const res = await postSample(
      app,
      syntheticSubSampleBody(parent.igsn!, parent.igsn!),
    );
    // Assert
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: "Invalid sample",
      issues: [
        { path: "relations", code: "custom", message: expect.any(String) },
      ],
    });
  });

  pgTest(
    "should refuse two parents on a non-synthetic material",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const first = await ownedParent(db, owner.id);
      const second = await ownedParent(db, owner.id);
      // Act
      const res = await postSample(
        app,
        subSampleBody(first.igsn!, second.igsn!),
      );
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "classification.contextCategories",
            code: "custom",
            message: expect.any(String),
          },
        ],
      });
    },
  );

  pgTest(
    "should mail the parent owner when the account declares a sub-sample",
    async ({ db }) => {
      // Arrange
      const sendMail = vi.fn().mockResolvedValue(undefined);
      await arrangeAccount(db);
      const colleague = await insertUser(db, "colleague-fb4@univ-lorraine.fr");
      const parent = await ownedParent(db, colleague.id);
      const app = createApp(db, {
        mail: { sendMail, adminUrl: ADMIN_URL, frontendUrl: FRONTEND_URL },
      }).app;
      // Act
      const res = await postSample(app, subSampleBody(parent.igsn!));
      // Assert
      expect(res.status).toBe(201);
      await vi.waitFor(() =>
        expect(sendMail).toHaveBeenCalledWith(
          expect.objectContaining({ to: ["colleague-fb4@univ-lorraine.fr"] }),
        ),
      );
    },
  );

  pgTest(
    "should report the missing synthesis operator of a synthetic body whose only Researcher is an additional role",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, {
        ...syntheticBodyWith(EXPERIMENT_WITHOUT_OPERATOR),
        responsibility: [
          ...SYNTHETIC_BODY.responsibility,
          researcherAgentRole("Ada", "Lovelace"),
        ],
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "extensions.experiment.operator.firstname",
            code: "synthetic_operator_firstname_missing",
          },
          {
            path: "extensions.experiment.operator.lastname",
            code: "synthetic_operator_lastname_missing",
          },
        ],
      });
      expect(await db.selectFrom("sample").selectAll().execute()).toEqual([]);
    },
  );

  pgTest(
    "should credit the synthesis operator and the Researcher of a synthetic research project sample apart",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, {
        ...SYNTHETIC_BODY,
        responsibility: [
          ...SYNTHETIC_BODY.responsibility,
          researcherAgentRole("Ada", "Lovelace"),
        ],
      });
      // Assert
      expect(res.status).toBe(201);
      const stored = await readSample(
        db,
        createdId(coreSampleSchema.parse(await res.json())),
      );
      expect(stored?.syntheticDetails).toMatchObject({
        operatorFirstname: OPERATOR?.firstname,
        operatorLastname: OPERATOR?.lastname,
      });
      expect(stored?.scientificContext).toMatchObject({
        additionalRoles: [
          {
            role: "researcher",
            personUserId: null,
            personFirstname: "Ada",
            personLastname: "Lovelace",
          },
        ],
      });
    },
  );

  pgTest.for([
    {
      rule: "a responsibility agent",
      body: () => ({
        ...NEW_BODY,
        responsibility: [
          {
            agent: {
              agentType: "Person",
              firstname: "Ada",
              lastname: "Lovelace",
              userId: ACCOUNT_ID,
            },
            roles: ["Researcher"],
          },
          ...NEW_BODY.responsibility,
        ],
      }),
    },
    {
      rule: "the synthesis operator",
      body: () =>
        syntheticBodyWith({
          ...SYNTHETIC_EXPERIMENT,
          operator: { ...OPERATOR, userId: ACCOUNT_ID },
        }),
    },
  ])(
    "should refuse a body carrying an account link on $rule",
    async ({ body }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await postSample(app, body());
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toMatchObject({
        error: "Invalid sample",
        issues: [{ code: "unrecognized_keys" }],
      });
    },
  );
});

describe("the /service mount", () => {
  const ONE = `/${"A".repeat(26)}`;
  const UNKNOWN_KEY = {
    rule: "an unknown api key",
    headers: { Authorization: "Bearer nope" },
    status: "accepted",
    sampleOwnerStatus: "accepted",
  } as const;
  const REJECTED_OWNER = {
    rule: "a valid api key whose owner is no longer accepted",
    headers: { Authorization: `Bearer ${KEY}` },
    status: "rejected",
    sampleOwnerStatus: "accepted",
  } as const;
  const REJECTED_SAMPLE_OWNER = {
    rule: "a valid api key whose samples owner is no longer accepted",
    headers: { Authorization: `Bearer ${KEY}` },
    status: "accepted",
    sampleOwnerStatus: "rejected",
  } as const;
  const NO_HEADER = {
    rule: "no Authorization header",
    headers: {},
    status: "accepted",
    sampleOwnerStatus: "accepted",
  } as const;

  pgTest.for([
    ...[UNKNOWN_KEY, REJECTED_OWNER, REJECTED_SAMPLE_OWNER].flatMap(
      (forbidden) =>
        (
          [
            ["GET", ""],
            ["GET", ONE],
            ["POST", ""],
            ["PUT", ONE],
          ] as const
        ).map(([method, path]) => ({ ...forbidden, method, path })),
    ),
    { ...NO_HEADER, method: "POST", path: "" },
    { ...NO_HEADER, method: "PUT", path: ONE },
  ])(
    "should answer 403 to $method /service/samples$path with $rule",
    async ({ headers, status, sampleOwnerStatus, method, path }, { db }) => {
      // Arrange
      const owner = await insertUser(db, "key.holder-fb4@univ-lorraine.fr", {
        status,
      });
      const sampleOwner = await insertUser(
        db,
        "jean.martin-fb4@univ-lorraine.fr",
        { status: sampleOwnerStatus },
      );
      await insertServiceAccount(
        db,
        "Harvester",
        owner.id,
        hashApiKey(KEY),
        sampleOwner.id,
      );
      const { app } = createApp(db);
      // Act
      const res = await app.request(`/service/samples${path}`, {
        method,
        headers,
      });
      // Assert
      expect(res.status).toBe(403);
    },
  );

  pgTest.for(["/service/openapi.json", "/service/docs"])(
    "should serve %s with no Authorization header, being mounted before the api key guard",
    async (path, { db }) => {
      // Arrange
      const { app } = createApp(db);
      // Act
      const res = await app.request(path);
      // Assert
      expect(res.status).toBe(200);
    },
  );

  const SAMPLES = "/service/samples";
  const ONE_SAMPLE = `/service/samples/${"A".repeat(26)}`;
  const TEXT = { "Content-Type": "text/plain" };

  pgTest.for([
    { rule: "no Content-Type", headers: {}, method: "POST", path: SAMPLES },
    { rule: "no Content-Type", headers: {}, method: "PUT", path: ONE_SAMPLE },
    { rule: "a text/plain body", headers: TEXT, method: "POST", path: SAMPLES },
    {
      rule: "a text/plain body",
      headers: TEXT,
      method: "PUT",
      path: ONE_SAMPLE,
    },
  ] as const)(
    "should answer 415 to $method with $rule",
    async ({ headers, method, path }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      // Act
      const res = await app.request(path, {
        method,
        headers: { Authorization: `Bearer ${KEY}`, ...headers },
        body: JSON.stringify(NEW_BODY),
      });
      // Assert
      expect(res.status).toBe(415);
      expect(await res.json()).toEqual({ error: "Unsupported Media Type" });
    },
  );
});

const publishedInReach = async (
  db: Kysely<DB>,
  input: CreateSample = publishableSample,
) => (await publishSample(db, (await inLaboratory(db, input, IN_REACH)).id))!;

const storedNames = (db: Kysely<DB>) =>
  db.selectFrom("sample").select("name").execute();

const renamed = (sample: Sample, name: string): CoreSample => {
  const body = core(sample);
  return {
    ...body,
    identification: {
      ...body.identification,
      titles: [{ value: name, titleType: "Main" }],
    },
  };
};

type FrozenCase = {
  field: string;
  seed: CreateSample;
  edit: (body: CoreSample) => unknown;
  path: string;
};

const FROZEN_CASES: FrozenCase[] = [
  {
    field: "the collector name",
    seed: researchProjectSample,
    edit: (body) => ({
      ...body,
      responsibility: body.responsibility.map((agentRole) =>
        agentRole.roles[0] === "Collector"
          ? {
              ...agentRole,
              agent: { ...agentRole.agent, lastname: "Curie" },
            }
          : agentRole,
      ),
    }),
    path: "responsibility",
  },
  {
    field: "the manual groups",
    seed: publishableSample,
    edit: (body) => ({
      ...body,
      manualGroups: [{ id: FOREIGN_GROUP_ID, name: FOREIGN_GROUP_NAME }],
    }),
    path: "manualGroups.0",
  },
];

describe("PUT /service/samples/:igsn", () => {
  pgTest(
    "should refuse process steps on a published sample with no parent relation",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const created = await publishedInReach(db);
      const body = core(created);
      // Act
      const res = await putSample(app, created.igsn!, {
        ...body,
        production: { ...body.production, processSteps: PROCESS_STEPS },
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual(PROCESS_STEPS_ON_ROOT);
    },
  );

  pgTest(
    "should update an editable field of a published sample in the account's reach",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const created = await publishedInReach(db);
      // Act
      const res = await putSample(
        app,
        created.igsn!,
        renamed(created, "Basalt revisited"),
      );
      // Assert
      expect(res.status).toBe(200);
      const body = coreSampleSchema.parse(await res.json());
      expect(body).toEqual(await storedCore(db, created.id));
      expect(body.identification.titles).toEqual([
        { value: "Basalt revisited", titleType: "Main" },
      ]);
    },
  );

  pgTest.for([
    {
      rule: "keep the stored local id description when the local id stays",
      body: core,
      expected: "Number in the quarry collection catalogue",
    },
    {
      rule: "drop it when the local id goes",
      body: (sample: Sample) => renamed(sample, sample.name),
      expected: null,
    },
  ])("should $rule", async ({ body, expected }, { db }) => {
    // Arrange
    const { app } = await arrangeAccount(db);
    const created = await publishedInReach(db, {
      ...publishableSample,
      localId: "NCY-2024-017",
      localIdDescription: "Number in the quarry collection catalogue",
    });
    // Act
    const res = await putSample(app, created.igsn!, body(created));
    // Assert
    expect(res.status).toBe(200);
    expect((await readSample(db, created.id))?.localIdDescription).toBe(
      expected,
    );
  });

  pgTest.for([
    { record: "an unchanged record", body: core },
    {
      record: "a record omitting the current repository",
      body: (sample: Sample): CoreSample => {
        const body = core(sample);
        return {
          ...body,
          curation: { ...body.curation, currentRepository: undefined },
        };
      },
    },
  ])(
    "should keep the stored archive contact email through $record",
    async ({ body }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const created = await publishedInReach(db, {
        ...archivedSample,
        repository: {
          ...archivedSample.repository,
          currentArchiveContactEmail: "archive-service@univ-lorraine.fr",
        },
      });
      // Act
      const res = await putSample(app, created.igsn!, body(created));
      // Assert
      expect(res.status).toBe(200);
      expect(
        (await readSample(db, created.id))?.repository
          ?.currentArchiveContactEmail,
      ).toBe("archive-service@univ-lorraine.fr");
    },
  );

  pgTest(
    "should keep every person account link through an unchanged round trip",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const linked = await insertUser(db, "marie.curie-fb4@univ-lorraine.fr", {
        firstname: "Marie",
        name: "Curie",
      });
      const created = await publishedInReach(db, {
        ...publishableSample,
        scientificContext: {
          provenanceStatus: "research_project_sample",
          additionalRoles: [],
          collectorUserId: linked.id,
          chiefScientistUserId: linked.id,
        },
      });
      // Act
      const res = await putSample(
        app,
        created.igsn!,
        renamed(created, "Renamed"),
      );
      // Assert
      expect(res.status).toBe(200);
      expect(
        (await readSample(db, created.id))?.scientificContext,
      ).toMatchObject({
        chiefScientistFirstname: "Marie",
        chiefScientistLastname: "Curie",
        chiefScientistUserId: linked.id,
        collectorFirstname: "Marie",
        collectorLastname: "Curie",
        collectorUserId: linked.id,
      });
    },
  );

  pgTest(
    "should replace the link with the typed name when an unfrozen person is renamed",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const linked = await insertUser(db, "marie.curie-fb4@univ-lorraine.fr", {
        firstname: "Marie",
        name: "Curie",
      });
      const created = await publishedInReach(db, {
        ...publishableSample,
        scientificContext: {
          provenanceStatus: "research_project_sample",
          additionalRoles: [],
          chiefScientistUserId: linked.id,
        },
      });
      const body = renamed(created, "Renamed");
      // Act
      const res = await putSample(app, created.igsn!, {
        ...body,
        responsibility: body.responsibility.map((agentRole) =>
          agentRole.roles[0] === "ChiefScientist"
            ? {
                ...agentRole,
                agent: { ...agentRole.agent, lastname: "Noether" },
              }
            : agentRole,
        ),
      });
      // Assert
      expect(res.status).toBe(200);
      expect(
        (await readSample(db, created.id))?.scientificContext,
      ).toMatchObject({
        chiefScientistFirstname: "Marie",
        chiefScientistLastname: "Noether",
      });
      expect(
        (await readSample(db, created.id))?.scientificContext,
      ).not.toHaveProperty("chiefScientistUserId");
    },
  );

  pgTest(
    "should add a parent relation to a parentless published sample, which takes the parent's location",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const parent = await ownedParent(db, owner.id);
      const created = await publishedInReach(db);
      // Act
      const res = await putSample(app, created.igsn!, {
        ...core(created),
        relations: [parentRelation(parent.igsn!)],
      });
      // Assert
      expect(res.status).toBe(200);
      const body = coreSampleSchema.parse(await res.json());
      expect(body).toEqual(await storedCore(db, created.id));
      expect({
        parents: body.relations?.flatMap(
          (relation) => parentIgsnOf(relation) ?? [],
        ),
        location: body.production.location,
      }).toEqual({
        parents: [parent.igsn],
        location: core(parent).production.location,
      });
    },
  );

  pgTest(
    "should refuse a body dropping the stored parent relation and write nothing",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const parent = await ownedParent(db, owner.id);
      const created = await publishedInReach(db, {
        ...publishableSample,
        parentIds: [parent.id],
      });
      // Act
      const res = await putSample(app, created.igsn!, {
        ...renamed(created, "Renamed"),
        relations: [],
      });
      // Assert
      expect(res.status).toBe(403);
      expect(frozenServiceSampleSchema.parse(await res.json())).toEqual({
        error: "Forbidden",
        issues: [{ path: "relations", code: "field_frozen" }],
      });
      expect((await readSample(db, created.id))?.name).toBe(
        publishableSample.name,
      );
    },
  );

  pgTest(
    "should report an added parent relation that does not resolve",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const created = await publishedInReach(db);
      // Act
      const res = await putSample(app, created.igsn!, {
        ...core(created),
        relations: [parentRelation("ABCDEFGHJKMNPQRSTVWXYZ0123")],
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "relations.0.targetIdentifier.value",
            code: "parent_not_found",
          },
        ],
      });
    },
  );

  pgTest(
    "should refuse a second parent relation on a one-parent published sample",
    async ({ db }) => {
      // Arrange
      const { app, owner } = await arrangeAccount(db);
      const parent = await ownedParent(db, owner.id);
      const second = await ownedParent(db, owner.id);
      const created = await publishedInReach(db, {
        ...publishableSample,
        parentIds: [parent.id],
      });
      // Act
      const res = await putSample(app, created.igsn!, {
        ...core(created),
        relations: [parentRelation(parent.igsn!), parentRelation(second.igsn!)],
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "relations.1",
            code: "custom",
            message: expect.any(String),
          },
        ],
      });
    },
  );

  pgTest(
    "should refuse a parent relation naming the sample itself",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const created = await publishedInReach(db);
      // Act
      const res = await putSample(app, created.igsn!, {
        ...core(created),
        relations: [parentRelation(created.igsn!)],
      });
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "relations.0.targetIdentifier.value",
            code: "custom",
            message: expect.any(String),
          },
        ],
      });
    },
  );

  pgTest.for(FROZEN_CASES)(
    "should refuse a body changing $field and write nothing",
    async ({ seed, edit, path }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const created = await publishedInReach(db, seed);
      // Act
      const res = await putSample(
        app,
        created.igsn!,
        edit(renamed(created, "Renamed")),
      );
      // Assert
      expect(res.status).toBe(403);
      expect(frozenServiceSampleSchema.parse(await res.json())).toEqual({
        error: "Forbidden",
        issues: [{ path, code: "field_frozen" }],
      });
      expect(await storedNames(db)).toEqual([{ name: seed.name }]);
    },
  );

  pgTest.for([
    {
      rule: "an IGSN matching no sample",
      status: 404,
      error: "Not found",
      igsnOf: async () => "A".repeat(26),
    },
    {
      rule: "a draft sample's IGSN",
      status: 404,
      error: "Not found",
      igsnOf: async (db: Kysely<DB>) =>
        generateIgsnSuffix(
          (await inLaboratory(db, publishableSample, IN_REACH)).id,
        ),
    },
    {
      rule: "a published sample outside the account's reach",
      status: 403,
      error: "Forbidden",
      igsnOf: async (db: Kysely<DB>) => {
        const sample = await inLaboratory(db, publishableSample, OUT_OF_REACH);
        return (await publishSample(db, sample.id))!.igsn!;
      },
    },
  ])(
    "should answer $status for $rule",
    async ({ status, error, igsnOf }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const igsn = await igsnOf(db);
      // Act
      const res = await putSample(app, igsn, NEW_BODY);
      // Assert
      expect(res.status).toBe(status);
      expect(await res.json()).toEqual({ error });
    },
  );

  pgTest(
    "should refuse a body raising a new publication blocker and write nothing",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const created = await publishedInReach(db);
      // Act
      const res = await putSample(
        app,
        created.igsn!,
        renamed({ ...created, age: HALF_GEOLOGICAL_AGE }, "Renamed"),
      );
      // Assert
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "Invalid sample",
        issues: [
          {
            path: "extensions.geology",
            code: "geological_age_range_incomplete",
          },
        ],
      });
      expect(await storedNames(db)).toEqual([{ name: publishableSample.name }]);
    },
  );

  pgTest(
    "should mail the owner of the sample the account edits",
    async ({ db }) => {
      // Arrange
      const sendMail = vi.fn().mockResolvedValue(undefined);
      await arrangeAccount(db);
      const colleague = await insertUser(db, "colleague-fb4@univ-lorraine.fr");
      const created = await publishedInReach(db);
      await insertSampleOwner(db, created.id, colleague.id);
      const app = createApp(db, {
        mail: { sendMail, adminUrl: ADMIN_URL, frontendUrl: FRONTEND_URL },
      }).app;
      // Act
      const res = await putSample(
        app,
        created.igsn!,
        renamed(created, "Basalt revisited"),
      );
      // Assert
      expect(res.status).toBe(200);
      await vi.waitFor(() =>
        expect(sendMail).toHaveBeenCalledWith(
          expect.objectContaining({ to: ["colleague-fb4@univ-lorraine.fr"] }),
        ),
      );
    },
  );

  pgTest(
    "should mail nobody when the account edits a sample its own owner owns",
    async ({ db }) => {
      // Arrange
      const sendMail = vi.fn().mockResolvedValue(undefined);
      const { owner } = await arrangeAccount(db);
      const created = await publishedInReach(db);
      await insertSampleOwner(db, created.id, owner.id);
      const app = createApp(db, {
        mail: { sendMail, adminUrl: ADMIN_URL, frontendUrl: FRONTEND_URL },
      }).app;
      // Act
      const res = await putSample(
        app,
        created.igsn!,
        renamed(created, "Basalt revisited"),
      );
      // Assert
      expect(res.status).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(sendMail).not.toHaveBeenCalled();
    },
  );

  pgTest.for([
    {
      rule: "with the first row removed",
      submit: (researchers: CoreAgentRole[]) => researchers.slice(1),
      kept: [1],
    },
    {
      rule: "reordered",
      submit: (researchers: CoreAgentRole[]) => [...researchers].reverse(),
      kept: [1, 0],
    },
  ])(
    "should keep each additional role's account link when the list comes back $rule",
    async ({ submit, kept }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const linked = await insertResearchers(db);
      const created = await publishedInReach(
        db,
        withAdditionalRoles(
          linked.map(({ id }) => ({
            role: "researcher" as const,
            personUserId: id,
          })),
        ),
      );
      const body = core(created);
      // Act
      const res = await putSample(
        app,
        created.igsn!,
        withResearchers(body, submit(body.responsibility.filter(isResearcher))),
      );
      // Assert
      expect(res.status).toBe(200);
      expect(
        (await readSample(db, created.id))?.scientificContext,
      ).toMatchObject({
        additionalRoles: kept.map((index) => ({
          role: "researcher",
          personUserId: linked[index]!.id,
          personFirstname: RESEARCHERS[index]!.firstname,
          personLastname: RESEARCHERS[index]!.name,
        })),
      });
    },
  );

  pgTest(
    "should add an additional role naming a person the sample never held as a typed name, leaving the other links alone",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const [collector, researcher] = await insertResearchers(db);
      const created = await publishedInReach(db, {
        ...researchProjectSample,
        scientificContext: {
          provenanceStatus: "research_project_sample",
          collectorUserId: collector!.id,
          additionalRoles: [
            { role: "researcher", personUserId: researcher!.id },
          ],
        },
      });
      const body = core(created);
      // Act
      const res = await putSample(
        app,
        created.igsn!,
        withResearchers(body, [
          ...body.responsibility.filter(isResearcher),
          researcherAgentRole("Marie", "Curie"),
        ]),
      );
      // Assert
      expect(res.status).toBe(200);
      expect(
        (await readSample(db, created.id))?.scientificContext,
      ).toMatchObject({
        collectorUserId: collector!.id,
        additionalRoles: [
          {
            role: "researcher",
            personUserId: researcher!.id,
            personFirstname: "Grace",
            personLastname: "Hopper",
          },
          {
            role: "researcher",
            personUserId: null,
            personFirstname: "Marie",
            personLastname: "Curie",
          },
        ],
      });
    },
  );
});

const DUPLICATE_CONFLICT = {
  error: expect.any(String),
  reason: "duplicates",
};

const createdDuplicate = async (
  app: ReturnType<typeof createApp>["app"],
  input: unknown,
) => {
  const res = await postSample(app, input);
  expect(res.status).toBe(201);
  const body = coreSampleSchema.parse(await res.json());
  return {
    id: createdId(body),
    igsn: body.identification.sampleIdentifier,
    name: body.identification.titles[0]!.value,
  };
};

describe("a suspected duplicate over /service", () => {
  pgTest(
    "should refuse to create a sample sharing the name, material and collector of a published one",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const existing = await createdDuplicate(app, NEW_BODY);
      // Act
      const res = await postSample(app, NEW_BODY);
      // Assert
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({
        ...DUPLICATE_CONFLICT,
        duplicates: [existing],
      });
      expect(await storedNames(db)).toHaveLength(1);
    },
  );

  pgTest(
    "should create the suspected duplicate when the caller confirms it",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      await createdDuplicate(app, NEW_BODY);
      // Act
      const res = await serviceRequest(
        app,
        "POST",
        "?confirmDuplicates=true",
        NEW_BODY,
      );
      // Assert
      expect(res.status).toBe(201);
      expect(await storedNames(db)).toHaveLength(2);
    },
  );

  pgTest(
    "should refuse an update renaming a sample onto a published one it then duplicates",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const existing = await publishedInReach(db, researchProjectSample);
      const subject = await publishedInReach(db, {
        ...researchProjectSample,
        name: "Autre basalte",
      });
      // Act
      const res = await putSample(
        app,
        subject.igsn!,
        renamed(subject, existing.name),
      );
      // Assert
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({
        ...DUPLICATE_CONFLICT,
        duplicates: [
          { id: existing.id, igsn: existing.igsn, name: existing.name },
        ],
      });
      expect((await readSample(db, subject.id))?.name).toBe("Autre basalte");
    },
  );

  pgTest(
    "should never suspect an update leaving the name, material and collector unchanged",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      await publishedInReach(db, researchProjectSample);
      const subject = await publishedInReach(db, researchProjectSample);
      // Act
      const res = await putSample(app, subject.igsn!, core(subject));
      // Assert
      expect(res.status).toBe(200);
    },
  );

  pgTest(
    "should update onto the suspected duplicate when the caller confirms it",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const existing = await publishedInReach(db, researchProjectSample);
      const subject = await publishedInReach(db, {
        ...researchProjectSample,
        name: "Autre basalte",
      });
      // Act
      const res = await serviceRequest(
        app,
        "PUT",
        `/${subject.igsn}?confirmDuplicates=true`,
        renamed(subject, existing.name),
      );
      // Assert
      expect(res.status).toBe(200);
      expect((await readSample(db, subject.id))?.name).toBe(existing.name);
    },
  );
});

describe("a series of samples over /service", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.DATACITE_API_HOST;
  });

  const CORE_SERIES = "serie_of_sample.core";

  const relatedOf = (...samples: Sample[]) =>
    samples.map(({ id, igsn, name, material }) => ({
      id,
      igsn: igsn!,
      name,
      material,
    }));

  const seriesBody = (...children: Sample[]) =>
    core({
      ...COLLECTION_SPECIMEN,
      type: CORE_SERIES,
      children: relatedOf(...children),
    });

  const coreInReach = (db: Kysely<DB>, name: string) =>
    publishedInReach(db, { ...publishableSample, type: "core", name });

  const relatedIgsns = (body: unknown, relationType: string) =>
    (coreSampleSchema.parse(body).relations ?? [])
      .filter((relation) => relation.relationType === relationType)
      .map((relation) => relation.targetIdentifier.value);

  const storedChildIds = async (db: Kysely<DB>, id: string) =>
    (await readSample(db, id))!.children.map((child) => child.id);

  pgTest(
    "should store the children named by HasPart and emit them back",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const first = await coreInReach(db, "Core 1");
      const second = await coreInReach(db, "Core 2");
      // Act
      const res = await postSample(app, seriesBody(first, second));
      // Assert
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(relatedIgsns(body, "HasPart")).toEqual([first.igsn, second.igsn]);
    },
  );

  pgTest(
    "should accept a withdrawn sample in reach as a child on create",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const withdrawn = await coreInReach(db, "Core 1");
      await db
        .updateTable("sample")
        .set({ status: "withdrawn" })
        .where("id", "=", withdrawn.id)
        .execute();
      // Act
      const res = await postSample(app, seriesBody(withdrawn));
      // Assert
      expect(res.status).toBe(201);
      expect(relatedIgsns(await res.json(), "HasPart")).toEqual([
        withdrawn.igsn,
      ]);
    },
  );

  pgTest(
    "should keep a member another bulk edit queued for publication on update",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const member = await coreInReach(db, "Core 1");
      const series = await publishedInReach(db, {
        ...publishableSample,
        type: CORE_SERIES,
        childIds: [member.id],
      });
      await db
        .updateTable("sample")
        .set({ synchronization_status: "pending" })
        .where("id", "=", member.id)
        .execute();
      // Act
      const res = await putSample(
        app,
        series.igsn!,
        core({ ...series, children: relatedOf(member) }),
      );
      // Assert
      expect(res.status).toBe(200);
      expect(await storedChildIds(db, series.id)).toEqual([member.id]);
    },
  );

  pgTest(
    "should replace a series' children on update, its HasPart reaching DataCite once the queue drains",
    async ({ db }) => {
      // Arrange
      const fetchMock = stubDataCite(new Response("{}", { status: 200 }));
      const { app } = await arrangeAccount(db);
      const first = await coreInReach(db, "Core 1");
      const second = await coreInReach(db, "Core 2");
      const series = await publishedInReach(db, {
        ...publishableSample,
        type: CORE_SERIES,
        childIds: [first.id],
      });
      await registerDois(db, [first.id, second.id, series.id]);
      // Act
      const res = await putSample(
        app,
        series.igsn!,
        core({ ...series, children: relatedOf(second) }),
      );
      const duringRequest = relationPutsOf(fetchMock, "HasPart");
      await drainSynchronizationQueue(db, STUB_DATACITE_CONFIG, []);
      // Assert
      expect({
        status: res.status,
        children: await storedChildIds(db, series.id),
        duringRequest,
        puts: relationPutsOf(fetchMock, "HasPart").filter(
          ({ related }) => related.length > 0,
        ),
      }).toEqual({
        status: 200,
        children: [second.id],
        duringRequest: [],
        puts: [{ url: doiUrlOf(series.igsn), related: [doiOf(second.igsn)] }],
      });
    },
  );

  pgTest(
    "should send a series created with members its HasPart alone to DataCite",
    async ({ db }) => {
      // Arrange
      const fetchMock = stubDataCite(new Response("{}", { status: 200 }));
      const { app } = await arrangeAccount(db);
      const member = await coreInReach(db, "Core 1");
      await registerDois(db, [member.id]);
      // Act
      const res = await postSample(app, seriesBody(member));
      // Assert
      const series = (await readSample(
        db,
        (await seriesIdOf(db, member.id))!,
      ))!;
      expect({
        status: res.status,
        puts: relationPutsOf(fetchMock, "HasPart"),
      }).toEqual({
        status: 201,
        puts: [{ url: doiUrlOf(series.igsn), related: [doiOf(member.igsn)] }],
      });
    },
  );

  pgTest.for([
    {
      code: "child_not_found",
      child: async (db: Kysely<DB>) => ({
        ...(await coreInReach(db, "Core 2")),
        igsn: "ABCDEFGHJKMNPQRSTVWXYZ0123",
      }),
    },
    {
      code: "child_not_eligible",
      child: (db: Kysely<DB>) =>
        publishedInReach(db, { ...publishableSample, type: CORE_SERIES }),
    },
  ])("should refuse a child with $code", async ({ code, child }, { db }) => {
    // Arrange
    const { app } = await arrangeAccount(db);
    const eligible = await coreInReach(db, "Core 1");
    // Act
    const res = await postSample(app, seriesBody(eligible, await child(db)));
    // Assert
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: "Invalid sample",
      issues: [{ path: "relations.1.targetIdentifier.value", code }],
    });
  });

  pgTest.for(["create", "update"])(
    "should refuse on %s a child out of the account's reach",
    async (operation, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const eligible = await coreInReach(db, "Core 1");
      const outOfReach = (await publishSample(
        db,
        (
          await inLaboratory(
            db,
            { ...publishableSample, type: "core", name: "Core 2" },
            OUT_OF_REACH,
          )
        ).id,
      ))!;
      const series =
        operation === "update"
          ? await publishedInReach(db, {
              ...publishableSample,
              type: CORE_SERIES,
            })
          : null;
      // Act
      const res =
        series === null
          ? await postSample(app, seriesBody(eligible, outOfReach))
          : await putSample(
              app,
              series.igsn!,
              core({ ...series, children: relatedOf(eligible, outOfReach) }),
            );
      // Assert
      expect({ status: res.status, body: await res.json() }).toEqual({
        status: 422,
        body: {
          error: "Invalid sample",
          issues: [
            {
              path: "relations.1.targetIdentifier.value",
              code: "child_not_eligible",
            },
          ],
        },
      });
    },
  );

  pgTest.for(["sub-sample", "parent"] as const)(
    "should refuse the series type on a published %s",
    async (relative, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const parent = await coreInReach(db, "Core 1");
      const subSample = await publishedInReach(db, {
        ...publishableSample,
        parentIds: [parent.id],
      });
      const target = relative === "parent" ? parent : subSample;
      // Act
      const res = await putSample(
        app,
        target.igsn!,
        core({ ...target, type: CORE_SERIES }),
      );
      // Assert
      expect({
        status: res.status,
        body: await res.json(),
        type: (await readSample(db, target.id))!.type,
      }).toEqual({
        status: 422,
        body: {
          error: "Invalid sample",
          issues: [
            {
              path: "classification.sampleObjectTypes.0",
              code: "custom",
              message: "a series of samples has no parent nor sub-sample",
            },
          ],
        },
        type: target.type,
      });
    },
  );

  pgTest(
    "should keep a member's series when its record comes back",
    async ({ db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const member = await coreInReach(db, "Core 1");
      const series = await publishedInReach(db, {
        ...publishableSample,
        type: CORE_SERIES,
        childIds: [member.id],
      });
      const read = await getSample(app, member.igsn!);
      // Act
      const res = await putSample(app, member.igsn!, await read.json());
      // Assert
      expect({
        status: res.status,
        seriesId: await seriesIdOf(db, member.id),
      }).toEqual({ status: 200, seriesId: series.id });
    },
  );

  const asSeries = ({ id, igsn, name, material }: Sample) => ({
    id,
    igsn,
    name,
    material,
  });

  const isPartOfPath = (body: CoreSample) =>
    `relations.${(body.relations ?? []).findIndex(
      ({ relationType }) => relationType === "IsPartOf",
    )}.targetIdentifier.value`;

  pgTest("should join the series named by IsPartOf", async ({ db }) => {
    // Arrange
    const { app } = await arrangeAccount(db);
    const member = await coreInReach(db, "Core 1");
    const series = await publishedInReach(db, {
      ...publishableSample,
      type: CORE_SERIES,
    });
    // Act
    const res = await putSample(
      app,
      member.igsn!,
      core({ ...member, series: asSeries(series) }),
    );
    // Assert
    expect({
      status: res.status,
      seriesId: await seriesIdOf(db, member.id),
    }).toEqual({ status: 200, seriesId: series.id });
  });

  pgTest.for([
    {
      code: "series_not_found",
      series: async (db: Kysely<DB>) => ({
        ...(await publishedInReach(db, {
          ...publishableSample,
          type: CORE_SERIES,
        })),
        igsn: "ABCDEFGHJKMNPQRSTVWXYZ0123",
      }),
    },
    {
      code: "series_not_eligible",
      series: async (db: Kysely<DB>) =>
        (await publishSample(
          db,
          (
            await inLaboratory(
              db,
              { ...publishableSample, type: CORE_SERIES },
              OUT_OF_REACH,
            )
          ).id,
        ))!,
    },
  ])(
    "should refuse with $code a series the account cannot reach",
    async ({ code, series }, { db }) => {
      // Arrange
      const { app } = await arrangeAccount(db);
      const member = await coreInReach(db, "Core 1");
      const body = core({ ...member, series: asSeries(await series(db)) });
      // Act
      const res = await putSample(app, member.igsn!, body);
      // Assert
      expect({
        status: res.status,
        body: await res.json(),
        seriesId: await seriesIdOf(db, member.id),
      }).toEqual({
        status: 422,
        body: {
          error: "Invalid sample",
          issues: [{ path: isPartOfPath(body), code }],
        },
        seriesId: null,
      });
    },
  );

  pgTest("should refuse a sample created in a series", async ({ db }) => {
    // Arrange
    const { app } = await arrangeAccount(db);
    const series = await publishedInReach(db, {
      ...publishableSample,
      type: CORE_SERIES,
    });
    const body = core({ ...COLLECTION_SPECIMEN, series: asSeries(series) });
    // Act
    const res = await postSample(app, body);
    // Assert
    expect({ status: res.status, body: await res.json() }).toEqual({
      status: 422,
      body: {
        error: "Invalid sample",
        issues: [{ path: isPartOfPath(body), code: "series_not_eligible" }],
      },
    });
  });
});
