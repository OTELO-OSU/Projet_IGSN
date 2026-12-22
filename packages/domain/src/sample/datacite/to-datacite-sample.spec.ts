import { describe, expect, it } from "vitest";

import { findLaboratory } from "../../institutional-group/find-laboratory.ts";
import { findOsu } from "../../institutional-group/find-osu.ts";
import {
  laboratoryLabel,
  organizationLabel,
  osuLabel,
} from "../../institutional-group/label.ts";
import { core, corePaths } from "../core/core-paths-fixture.ts";
import {
  COLLECTION_SPECIMEN,
  RESEARCH_PROJECT_SAMPLE,
  LINE_SAMPLE,
  SYNTHETIC_SAMPLE,
} from "../core/core-sample-fixture.ts";
import {
  DATELESS_COLLECTION_SPECIMEN,
  MINERAL_RESOURCE_SAMPLE,
  TEAM_SAMPLE,
} from "../core/core-sample-variant-fixture.ts";
import { RNSR_SCHEME_URI } from "./datacite-schema.ts";
import { toDataCiteSample } from "./to-datacite-sample.ts";

const PROJECTED_CORE_PATHS = [
  "record.recordId",
  "record.metadataLanguage",
  "record.lifecycleEvents",
  "identification.sampleIdentifier",
  "identification.doi",
  "identification.landingPage",
  "identification.titles",
  "classification.natureOfSample",
  "classification.sampleObjectTypes",
  "classification.contextCategories",
  "responsibility.agent",
  "responsibility.roles",
  "extensions.experiment",
  "extensions.geology",
  "publication.publisher",
  "publication.publicationYear",
  "production.collection_date_start",
  "production.collection_date_end",
  "production.collectionMethod",
  "production.collectionMethodDescription",
  "production.processSteps",
  "production.projects",
  "production.location",
  "physicalDescription.openPhysicalDescription",
  "physicalDescription.dimensions",
  "physicalDescription.mass",
  "physicalDescription.volume",
  "relations.relationType",
  "relations.targetIdentifier",
  "relations.targetResourceType",
  "rightsAndAccess.rightsURIs",
  "rightsAndAccess.sensitiveLocation",
  "curation.currentRepository",
];

const DROPPED_CORE_PATHS = [
  "schemaVersion",
  "record.createdAt",
  "record.updatedAt",
  "record.metadataVersion",
  "identification.localName",
  "classification.materialCategories",
  "production.collectionDatePrecision",
  "production.collectionDateTimeZone",
  "production.samplingPurpose",
  "production.samplingSite_name",
  "physicalDescription.orientation",
  "relations.targetURI",
  "relations.targetTitles",
  "relations.relatedMetadataScheme",
  "relations.schemeURI",
  "relations.schemeType",
  "relations.description",
  "curation.existenceStatus",
  "curation.availabilityStatus",
  "curation.sampleCondition",
  "rightsAndAccess.metadataVisibility",
  "manualGroups.id",
  "manualGroups.name",
  "extensions.safety",
  "extensions.fieldwork",
];

const ORGANIZATION_NAME = organizationLabel("02feahw73");

const ORGANIZATION_AFFILIATION = {
  name: ORGANIZATION_NAME,
  affiliationIdentifier: "https://ror.org/02feahw73",
  affiliationIdentifierScheme: "ROR",
  schemeUri: "https://ror.org",
};

const PUBLISHER = {
  name: "OTELo",
  publisherIdentifier: "https://ror.org/02cyw3861",
  publisherIdentifierScheme: "ROR",
  schemeUri: "https://ror.org",
};

const IN2P3_NAME = organizationLabel("03fd77x13");

const INC_NAME = organizationLabel("02cte4b68");

const RIGHTS_LIST = [
  {
    rights: "Creative Commons Attribution 4.0 International",
    rightsUri: "https://creativecommons.org/licenses/by/4.0/",
    rightsIdentifier: "CC-BY-4.0",
    rightsIdentifierScheme: "SPDX",
  },
];

const rnsrNameIdentifier = (id: string | undefined) => ({
  nameIdentifier: id,
  nameIdentifierScheme: "RNSR",
  schemeUri: RNSR_SCHEME_URI,
});

const osuAffiliation = (code: string) => ({
  name: osuLabel(code),
  affiliationIdentifier: findOsu(code)?.id,
  affiliationIdentifierScheme: "RNSR",
  schemeUri: RNSR_SCHEME_URI,
});

