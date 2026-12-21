import type { CoreContextCategory } from "../core/core-classification-schema.ts";
import type { CoreSample } from "../core/core-sample-schema.ts";
import type { DataCiteSample } from "./datacite-schema.ts";

import { englishSampleLabels as labels } from "../english-sample-labels.ts";
import {
  mineralClassificationText,
  toMindatUri,
} from "../mineral/mineral-hierarchy.ts";
import { materialText } from "./to-datacite-descriptions.ts";

type Subject = DataCiteSample["subjects"][number];

type Concept = { id: string; schemeName: string; schemeURI: string };

// Labelled in English, the language of the record, and coded with our id.
const codedSubject = (
  subject: string,
  { id, schemeName, schemeURI }: Concept,
): Subject => ({
  subject,
  subjectScheme: schemeName,
  schemeUri: schemeURI,
  classificationCode: id,
});

const freeTextSubject = ({ id, schemeName, schemeURI }: Concept): Subject => ({
  subject: id,
  subjectScheme: schemeName,
  schemeUri: schemeURI,
});

const contextSubject = (concept: CoreContextCategory): Subject => {
  switch (concept.schemeName) {
    case "otelo:material":
      return codedSubject(materialText(concept.id), concept);
    case "otelo:texture":
      return codedSubject(labels.textureLabel(concept.id), concept);
    case "otelo:metamorphic-facies":
      return codedSubject(labels.metamorphicFaciesLabel(concept.id), concept);
    case "otelo:metamorphic-fabric":
      return codedSubject(labels.metamorphicFabricLabel(concept.id), concept);
    case "otelo:physiographic-environment":
      return codedSubject(
        labels.physiographicEnvironmentLabel(concept.id),
        concept,
      );
    case "otelo:resource-type":
      return codedSubject(labels.resourceTypeLabel(concept.id), concept);
    case "otelo:geologicalContext":
      return freeTextSubject(concept);
    case "otelo:scientificContext":
      switch (concept.notation) {
        case "provenance-status":
          return codedSubject(
            labels.provenanceStatusLabel(concept.id),
            concept,
          );
        case "collection-origin":
          return codedSubject(
            labels.collectionOriginLabel(concept.id),
            concept,
          );
        case "collection-context-description":
          return freeTextSubject(concept);
      }
  }
};

export function toDataCiteSubjects(core: CoreSample): Subject[] {
  const { classification } = core;
  return [
    ...classification.contextCategories.map(contextSubject),
    ...classification.sampleObjectTypes.map((type) =>
      codedSubject(labels.typeLabel(type.id), type),
    ),
    codedSubject(
      labels.natureLabel(classification.natureOfSample.id),
      classification.natureOfSample,
    ),
    ...(core.extensions?.geology?.mineralogy ?? []).map(
      ({ id, mindatId, notation }) => ({
        subject: mineralClassificationText({ strunzId: id, mindatId }),
        subjectScheme: "Strunz-Mindat (2026)",
        schemeUri: "https://www.mindat.org",
        valueUri: mindatId == null ? undefined : toMindatUri(mindatId),
        classificationCode: notation ?? id,
      }),
    ),
  ];
}
