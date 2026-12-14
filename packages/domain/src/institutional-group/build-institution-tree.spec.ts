import { buildInstitutionTree } from "./build-institution-tree.ts";

const OMP_ORGANIZATION = "03am2jy38";

describe("buildInstitutionTree", () => {
  it("should group an organisme laboratories under their osu or as standalone", () => {
    expect(
      buildInstitutionTree().find(({ ror }) => ror === OMP_ORGANIZATION),
    ).toEqual({
      ror: OMP_ORGANIZATION,
      osus: [
        { code: "OMP", laboratories: ["UMR5110"] },
        { code: "OSU-Réunion", laboratories: ["UMR228"] },
        { code: "STAMAR", laboratories: ["UMR8176"] },
        { code: null, laboratories: ["USR3278"] },
      ],
    });
  });

  it("should offer the replacing laboratory but not the one it replaced", () => {
    const offered = buildInstitutionTree().flatMap(({ osus }) =>
      osus.flatMap(({ laboratories }) => laboratories),
    );

    expect(offered).toContain("UMR8254");
    expect(offered).not.toContain("UMR8109");
  });
});