const laboratoryAffiliation = (code: string) => ({
  name: laboratoryLabel(code),
  affiliationIdentifier: findLaboratory(code)?.id,
  affiliationIdentifierScheme: "RNSR",
  schemeUri: RNSR_SCHEME_URI,
});

const ARCHIVE_CONTRIBUTORS = [
  {
    name: osuLabel("OASU"),
    nameType: "Organizational",
    nameIdentifiers: [rnsrNameIdentifier(findOsu("OASU")?.id)],
    contributorType: "HostingInstitution",
  },
  {
    name: laboratoryLabel("UMR5805"),
    nameType: "Organizational",
    nameIdentifiers: [rnsrNameIdentifier(findLaboratory("UMR5805")?.id)],
    contributorType: "HostingInstitution",
  },
  {
    name: "Curie, Pierre",
    givenName: "Pierre",
    familyName: "Curie",
    nameType: "Personal",
    contributorType: "ContactPerson",
  },
];

const SCHEMA_VERSION = "http://datacite.org/schema/kernel-4";

describe("a Core record mapped to DataCite", () => {
  it("should contribute one agent per additional scientific role, under its DataCite contributor type", () => {
    expect(
      toDataCiteSample(core(TEAM_SAMPLE)).contributors?.map(
        ({ name, contributorType }) => ({ name, contributorType }),
      ),
    ).toEqual([
      { name: IN2P3_NAME, contributorType: "RightsHolder" },
      { name: INC_NAME, contributorType: "RightsHolder" },
      { name: "Lehmann, Inge", contributorType: "DataCollector" },
      { name: "Wegener, Alfred", contributorType: "ProjectLeader" },
      { name: ORGANIZATION_NAME, contributorType: "Sponsor" },
      { name: "Lovelace, Ada", contributorType: "Researcher" },
      { name: "Hopper, Grace", contributorType: "ProjectMember" },
      { name: "Noether, Emmy", contributorType: "Researcher" },
      { name: "Johnson, Katherine", contributorType: "DataManager" },
      { name: "Meitner, Lise", contributorType: "ProjectManager" },
      ...ARCHIVE_CONTRIBUTORS.map(({ name, contributorType }) => ({
        name,
        contributorType,
      })),
    ]);
  });

  it("should project a research project sample onto its DataCite record", () => {
    expect(toDataCiteSample(core(RESEARCH_PROJECT_SAMPLE))).toEqual({
      doi: "10.5072/ABCDEFGHJKMNPQRSTVWXYZ0123",
      url: "https://igsn.example.org/samples/ABCDEFGHJKMNPQRSTVWXYZ0123",
      titles: [{ title: "Granite outcrop block" }],
      creators: [
        {
          name: "Curie, Marie",
          givenName: "Marie",
          familyName: "Curie",
          nameType: "Personal",
          affiliation: [
            ORGANIZATION_AFFILIATION,
            osuAffiliation("OMP"),
            laboratoryAffiliation("UMR3589"),
          ],
        },
      ],
      contributors: [
        {
          name: IN2P3_NAME,
          nameType: "Organizational",
          nameIdentifiers: [
            {
              nameIdentifier: "https://ror.org/03fd77x13",
              nameIdentifierScheme: "ROR",
              schemeUri: "https://ror.org",
            },
          ],
          contributorType: "RightsHolder",
        },
        {
          name: INC_NAME,
          nameType: "Organizational",
          nameIdentifiers: [
            {
              nameIdentifier: "https://ror.org/02cte4b68",
              nameIdentifierScheme: "ROR",
              schemeUri: "https://ror.org",
            },
          ],
          contributorType: "RightsHolder",
        },
        {
          name: "Lehmann, Inge",
          givenName: "Inge",
          familyName: "Lehmann",
          nameType: "Personal",
          contributorType: "DataCollector",
        },
        {
          name: "Wegener, Alfred",
          givenName: "Alfred",
          familyName: "Wegener",
          nameType: "Personal",
          contributorType: "ProjectLeader",
        },
        {
          name: ORGANIZATION_NAME,
          nameType: "Organizational",
          nameIdentifiers: [
            {
              nameIdentifier: "https://ror.org/02feahw73",
              nameIdentifierScheme: "ROR",
              schemeUri: "https://ror.org",
            },
          ],
          contributorType: "Sponsor",
        },
        ...ARCHIVE_CONTRIBUTORS,
      ],
      publisher: PUBLISHER,
      publicationYear: 2024,
      types: {
        resourceType: "Core Section, Hand sample",
        resourceTypeGeneral: "PhysicalObject",
      },
      subjects: [
        {
          subject: "Granite",
          subjectScheme: "otelo:material",
          schemeUri: "urn:otelo:vocabulary:material",
          classificationCode:
            "rock_and_sediment.rock.igneous.plutonic.felsic.granite",
        },
        {
          subject: "Phaneritic",
          subjectScheme: "otelo:texture",
          schemeUri: "urn:otelo:vocabulary:texture",
          classificationCode: "phaneritic",
        },
        {
          subject: "Badlands",
          subjectScheme: "otelo:physiographic-environment",
          schemeUri: "urn:otelo:vocabulary:physiographic-environment",
          classificationCode: "continental.badlands",
        },
        {
          subject: "Uranium deposits type",
          subjectScheme: "otelo:resource-type",
          schemeUri: "urn:otelo:vocabulary:resource-type",
          classificationCode: "mineral_and_ore.uranium",
        },
        {
          subject: "Hercynian basement",
          subjectScheme: "otelo:geologicalContext",
          schemeUri: "urn:otelo:vocabulary:geologicalContext",
        },
        {
          subject: "Research project sample",
          subjectScheme: "otelo:scientificContext",
          schemeUri: "urn:otelo:vocabulary:scientificContext",
          classificationCode: "research_project_sample",
        },
        {
          subject: "Core Section",
          subjectScheme: "otelo:sample-type",
          schemeUri: "urn:otelo:vocabulary:sample-type",
          classificationCode: "core.section",
        },
        {
          subject: "Hand sample",
          subjectScheme: "otelo:nature-of-sample",
          schemeUri: "urn:otelo:vocabulary:nature-of-sample",
          classificationCode: "hand_sample",
        },
      ],
      dates: [
        { date: "2024-06-02T10:00:00.000Z", dateType: "Created" },
        { date: "2024-06-03T10:00:00.000Z", dateType: "Available" },
        { date: "2024-06-04T10:00:00.000Z", dateType: "Updated" },
        {
          date: "2024-06-01T08:30+02:00/2024-06-01T11:00+02:00",
          dateType: "Collected",
        },
      ],
      language: "en",
      alternateIdentifiers: [
        {
          alternateIdentifier: "urn:uuid:11111111-1111-4111-8111-111111111111",
          alternateIdentifierType: "UUID",
        },
        {
          alternateIdentifier: "NCY-2024-017",
          alternateIdentifierType: "Local identifier",
        },
      ],
      relatedIdentifiers: [
        {
          relatedIdentifier: "10.1234/granites-of-lorraine",
          relatedIdentifierType: "DOI",
          relationType: "IsCitedBy",
          resourceTypeGeneral: "JournalArticle",
        },
        {
          relatedIdentifier: "0123456789ABCDEFGHJKMNPQRS",
          relatedIdentifierType: "DOI",
          relationType: "IsDerivedFrom",
          resourceTypeGeneral: "PhysicalObject",
        },
      ],
      sizes: [
        "2.4 kg",
        "350 mL",
        "length 12 cm",
        "width 8 cm",
        "thickness 4 cm",
      ],
      rightsList: RIGHTS_LIST,
      geoLocations: [
        {
          geoLocationPlace: "Nancy quarry",
          geoLocationPoint: { pointLongitude: 6.18, pointLatitude: 48.69 },
        },
      ],
      fundingReferences: [
        {
          funderName: ORGANIZATION_NAME,
          funderIdentifier: "https://ror.org/02feahw73",
          funderIdentifierType: "ROR",
          awardTitle: "GEOLOR",
        },
      ],
      descriptions: [
        {
          description:
            "Core Section, Hand sample of Granite, collected at Nancy quarry between 2024-06-01T08:30 and 2024-06-01T11:00, within the GEOLOR programme.",
          descriptionType: "Abstract",
        },
        {
          description:
            "Collection method: BoxCorer. Box corer on the port side",
          descriptionType: "Methods",
        },
        {
          description: "Coarse grained and slightly weathered",
          descriptionType: "Other",
        },
      ],
      schemaVersion: SCHEMA_VERSION,
    });
  });

  it("should project a synthetic sample onto its DataCite record", () => {
    expect(toDataCiteSample(core(SYNTHETIC_SAMPLE))).toEqual({
      doi: "CNRS1234567890",
      url: "https://igsn.example.org/samples/CNRS1234567890",
      titles: [{ title: "Synthetic basaltic glass" }],
      creators: [
        {
          name: "Franklin, Rosalind",
          givenName: "Rosalind",
          familyName: "Franklin",
          nameType: "Personal",
          affiliation: [
            ORGANIZATION_AFFILIATION,
            laboratoryAffiliation("UMR3589"),
          ],
        },
      ],
      contributors: [
        {
          name: "Franklin, Rosalind",
          givenName: "Rosalind",
          familyName: "Franklin",
          nameType: "Personal",
          contributorType: "DataCollector",
        },
        {
          name: "Franklin, Rosalind",
          givenName: "Rosalind",
          familyName: "Franklin",
          nameType: "Personal",
          affiliation: [ORGANIZATION_AFFILIATION],
          contributorType: "Researcher",
        },
      ],
      publisher: PUBLISHER,
      publicationYear: 2025,
      types: {
        resourceType: "Individual sample, Multiple sample",
        resourceTypeGeneral: "PhysicalObject",
      },
      subjects: [
        {
          subject: "Synthetic rock / mineral",
          subjectScheme: "otelo:material",
          schemeUri: "urn:otelo:vocabulary:material",
          classificationCode: "rock_and_sediment.synthetic_rock_mineral",
        },
        {
          subject: "Research project sample",
          subjectScheme: "otelo:scientificContext",
          schemeUri: "urn:otelo:vocabulary:scientificContext",
          classificationCode: "research_project_sample",
        },
        {
          subject: "Individual sample",
          subjectScheme: "otelo:sample-type",
          schemeUri: "urn:otelo:vocabulary:sample-type",
          classificationCode: "individual_sample",
        },
        {
          subject: "Multiple sample",
          subjectScheme: "otelo:nature-of-sample",
          schemeUri: "urn:otelo:vocabulary:nature-of-sample",
          classificationCode: "multiple_sample",
        },
      ],
      dates: [
        { date: "2025-01-20T08:00:00.000Z", dateType: "Created" },
        { date: "2025-01-21T08:00:00.000Z", dateType: "Available" },
        { date: "2025-01-22T08:00:00.000Z", dateType: "Updated" },
        { date: "2025-01-12", dateType: "Collected" },
      ],
      language: "en",
      alternateIdentifiers: [
        {
          alternateIdentifier: "urn:uuid:77777777-7777-4777-8777-777777777777",
          alternateIdentifierType: "UUID",
        },
      ],
      relatedIdentifiers: [
        {
          relatedIdentifier: "10273/CNRS1234567890",
          relatedIdentifierType: "IGSN",
          relationType: "IsIdenticalTo",
          resourceTypeGeneral: "PhysicalObject",
        },
      ],
      sizes: [],
      rightsList: RIGHTS_LIST,
      geoLocations: [],
      fundingReferences: [],
      descriptions: [
        {
          description:
            "Individual sample, Multiple sample of Synthetic rock / mineral, collected on 2025-01-12.",
          descriptionType: "Abstract",
        },
        {
          description:
            "Synthesis between 2025-01-10 and 2025-01-12. Piston cylinder run held at 2 GPa",
          descriptionType: "Methods",
        },
      ],
      schemaVersion: SCHEMA_VERSION,
    });
  });
});

