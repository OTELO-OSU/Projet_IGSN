import { describe, expect, it } from "vitest";

import { toConcept, toFreeTextConcept } from "./concept.ts";

describe("toConcept", () => {
  it("should label a dot path with its last segment", () => {
    expect(toConcept("sample-type", "core.section")).toEqual({
      id: "core.section",
      label: "section",
      schemeName: "otelo:sample-type",
      schemeURI: "urn:otelo:vocabulary:sample-type",
      notation: undefined,
    });
  });
});

describe("toFreeTextConcept", () => {
  it("should label a free text with the whole text, its dots included", () => {
    expect(
      toFreeTextConcept(
        "scientificContext",
        "Hercynian basement. Upper unit",
        "collection-context-description",
      ),
    ).toEqual({
      id: "Hercynian basement. Upper unit",
      label: "Hercynian basement. Upper unit",
      schemeName: "otelo:scientificContext",
      schemeURI: "urn:otelo:vocabulary:scientificContext",
      notation: "collection-context-description",
    });
  });
});
