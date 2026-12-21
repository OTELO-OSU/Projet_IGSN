import type { z } from "zod";

import type { Igsn } from "../../igsn/model.ts";
import type { createSampleSchema } from "../sample.ts";
import type { CoreSampleBody } from "./core-sample-schema.ts";

import {
  coreAvailabilityStatus,
  coreExistenceStatus,
} from "./core-curation-schema.ts";
import { orNull } from "./core-optional.ts";
import {
  childIgsnOf,
  isLegacyHandleRelation,
  parentIgsnOf,
  seriesIgsnOf,
} from "./core-relation-schema.ts";
import { localIdTitleOf, mainTitleOf } from "./core-sample-schema.ts";
import { contextCategoryFinders } from "./from-core-context-category.ts";
import { fromCoreCondition, fromCoreRepository } from "./from-core-curation.ts";
import { fromCoreDateRange } from "./from-core-date-range.ts";
import { fromCoreAge, fromCoreSecurity } from "./from-core-extensions.ts";
import { fromCoreLocation } from "./from-core-location.ts";
import { fromCoreProcessSteps } from "./from-core-process-steps.ts";
import { fromCoreRelation } from "./from-core-relation.ts";
import { fromCoreScientificContext } from "./from-core-scientific-context.ts";
import { fromCoreSyntheticDetails } from "./from-core-synthetic-details.ts";
import { fromQuantity } from "./quantity.ts";

type CoreRelatedSample = { igsn: Igsn; relationIndex: number };

type ReversedCoreSample = {
  sample: Omit<z.input<typeof createSampleSchema>, "relations"> & {
    relations: ReturnType<typeof fromCoreRelation>[];
  };
  parents: CoreRelatedSample[];
  children: CoreRelatedSample[];
  series: CoreRelatedSample[];
};

export function fromCoreSample(body: CoreSampleBody): ReversedCoreSample {
  const production = body.production;
  const parents: CoreRelatedSample[] = [];
  const children: CoreRelatedSample[] = [];
  const series: CoreRelatedSample[] = [];
  const relations = [];
  for (const [index, relation] of (body.relations ?? []).entries()) {
    const parentIgsn = parentIgsnOf(relation);
    const childIgsn = childIgsnOf(relation);
    const seriesIgsn = seriesIgsnOf(relation);
    if (parentIgsn != null) {
      parents.push({ igsn: parentIgsn, relationIndex: index });
    } else if (childIgsn != null) {
      children.push({ igsn: childIgsn, relationIndex: index });
    } else if (seriesIgsn != null) {
      series.push({ igsn: seriesIgsn, relationIndex: index });
    } else if (
      !isLegacyHandleRelation(relation, body.identification.sampleIdentifier)
    ) {
      relations.push(fromCoreRelation(relation));
    }
  }

  const { bySchemeName } = contextCategoryFinders(
    body.classification.contextCategories,
  );
  const material = bySchemeName("otelo:material");
  const physical = body.physicalDescription;
  const economic = body.extensions?.geology?.economic;

  return {
    parents,
    children,
    series,
    sample: {
      name: mainTitleOf(body.identification.titles)?.value ?? "",
      nature: body.classification.natureOfSample.id,
      type: body.classification.sampleObjectTypes[0]?.id ?? null,
      material: material?.id ?? null,
      texture: bySchemeName("otelo:texture")?.id ?? null,
      metamorphicFacies: bySchemeName("otelo:metamorphic-facies")?.id ?? null,
      metamorphicFabric: bySchemeName("otelo:metamorphic-fabric")?.id ?? null,
      physiographicEnvironment:
        bySchemeName("otelo:physiographic-environment")?.id ?? null,
      resourceType: bySchemeName("otelo:resource-type")?.id ?? null,
      geologicalContextDescription:
        bySchemeName("otelo:geologicalContext")?.id ?? null,
      collectionMethod: production.collectionMethod?.id ?? null,
      collectionMethodDescription:
        production.collectionMethodDescription ?? null,
      specificName: body.identification.localName ?? null,
      localId: localIdTitleOf(body.identification.titles)?.value ?? null,
      localIdDescription: null,
      location: fromCoreLocation(production.location),
      description: {
        collectionDate:
          production.collection_date_start == null ||
          production.collection_date_end == null
            ? null
            : fromCoreDateRange({
                start: production.collection_date_start,
                end: production.collection_date_end,
                precision: production.collectionDatePrecision,
                timeZone: production.collectionDateTimeZone,
              }),
        oriented: physical?.orientation?.oriented ?? null,
        orientationExplanation: physical?.orientation?.description ?? null,
        openDescription: physical?.openPhysicalDescription ?? null,
        length: orNull(physical?.dimensions?.length, fromQuantity),
        width: orNull(physical?.dimensions?.width, fromQuantity),
        thickness: orNull(physical?.dimensions?.thickness, fromQuantity),
        mass: orNull(physical?.mass, fromQuantity),
        volume: orNull(physical?.volume, fromQuantity),
      },
      condition: fromCoreCondition(body.curation),
      repository: fromCoreRepository(body.curation, body.responsibility),
      scientificContext: fromCoreScientificContext(body),
      syntheticDetails: fromCoreSyntheticDetails(body),
      age: fromCoreAge(body.extensions),
      relations,
      processSteps: fromCoreProcessSteps(body),
      security: fromCoreSecurity(body.extensions),
      existenceStatus: coreExistenceStatus.fromCore(
        body.curation.existenceStatus,
      ),
      availabilityStatus: coreAvailabilityStatus.fromCore(
        body.curation.availabilityStatus,
      ),
      economicInterestElements:
        economic?.interestElements?.map((concept) => concept.id) ?? [],
      economicResourceTypePrecision: economic?.resourceTypePrecision ?? null,
      economicDepositName: economic?.depositName ?? null,
      economicDepositDescription: economic?.depositDescription ?? null,
      mineralClassifications:
        body.extensions?.geology?.mineralogy?.map(
          ({ id, mindatId, abundance }) => ({
            strunzId: id,
            mindatId: mindatId ?? null,
            abundance: abundance ?? null,
          }),
        ) ?? [],
      manualGroupIds: body.manualGroups?.map((group) => group.id) ?? [],
    },
  };
}