describe("the Strunz-Mindat subjects of a DataCite record", () => {
  it("should carry one subject per mineral classification, naming a mineral by its Mindat entry", () => {
    expect(
      toDataCiteSample(core(MINERAL_RESOURCE_SAMPLE)).subjects.filter(
        ({ subjectScheme }) => subjectScheme === "Strunz-Mindat (2026)",
      ),
    ).toEqual([
      {
        subject: "9",
        subjectScheme: "Strunz-Mindat (2026)",
        schemeUri: "https://www.mindat.org",
        classificationCode: "9",
      },
      {
        subject: "2.B-E",
        subjectScheme: "Strunz-Mindat (2026)",
        schemeUri: "https://www.mindat.org",
        classificationCode: "2.B-E",
      },
      {
        subject: "Muscovite",
        subjectScheme: "Strunz-Mindat (2026)",
        schemeUri: "https://www.mindat.org",
        valueUri: "https://www.mindat.org/min-2815.html",
        classificationCode: "9.E.161",
      },
    ]);
  });
});

describe("the Collected date of a DataCite record", () => {
  it.each([
    {
      name: "a one-off collection",
      sample: SYNTHETIC_SAMPLE,
      date: "2025-01-12",
    },
    {
      name: "a collection spread over time",
      sample: RESEARCH_PROJECT_SAMPLE,
      date: "2024-06-01T08:30+02:00/2024-06-01T11:00+02:00",
    },
  ])("should carry the start alone for $name", ({ sample, date }) => {
    expect(toDataCiteSample(core(sample)).dates).toContainEqual({
      date,
      dateType: "Collected",
    });
  });

  it.each([
    { timeZone: "Europe/Paris", date: "2024-01-15T09:00+01:00" },
    { timeZone: "Pacific/Tahiti", date: "2024-01-15T09:00-10:00" },
    { timeZone: "UTC", date: "2024-01-15T09:00+00:00" },
  ])(
    "should write an hour-precision date with the offset $timeZone had on that day",
    ({ timeZone, date }) => {
      expect(
        toDataCiteSample(
          core({
            ...RESEARCH_PROJECT_SAMPLE,
            description: {
              ...RESEARCH_PROJECT_SAMPLE.description!,
              collectionDate: {
                precision: "hour",
                start: "2024-01-15T09:00",
                end: "2024-01-15T09:00",
                timeZone,
              },
            },
          }),
        ).dates,
      ).toContainEqual({ date, dateType: "Collected" });
    },
  );

  it("should carry no Collected date when the sample has no collection date", () => {
    expect(
      toDataCiteSample(core(DATELESS_COLLECTION_SPECIMEN)).dates,
    ).not.toContainEqual(expect.objectContaining({ dateType: "Collected" }));
  });
});

