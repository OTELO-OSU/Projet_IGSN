import { describe, expect, it } from "vitest";

import { sampleDoiUrl, sampleQrCodeUrl } from "./sample-qr-code-url.ts";

describe("sampleDoiUrl", () => {
  it("should build the doi.org URL of the sample", () => {
    expect(sampleDoiUrl("CNRS0000007307", "10.57977")).toBe(
      "https://doi.org/10.57977/CNRS0000007307",
    );
  });
});

describe("sampleQrCodeUrl", () => {
  const landingPage = "https://igsn.cnrs.fr/samples/CNRS0000007307";

  it("should encode the doi.org URL when the sample has a DOI prefix", () => {
    expect(
      sampleQrCodeUrl(
        { igsn: "CNRS0000007307", doiPrefix: "10.57977" },
        landingPage,
      ),
    ).toBe("https://doi.org/10.57977/CNRS0000007307");
  });

  it("should fall back to the landing page when the sample has no DOI prefix", () => {
    expect(
      sampleQrCodeUrl({ igsn: "CNRS0000007307", doiPrefix: null }, landingPage),
    ).toBe(landingPage);
  });
});
