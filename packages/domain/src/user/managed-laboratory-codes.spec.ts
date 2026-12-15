import { describe, expect, it } from "vitest";

import { NO_MANAGED_GROUPS } from "./managed-groups.ts";
import { managedLaboratoryCodes } from "./managed-laboratory-codes.ts";

const BRGM = "05hnb7x64";
const PARIS_EST_CRETEIL = "05ggc9x40";
const VERSAILLES = "03mkjjy25";
const CO_TUTELLE_LABORATORY = "FR636";

describe("managedLaboratoryCodes", () => {
  it.each([
    {
      scope: "an organization, its own laboratories and those of its OSUs",
      groups: { organizations: [BRGM] },
      expected: [
        "UAR3116",
        "UAR3282",
        "UMR183",
        "UMR5151",
        "UMR5175",
        "UMR5243",
        "UMR5299",
        "UMR5554",
        "UMR7327",
        "UMR7328",
        "UMR9000",
        "UMR9190",
        "UPR4301",
      ],
    },
    {
      scope: "an OSU",
      groups: { osus: ["OSUNA"] },
      expected: ["EA4630", "UAR3281", "UMR6112", "UMR6457", "UR2160"],
    },
    {
      scope: "a laboratory, to the codes it replaced too",
      groups: { laboratories: ["UMR8254"] },
      expected: ["UMR8109", "UMR8254"],
    },
    {
      scope: "a laboratory held under a former code",
      groups: { laboratories: ["UPS2074"] },
      expected: ["UAR2074"],
    },
    {
      scope: "an organization and one of its laboratories",
      groups: { organizations: [BRGM], laboratories: ["UMR7327"] },
      expected: [
        "UAR3116",
        "UAR3282",
        "UMR183",
        "UMR5151",
        "UMR5175",
        "UMR5243",
        "UMR5299",
        "UMR5554",
        "UMR7327",
        "UMR7328",
        "UMR9000",
        "UMR9190",
        "UPR4301",
      ],
    },
  ])(
    "should expand $scope to the laboratories it covers",
    ({ groups, expected }) => {
      expect(
        managedLaboratoryCodes({ ...NO_MANAGED_GROUPS, ...groups }),
      ).toEqual(expected);
    },
  );

  it("should cover a co-tutelle laboratory from either of its organizations", () => {
    const covering = [PARIS_EST_CRETEIL, VERSAILLES].filter((organization) =>
      managedLaboratoryCodes({
        ...NO_MANAGED_GROUPS,
        organizations: [organization],
      }).includes(CO_TUTELLE_LABORATORY),
    );

    expect(covering).toEqual([PARIS_EST_CRETEIL, VERSAILLES]);
  });
});