describe("the geolocation of a DataCite record", () => {
  it.each([
    {
      name: "a point",
      sample: RESEARCH_PROJECT_SAMPLE,
      geoLocation: {
        geoLocationPlace: "Nancy quarry",
        geoLocationPoint: { pointLongitude: 6.18, pointLatitude: 48.69 },
      },
    },
    {
      name: "an area",
      sample: COLLECTION_SPECIMEN,
      geoLocation: {
        geoLocationPlace: "Mid Atlantic ridge",
        geoLocationBox: {
          westBoundLongitude: -20,
          eastBoundLongitude: -10,
          southBoundLatitude: 30,
          northBoundLatitude: 40,
        },
      },
    },
    {
      name: "a track",
      sample: LINE_SAMPLE,
      geoLocation: {
        geoLocationPlace: "Mid Atlantic ridge",
        geoLocationBox: {
          westBoundLongitude: -20,
          eastBoundLongitude: -10,
          southBoundLatitude: 30,
          northBoundLatitude: 40,
        },
      },
    },
  ])("should carry $name collected over", ({ sample, geoLocation }) => {
    expect(toDataCiteSample(core(sample)).geoLocations).toEqual([geoLocation]);
  });

  it("should keep the west beyond the east for a track crossing the antimeridian", () => {
    expect(
      toDataCiteSample(
        core({
          ...LINE_SAMPLE,
          location: {
            ...LINE_SAMPLE.location,
            position: {
              type: "line",
              startLongitude: 170,
              startLatitude: 30,
              endLongitude: -170,
              endLatitude: 40,
            },
          },
        }),
      ).geoLocations[0]?.geoLocationBox,
    ).toEqual({
      westBoundLongitude: 170,
      eastBoundLongitude: -170,
      southBoundLatitude: 30,
      northBoundLatitude: 40,
    });
  });

  it("should carry no geolocation when the location names no place and no coordinates", () => {
    expect(
      toDataCiteSample(
        core({
          ...RESEARCH_PROJECT_SAMPLE,
          location: { region: { kind: "country", country: "FR" } },
        }),
      ).geoLocations,
    ).toEqual([]);
  });

  it("should keep the place alone when the location is sensitive", () => {
    const sensitive = core(RESEARCH_PROJECT_SAMPLE);

    expect(
      toDataCiteSample({
        ...sensitive,
        rightsAndAccess: {
          ...sensitive.rightsAndAccess,
          sensitiveLocation: true,
        },
      }).geoLocations,
    ).toEqual([{ geoLocationPlace: "Nancy quarry" }]);
  });
});

