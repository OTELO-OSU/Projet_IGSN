import type { Sample } from "@projet-igsn/domain/sample/sample";

import { expect, it } from "vitest";

import { toSubSampleDefaults } from "./to-sub-sample-defaults.ts";

const PARENT_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const GRANDPARENT_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3300";
const SECOND_PARENT_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3302";

const mineralClassification = {
  strunzId: "9.E",
  mindatId: 2815,
  abundance: "major" as const,
};

const parent: Sample = {
  id: PARENT_ID,
  name: "Basalte du Massif Central",
  localId: "MC-2026-007",
  localIdDescription: "Collection catalogue number",
  nature: "thin_section",
  type: "dredge",
  material: "rock_and_sediment.mineral",
  texture: null,
  metamorphicFacies: null,
  metamorphicFabric: null,
  collectionMethod: "coring.gravity_corer",
  collectionMethodDescription: "Cored at 40 m",
  specificName: "MC-2026-007",
  location: { position: { type: "point", longitude: 3, latitude: 45 } },
  description: {
    collectionDate: {
      precision: "day",
      start: "2026-01-01",
      end: "2026-01-01",
    },
  },
  condition: null,
  repository: { currentArchiveLaboratory: "UMR6112" },
  geologicalContextDescription: "Volcanic plateau",
  physiographicEnvironment: null,
  scientificContext: {
    provenanceStatus: "collection_specimen",
    collectionOrigin: "scientific_expedition",
  },
  syntheticDetails: null,
  age: null,
  relations: [
    {
      id: "3f2504e0-4f89-41d3-9a0c-0305e82c33b1",
      relationType: "is_cited_by",
      identifierType: "doi",
      identifier: "https://doi.org/10.1594/IEDA.100252",
      targetTitle: "Companion dataset",
      targetResourceType: null,
      relatedMetadataScheme: null,
      schemeURI: null,
      schemeType: null,
      description: null,
    },
  ],
  processSteps: [{ kind: "preparation", description: "Powdered" }],
  mineralClassifications: [mineralClassification],
  attachments: [
    {
      id: "3f2504e0-4f89-41d3-9a0c-0305e82c33cc",
      name: "data.csv",
      mediaType: "text/csv",
      title: null,
      targetResourceType: null,
      description: null,
    },
  ],
  security: { radioactivity: false, asbestosRich: false, chemicalRisk: false },
  existenceStatus: "exists",
  availabilityStatus: "available",
  publicationYear: 2026,
  resourceType: "physical_object",
  economicInterestElements: [],
  economicResourceTypePrecision: null,
  economicDepositName: null,
  economicDepositDescription: null,
  igsn: "01K072TVWVFK5A1RRZ5MY4PPK9",
  doiPrefix: "10.5072",
  internalNumber: null,
  owner: { name: "Curie", firstname: "Marie", orcid: null },
  manualGroups: [
    { id: "3f2504e0-4f89-41d3-9a0c-0305000000a1", name: "Basalt team" },
  ],
  parents: [
    {
      id: GRANDPARENT_ID,
      igsn: "01K072TVWVFK5A1RRZ5MY4PPK8",
      name: "Massif Central 2026",
      material: null,
    },
  ],
  children: [],
  series: null,
  hasSubSamples: false,
  institutionalOrganization: "02feahw73",
  institutionalOsu: null,
  institutionalLaboratory: null,
  status: "published",
  createdAt: new Date("2026-06-01T00:00:00.000Z"),
  synchronizationStatus: null,
  synchronizationError: null,
  updatedAt: new Date("2026-07-01T10:00:00.000Z"),
};

it("should inherit every block of the parent but its identity, its collections and its own parentage", () => {
  expect(toSubSampleDefaults([parent])).toEqual({
    parentIds: [PARENT_ID],
    relations: [],
    processSteps: [],
    mineralClassifications: [mineralClassification],
    attachments: [],
    manualGroupIds: [],
    type: "dredge",
    material: "rock_and_sediment.mineral",
    texture: null,
    metamorphicFacies: null,
    metamorphicFabric: null,
    collectionMethod: "coring.gravity_corer",
    collectionMethodDescription: "Cored at 40 m",
    specificName: "MC-2026-007",
    location: { position: { type: "point", longitude: 3, latitude: 45 } },
    description: {
      collectionDate: {
        precision: "day",
        start: "2026-01-01",
        end: "2026-01-01",
      },
    },
    condition: null,
    repository: { currentArchiveLaboratory: "UMR6112" },
    geologicalContextDescription: "Volcanic plateau",
    physiographicEnvironment: null,
    scientificContext: {
      provenanceStatus: "collection_specimen",
      collectionOrigin: "scientific_expedition",
    },
    syntheticDetails: null,
    age: null,
    security: {
      radioactivity: false,
      asbestosRich: false,
      chemicalRisk: false,
    },
    existenceStatus: "exists",
    availabilityStatus: "available",
    resourceType: "physical_object",
    economicInterestElements: [],
    economicResourceTypePrecision: null,
    economicDepositName: null,
    economicDepositDescription: null,
  });
});

const secondParent: Sample = {
  ...parent,
  id: SECOND_PARENT_ID,
  description: {
    collectionDate: {
      precision: "day",
      start: "2026-03-05",
      end: "2026-03-05",
    },
  },
};

it("should give a sub sample of two parents a synthetic material and the span of their collection dates", () => {
  expect(toSubSampleDefaults([parent, secondParent])).toEqual({
    material: "rock_and_sediment.synthetic_rock_mineral",
    parentIds: [PARENT_ID, SECOND_PARENT_ID],
    description: {
      collectionDate: {
        precision: "day",
        start: "2026-01-01",
        end: "2026-03-05",
      },
    },
  });
});
