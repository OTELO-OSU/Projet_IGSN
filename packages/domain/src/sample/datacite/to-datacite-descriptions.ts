import type { CoreSample } from "../core/core-sample-schema.ts";
import type { DataCiteSample } from "./datacite-schema.ts";

import {
  CORE_SYNTHESIS_STEP,
  coreProcessStepKind,
} from "../core/core-production-schema.ts";
import { englishSampleLabels as labels } from "../english-sample-labels.ts";

type Description = DataCiteSample["descriptions"][number];

const INAPPLICABLE = "inapplicable";

// DataCite recommends "Material sample" when no finer sample type applies.
export const MATERIAL_SAMPLE = "Material sample";

const materialIdOf = (classification: CoreSample["classification"]) =>
  classification.contextCategories.find(
    ({ schemeName }) => schemeName === "otelo:material",
  )?.id;

// Leaves that only make sense under their parent ("Other", "Unknown"...).
const GENERIC_MATERIAL_LEAVES = new Set([
  "other",
  "unknown",
  "ungrouped",
  "main_group",
]);

// The material's own label, under its parent's when the leaf is generic:
// "Granite", but "Sediment > Unknown", never a bare "Unknown".
export const materialText = (path: string): string => {
  const segments = path.split(".");
  const leaf = labels.materialPathLabel(path);
  const parent = segments.slice(0, -1).join(".");
  return GENERIC_MATERIAL_LEAVES.has(segments.at(-1) ?? "") && parent !== ""
    ? `${labels.materialPathLabel(parent)} > ${leaf}`
    : leaf;
};

// The kind of object, from its sample type then its nature ("Core Half round,
// Hand sample"), each skipped when inapplicable.
export function toDataCiteResourceType(
  classification: CoreSample["classification"],
): string {
  const type = classification.sampleObjectTypes[0]?.id;
  const nature = classification.natureOfSample.id;
  const parts = [
    type == null || type === INAPPLICABLE ? null : labels.typeLabel(type),
    nature === INAPPLICABLE ? null : labels.natureLabel(nature),
  ].filter((part) => part != null);
  return parts.length === 0 ? MATERIAL_SAMPLE : parts.join(", ");
}

const periodText = (start: string, end: string | undefined) =>
  end == null || end === start ? `on ${start}` : `between ${start} and ${end}`;

// A sentence a reader can take in at a glance: what, of which material,
// where, when and within which programme, each part only when known.
const toAbstract = (core: CoreSample): string => {
  const { classification, production } = core;
  const material = materialIdOf(classification);
  const place =
    production.location?.placeNames?.[0] ??
    production.location?.locationDescription;
  const start = production.collection_date_start;
  const project = production.projects?.[0]?.name;
  const collected = [
    place == null ? null : `at ${place}`,
    start == null ? null : periodText(start, production.collection_date_end),
  ].filter((part) => part != null);
  return [
    `${toDataCiteResourceType(classification)}${
      material == null ? "" : ` of ${materialText(material)}`
    }`,
    collected.length === 0 ? null : `collected ${collected.join(" ")}`,
    project == null ? null : `within the ${project} programme`,
  ]
    .filter((part) => part != null)
    .join(", ")
    .concat(".");
};

const stepTypeText = (stepType: string) =>
  stepType === CORE_SYNTHESIS_STEP
    ? labels.stepTypeLabel(CORE_SYNTHESIS_STEP)
    : labels.processStepKindLabel(coreProcessStepKind.fromCore(stepType));

// How the sample came to be: its collection, then each step that produced it.
const toMethods = (production: CoreSample["production"]): string[] => {
  const method = production.collectionMethod;
  const collection = [
    method == null
      ? null
      : `Collection method: ${labels.collectionMethodLabel(method.id)}.`,
    production.collectionMethodDescription,
  ].filter((part) => part != null);
  const steps = (production.processSteps ?? []).map((step) =>
    [
      `${stepTypeText(step.stepType)}${
        step.timestampStart == null
          ? ""
          : ` ${periodText(step.timestampStart, step.timestampEnd)}`
      }.`,
      step.description,
    ]
      .filter((part) => part != null)
      .join(" "),
  );
  return [...(collection.length === 0 ? [] : [collection.join(" ")]), ...steps];
};

export function toDataCiteDescriptions(core: CoreSample): Description[] {
  const methods = toMethods(core.production);
  const physical = core.physicalDescription?.openPhysicalDescription;
  return [
    { description: toAbstract(core), descriptionType: "Abstract" },
    ...(methods.length === 0
      ? []
      : [
          {
            description: methods.join("\n"),
            descriptionType: "Methods" as const,
          },
        ]),
    ...(physical == null
      ? []
      : [{ description: physical, descriptionType: "Other" as const }]),
  ];
}