describe("the related identifiers of a DataCite record", () => {
  it.each(["field_notebook", "sampling_management_plan"] as const)(
    "should type a %s relation as Other, outside the DataCite vocabulary",
    (targetResourceType) => {
      expect(
        toDataCiteSample(
          core({
            ...RESEARCH_PROJECT_SAMPLE,
            relations: RESEARCH_PROJECT_SAMPLE.relations.map((relation) => ({
              ...relation,
              targetResourceType,
            })),
          }),
        ).relatedIdentifiers[0]?.resourceTypeGeneral,
      ).toBe("Other");
    },
  );

  it("should carry the metadata scheme a HasMetadata relation names", () => {
    expect(
      toDataCiteSample(
        core({
          ...RESEARCH_PROJECT_SAMPLE,
          relations: [
            {
              ...RESEARCH_PROJECT_SAMPLE.relations[0]!,
              relationType: "has_metadata",
              identifierType: "url",
              identifier: "https://example.org/granite-block.xml",
              targetResourceType: "dataset",
              relatedMetadataScheme: "DDI-L",
              schemeURI: "https://example.org/ddi-lifecycle.xsd",
              schemeType: "XSD",
            },
          ],
        }),
      ).relatedIdentifiers[0],
    ).toEqual({
      relatedIdentifier: "https://example.org/granite-block.xml",
      relatedIdentifierType: "URL",
      relationType: "HasMetadata",
      resourceTypeGeneral: "Dataset",
      relatedMetadataScheme: "DDI-L",
      schemeUri: "https://example.org/ddi-lifecycle.xsd",
      schemeType: "XSD",
    });
  });

  it.each([
    ["other", "Thin section photographed for the cover"],
    ["is_cited_by", undefined],
  ] as const)(
    "should say what a %s relation is from its description on an Other relation alone",
    (relationType, relationTypeInformation) => {
      expect(
        toDataCiteSample(
          core({
            ...RESEARCH_PROJECT_SAMPLE,
            relations: RESEARCH_PROJECT_SAMPLE.relations.map((relation) => ({
              ...relation,
              relationType,
              description: "Thin section photographed for the cover",
            })),
          }),
        ).relatedIdentifiers[0]?.relationTypeInformation,
      ).toBe(relationTypeInformation);
    },
  );

  it("should list each child sample as IsSourceOf after the sample's own relations, by its DOI", () => {
    // Arrange
    const children = [
      {
        igsn: "ABCDEFGHJKMNPQRS0123456789",
        doi: "10.5072/ABCDEFGHJKMNPQRS0123456789",
      },
      { igsn: "CNRS1234567890", doi: null },
    ];
    // Act
    const { relatedIdentifiers } = toDataCiteSample(
      core(RESEARCH_PROJECT_SAMPLE),
      children,
    );
    // Assert
    expect(relatedIdentifiers).toEqual([
      ...toDataCiteSample(core(RESEARCH_PROJECT_SAMPLE)).relatedIdentifiers,
      {
        relatedIdentifier: "10.5072/ABCDEFGHJKMNPQRS0123456789",
        relatedIdentifierType: "DOI",
        relationType: "IsSourceOf",
        resourceTypeGeneral: "PhysicalObject",
      },
      {
        relatedIdentifier: "CNRS1234567890",
        relatedIdentifierType: "IGSN",
        relationType: "IsSourceOf",
        resourceTypeGeneral: "PhysicalObject",
      },
    ]);
  });

  it("should name a parent of this registry by the DOI it was registered under, never by its bare IGSN", () => {
    // Arrange
    const registryDois = new Map([
      ["0123456789ABCDEFGHJKMNPQRS", "10.82249/0123456789ABCDEFGHJKMNPQRS"],
    ]);
    // Act
    const { relatedIdentifiers } = toDataCiteSample(
      core(RESEARCH_PROJECT_SAMPLE),
      [],
      registryDois,
    );
    // Assert
    expect(relatedIdentifiers).toContainEqual({
      relatedIdentifier: "10.82249/0123456789ABCDEFGHJKMNPQRS",
      relatedIdentifierType: "DOI",
      relationType: "IsDerivedFrom",
      resourceTypeGeneral: "PhysicalObject",
    });
  });

  it("should name a legacy parent registered at DataCite by its DOI rather than its handle-era IGSN", () => {
    const record = core(RESEARCH_PROJECT_SAMPLE);
    const relations = (record.relations ?? []).map((relation) =>
      relation.relationType === "IsDerivedFrom"
        ? {
            ...relation,
            targetIdentifier: {
              value: "TOAE0000000344",
              identifierType: "IGSN" as const,
            },
          }
        : relation,
    );

    expect(
      toDataCiteSample(
        { ...record, relations },
        [],
        new Map([["TOAE0000000344", "10.57977/TOAE0000000344"]]),
      ).relatedIdentifiers,
    ).toContainEqual({
      relatedIdentifier: "10.57977/TOAE0000000344",
      relatedIdentifierType: "DOI",
      relationType: "IsDerivedFrom",
      resourceTypeGeneral: "PhysicalObject",
    });
  });

  it.each([
    "https://doi.org/10.1234/granites-of-lorraine",
    "http://dx.doi.org/10.1234/granites-of-lorraine",
    "doi:10.1234/granites-of-lorraine",
  ])("should send the DOI written %s as its bare name", (value) => {
    const record = core(RESEARCH_PROJECT_SAMPLE);
    const relations = (record.relations ?? []).map((relation) =>
      relation.relationType === "IsCitedBy"
        ? {
            ...relation,
            targetIdentifier: { value, identifierType: "DOI" as const },
          }
        : relation,
    );

    expect(
      toDataCiteSample({ ...record, relations }).relatedIdentifiers[0]
        ?.relatedIdentifier,
    ).toBe("10.1234/granites-of-lorraine");
  });
});

