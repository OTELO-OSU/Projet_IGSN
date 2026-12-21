import { describe, expect, it } from "vitest";

import { laboratoryLabel, osuLabel } from "../../institutional-group/label.ts";
import {
  FRONTEND_URL,
  ORGANIZATION_NAME,
  RESEARCH_PROJECT_SAMPLE_RECORD,
} from "./core-record-fixture.ts";
import {
  COLLECTION_SPECIMEN,
  RESEARCH_PROJECT_SAMPLE,
  SYNTHETIC_SAMPLE,
} from "./core-sample-fixture.ts";
import { SYNTHETIC_SUB_SAMPLE } from "./core-sample-variant-fixture.ts";
import { toCoreSample } from "./to-core-sample.ts";

describe("toCoreSample", () => {
  it("should record the creation, publication and edition as lifecycle events", () => {
    expect(
      toCoreSample(RESEARCH_PROJECT_SAMPLE, FRONTEND_URL).record
        .lifecycleEvents,
    ).toEqual([
      { eventType: "created", timestamp: "2024-06-02T10:00:00.000Z" },
      { eventType: "published", timestamp: "2024-06-03T10:00:00.000Z" },
      { eventType: "updated", timestamp: "2024-06-04T10:00:00.000Z" },
    ]);
  });

  it("should omit the updated event when the sample was not edited after publication", () => {
    expect(
      toCoreSample(COLLECTION_SPECIMEN, FRONTEND_URL).record.lifecycleEvents,
    ).toEqual([
      { eventType: "created", timestamp: "2023-04-01T09:00:00.000Z" },
      { eventType: "published", timestamp: "2023-04-02T09:00:00.000Z" },
    ]);
  });

  it("should omit the published event when the sample has no publication date", () => {
    expect(
      toCoreSample(
        { ...RESEARCH_PROJECT_SAMPLE, publishedAt: null },
        FRONTEND_URL,
      ).record.lifecycleEvents,
    ).toEqual([
      { eventType: "created", timestamp: "2024-06-02T10:00:00.000Z" },
    ]);
  });

  it("should point the landing page at the frontend", () => {
    expect(
      toCoreSample(RESEARCH_PROJECT_SAMPLE, FRONTEND_URL).identification,
    ).toEqual({
      sampleIdentifier: "ABCDEFGHJKMNPQRSTVWXYZ0123",
      doi: "10.5072/ABCDEFGHJKMNPQRSTVWXYZ0123",
      landingPage:
        "https://igsn.example.org/samples/ABCDEFGHJKMNPQRSTVWXYZ0123",
      titles: [
        { value: "Granite outcrop block", titleType: "Main" },
        { value: "NCY-2024-017", titleType: "Other" },
      ],
      localName: "Block A",
    });
  });

  it("should carry no doi when the sample has no prefix", () => {
    expect(
      toCoreSample(SYNTHETIC_SAMPLE, FRONTEND_URL).identification.doi,
    ).toBeUndefined();
  });

  it("should name OTELo as the registrant", () => {
    expect(
      toCoreSample(RESEARCH_PROJECT_SAMPLE, FRONTEND_URL).responsibility,
    ).toContainEqual({
      agent: {
        id: "https://ror.org/02cyw3861",
        name: "OTELo",
        agentType: "Organization",
      },
      roles: ["Registrant"],
    });
  });

  it("should affiliate the creator with the institutional trio", () => {
    expect(
      toCoreSample(RESEARCH_PROJECT_SAMPLE, FRONTEND_URL).responsibility,
    ).toContainEqual({
      agent: {
        firstname: "Marie",
        lastname: "Curie",
        agentType: "Person",
        affiliations: [
          {
            id: "https://ror.org/02feahw73",
            name: ORGANIZATION_NAME,
          },
          { id: "urn:otelo:osu:OMP", name: osuLabel("OMP") },
          {
            id: "urn:otelo:laboratory:UMR3589",
            name: laboratoryLabel("UMR3589"),
          },
        ],
      },
      roles: ["Creator"],
    });
  });

  it("should carry the ORCID a person's linked account resolved to as their agent id", () => {
    const sample = {
      ...RESEARCH_PROJECT_SAMPLE,
      scientificContext: {
        provenanceStatus: "research_project_sample" as const,
        collectorFirstname: "Inge",
        collectorLastname: "Lehmann",
        collectorOrcid: "0000-0001-5109-3700",
        additionalRoles: [],
      },
    };

    expect(toCoreSample(sample, FRONTEND_URL).responsibility).toContainEqual({
      agent: {
        id: "https://orcid.org/0000-0001-5109-3700",
        firstname: "Inge",
        lastname: "Lehmann",
        agentType: "Person",
      },
      roles: ["Collector"],
    });
  });

  it("should draw an area as one closed rectangular ring", () => {
    expect(
      toCoreSample(COLLECTION_SPECIMEN, FRONTEND_URL).production.location
        ?.geometry,
    ).toEqual({
      type: "Polygon",
      coordinates: [
        [
          [-20, 30],
          [-10, 30],
          [-10, 40],
          [-20, 40],
          [-20, 30],
        ],
      ],
    });
  });

  it("should give a known vertical reference system its EPSG datum", () => {
    expect(
      toCoreSample(RESEARCH_PROJECT_SAMPLE, FRONTEND_URL).production.location
        ?.verticalExtent,
    ).toEqual([
      {
        minimum: {
          value: 120,
          unitCode: "m",
          reference: "depthBelowGround",
          verticalDatum: "EPSG:5720",
          positiveDirection: "down",
        },
      },
    ]);
  });

  it("should convert a pressure in kbar to bar", () => {
    expect(
      toCoreSample(RESEARCH_PROJECT_SAMPLE, FRONTEND_URL).curation
        .sampleCondition?.pressure,
    ).toEqual({ value: 1100, unitCode: "bar", unitLabel: "kbar" });
  });

  it("should emit the archive contact first and last names apart", () => {
    const { currentRepository } = toCoreSample(
      RESEARCH_PROJECT_SAMPLE,
      FRONTEND_URL,
    ).curation;
    expect(currentRepository).toMatchObject({
      contactFirstName: "Pierre",
      contactLastName: "Curie",
    });
  });

  it("should describe the synthesis as one process step", () => {
    expect(
      toCoreSample(SYNTHETIC_SAMPLE, FRONTEND_URL).production.processSteps,
    ).toEqual([
      {
        stepType: "Synthesis",
        description: "Piston cylinder run held at 2 GPa",
        timestampStart: "2025-01-10",
        timestampEnd: "2025-01-12",
        timestampPrecision: "day",
        method: {
          id: "fusion",
          label: "fusion",
          schemeName: "otelo:experiment-type",
          schemeURI: "urn:otelo:vocabulary:experiment-type",
        },
      },
    ]);
  });

  it("should emit the synthesis step first, then the stored process steps", () => {
    expect(
      toCoreSample(SYNTHETIC_SUB_SAMPLE, FRONTEND_URL).production.processSteps,
    ).toEqual([
      {
        stepType: "Synthesis",
        description: "Piston cylinder run held at 2 GPa",
        timestampStart: "2025-01-10",
        timestampEnd: "2025-01-12",
        timestampPrecision: "day",
        method: {
          id: "fusion",
          label: "fusion",
          schemeName: "otelo:experiment-type",
          schemeURI: "urn:otelo:vocabulary:experiment-type",
        },
      },
      {
        stepType: "Transformation",
        description: "Mounted in epoxy and polished",
        timestampStart: "2025-01-15T09:00",
        timestampEnd: "2025-01-15T11:00",
        timestampPrecision: "hour",
        timestampTimeZone: "Europe/Paris",
      },
    ]);
  });

  it("should name the other material through the local name, never a material notation", () => {
    const core = toCoreSample(
      {
        ...RESEARCH_PROJECT_SAMPLE,
        material: "rock_and_sediment.rock.other",
        texture: null,
        specificName: "Dark fine grained rock",
      },
      FRONTEND_URL,
    );

    expect({
      localName: core.identification.localName,
      material: core.classification.contextCategories[0],
    }).toEqual({
      localName: "Dark fine grained rock",
      material: {
        id: "rock_and_sediment.rock.other",
        label: "other",
        schemeName: "otelo:material",
        schemeURI: "urn:otelo:vocabulary:material",
      },
    });
  });

  it("should carry no title on a relation without one", () => {
    const sample = {
      ...RESEARCH_PROJECT_SAMPLE,
      relations: RESEARCH_PROJECT_SAMPLE.relations.map((relation) => ({
        ...relation,
        targetTitle: null,
      })),
    };

    expect(
      toCoreSample(sample, FRONTEND_URL).relations?.[0]?.targetTitles,
    ).toBeUndefined();
  });

  it.each([
    ["0123456789ABCDEFGHJKMNPQRS", "DOI"],
    ["CNRS1234567890", "IGSN"],
  ])("should carry the parent IGSN %s as a %s identifier", (igsn, type) => {
    const sample = {
      ...RESEARCH_PROJECT_SAMPLE,
      parents: [
        {
          id: "88888888-8888-4888-8888-888888888888",
          igsn,
          name: "Parent core",
          material: null,
        },
      ],
    };

    expect(toCoreSample(sample, FRONTEND_URL).relations?.at(-1)).toEqual({
      relationType: "IsDerivedFrom",
      targetIdentifier: { value: igsn, identifierType: type },
      targetURI: `${FRONTEND_URL}samples/${igsn}`,
      targetTitles: [{ value: "Parent core", titleType: "Main" }],
      targetResourceType: "PhysicalObject",
    });
  });

  it.each([
    [
      "CNRS1234567890",
      [
        {
          relationType: "IsIdenticalTo",
          targetIdentifier: {
            value: "10273/CNRS1234567890",
            identifierType: "IGSN",
          },
          targetResourceType: "PhysicalObject",
        },
      ],
    ],
    ["0123456789ABCDEFGHJKMNPQRS", []],
  ])(
    "should name the 10273 handle of the legacy IGSN %s, and of no minted one",
    (igsn, expected) => {
      const relations = toCoreSample(
        { ...RESEARCH_PROJECT_SAMPLE, igsn },
        FRONTEND_URL,
      ).relations;

      expect(
        relations?.filter(
          ({ relationType }) => relationType === "IsIdenticalTo",
        ),
      ).toEqual(expected);
    },
  );

  it.each([
    "10273/CNRS1234567890",
    "https://hdl.handle.net/10273/CNRS1234567890",
  ])("should not double the stored handle link %s", (identifier) => {
    const sample = {
      ...RESEARCH_PROJECT_SAMPLE,
      igsn: "CNRS1234567890",
      relations: [
        {
          ...RESEARCH_PROJECT_SAMPLE.relations[0]!,
          relationType: "is_identical_to" as const,
          identifierType: "handle" as const,
          identifier,
        },
      ],
    };

    expect(
      toCoreSample(sample, FRONTEND_URL)
        .relations?.filter(
          ({ relationType }) => relationType === "IsIdenticalTo",
        )
        .map(({ targetIdentifier }) => targetIdentifier.value),
    ).toEqual([identifier]);
  });

  it("should write the research program name to projects.0.name alone", () => {
    const { projects, samplingSite_name, samplingPurpose } = toCoreSample(
      RESEARCH_PROJECT_SAMPLE,
      FRONTEND_URL,
    ).production;

    expect({ projects, samplingSite_name, samplingPurpose }).toEqual({
      projects: RESEARCH_PROJECT_SAMPLE_RECORD.production.projects,
    });
  });
});