describe("the creators of a DataCite record", () => {
  const withoutRoles = (...roles: string[]) => {
    const record = core(RESEARCH_PROJECT_SAMPLE);
    return {
      ...record,
      responsibility: record.responsibility.filter(
        ({ roles: [role] }) => role == null || !roles.includes(role),
      ),
    };
  };

  it("should identify the declaring user by the ORCID of their account", () => {
    expect(
      toDataCiteSample(
        core({
          ...RESEARCH_PROJECT_SAMPLE,
          owner: {
            firstname: "Marie",
            name: "Curie",
            orcid: "0000-0002-1825-0097",
          },
        }),
      ).creators[0]?.nameIdentifiers,
    ).toEqual([
      {
        nameIdentifier: "https://orcid.org/0000-0002-1825-0097",
        nameIdentifierScheme: "ORCID",
        schemeUri: "https://orcid.org",
      },
    ]);
  });

  it("should name an OSU once when its laboratory shares its name", () => {
    expect(
      toDataCiteSample(
        core({
          ...RESEARCH_PROJECT_SAMPLE,
          institutionalOsu: "PYTHEAS",
          institutionalLaboratory: "UAR3470",
        }),
      ).creators[0]?.affiliation,
    ).toEqual([ORGANIZATION_AFFILIATION, osuAffiliation("PYTHEAS")]);
  });

  it("should credit the collector when the Core names no Creator", () => {
    expect(
      toDataCiteSample(withoutRoles("Creator")).creators.map(
        ({ name }) => name,
      ),
    ).toEqual(["Lehmann, Inge"]);
  });

  it("should credit the registrant organization when the Core names neither a Creator nor a collector", () => {
    expect(
      toDataCiteSample(withoutRoles("Creator", "Collector")).creators,
    ).toEqual([
      {
        name: "OTELo",
        nameType: "Organizational",
        nameIdentifiers: [
          {
            nameIdentifier: "https://ror.org/02cyw3861",
            nameIdentifierScheme: "ROR",
            schemeUri: "https://ror.org",
          },
        ],
      },
    ]);
  });
});

describe("the resource type and descriptions of a DataCite record", () => {
  it("should fall back on Material sample when neither the sample type nor the nature applies", () => {
    const record = core(RESEARCH_PROJECT_SAMPLE);

    expect(
      toDataCiteSample({
        ...record,
        classification: {
          ...record.classification,
          natureOfSample: {
            ...record.classification.natureOfSample,
            id: "inapplicable",
          },
          sampleObjectTypes: record.classification.sampleObjectTypes.map(
            (type) => ({ ...type, id: "inapplicable" }),
          ),
        },
      }).types.resourceType,
    ).toBe("Material sample");
  });

  it("should label a collection specimen's provenance and origin in English and keep its collection context as written", () => {
    expect(
      toDataCiteSample(core(COLLECTION_SPECIMEN)).subjects.filter(
        ({ subjectScheme }) => subjectScheme === "otelo:scientificContext",
      ),
    ).toEqual([
      {
        subject: "Collection specimen",
        subjectScheme: "otelo:scientificContext",
        schemeUri: "urn:otelo:vocabulary:scientificContext",
        classificationCode: "collection_specimen",
      },
      {
        subject: "Purchase",
        subjectScheme: "otelo:scientificContext",
        schemeUri: "urn:otelo:vocabulary:scientificContext",
        classificationCode: "purchase",
      },
      {
        subject: "Bought from a private collection",
        subjectScheme: "otelo:scientificContext",
        schemeUri: "urn:otelo:vocabulary:scientificContext",
      },
    ]);
  });

  it("should keep a free-text geological context whole, its dots included", () => {
    expect(
      toDataCiteSample(
        core({
          ...RESEARCH_PROJECT_SAMPLE,
          geologicalContextDescription: "Hercynian basement. Upper unit",
        }),
      ).subjects,
    ).toContainEqual({
      subject: "Hercynian basement. Upper unit",
      subjectScheme: "otelo:geologicalContext",
      schemeUri: "urn:otelo:vocabulary:geologicalContext",
    });
  });

  it("should always carry an Abstract, from the object and material alone when nothing else is known", () => {
    const record = core(RESEARCH_PROJECT_SAMPLE);

    expect(
      toDataCiteSample({
        ...record,
        production: { processSteps: undefined },
      }).descriptions,
    ).toContainEqual({
      description: "Core Section, Hand sample of Granite.",
      descriptionType: "Abstract",
    });
  });
});

describe("the archive of a DataCite record", () => {
  const archiveContributors = (
    repository: Partial<(typeof RESEARCH_PROJECT_SAMPLE)["repository"]>,
  ) =>
    toDataCiteSample(
      core({
        ...RESEARCH_PROJECT_SAMPLE,
        repository: { ...RESEARCH_PROJECT_SAMPLE.repository, ...repository },
      }),
    )
      .contributors.filter(({ contributorType }) =>
        ["HostingInstitution", "ContactPerson"].includes(contributorType),
      )
      .map(({ name, contributorType }) => ({ name, contributorType }));

  it.each([
    {
      rule: "the archive OSU alone when no laboratory is given",
      repository: {
        currentArchiveLaboratory: null,
        currentArchiveContactFirstname: null,
        currentArchiveContactLastname: null,
      },
      expected: [
        { name: osuLabel("OASU"), contributorType: "HostingInstitution" },
      ],
    },
    {
      rule: "an OSU once when its archive laboratory shares its name",
      repository: {
        currentArchiveOsu: "PYTHEAS",
        currentArchiveLaboratory: "UAR3470",
        currentArchiveContactFirstname: null,
        currentArchiveContactLastname: null,
      },
      expected: [
        {
          name: "Institut Pythéas (PYTHEAS)",
          contributorType: "HostingInstitution",
        },
      ],
    },
    {
      rule: "the archive contact by the one name given",
      repository: {
        currentArchiveOsu: null,
        currentArchiveLaboratory: null,
        currentArchiveContactFirstname: null,
      },
      expected: [{ name: "Curie", contributorType: "ContactPerson" }],
    },
    {
      rule: "no archive contributor when the sample names no archive",
      repository: {
        currentArchiveOsu: null,
        currentArchiveLaboratory: null,
        currentArchiveContactFirstname: null,
        currentArchiveContactLastname: null,
      },
      expected: [],
    },
  ])("should credit $rule", ({ repository, expected }) => {
    expect(archiveContributors(repository)).toEqual(expected);
  });
});

describe("the registry identifier of an archive", () => {
  const archiveIdentifiers = (osu: string | null, laboratory: string | null) =>
    toDataCiteSample(
      core({
        ...RESEARCH_PROJECT_SAMPLE,
        repository: {
          ...RESEARCH_PROJECT_SAMPLE.repository,
          currentArchiveOsu: osu,
          currentArchiveLaboratory: laboratory,
        },
      }),
    )
      .contributors.filter(
        ({ contributorType }) => contributorType === "HostingInstitution",
      )
      .map(({ nameIdentifiers }) => nameIdentifiers);

  it.each([
    {
      rule: "the RNSR number our catalog keys an OSU by",
      osu: "OMP",
      laboratory: null,
      expected: [[rnsrNameIdentifier("200719584L")]],
    },
    {
      rule: "the RNSR number of a laboratory named by a former code",
      osu: null,
      laboratory: "UAR 2050",
      expected: [[rnsrNameIdentifier("202524628R")]],
    },
    {
      rule: "no identifier for a structure RNSR does not list",
      osu: "OSU-Externe",
      laboratory: "UMR6554-CAEN",
      expected: [undefined, undefined],
    },
  ])("should send $rule", ({ osu, laboratory, expected }) => {
    expect(archiveIdentifiers(osu, laboratory)).toEqual(expected);
  });
});

describe("the Core coverage of the DataCite mapping", () => {
  it("should hold every Core field as projected or deliberately dropped", () => {
    expect(corePaths().toSorted()).toEqual(
      [...PROJECTED_CORE_PATHS, ...DROPPED_CORE_PATHS].toSorted(),
    );
  });
});
