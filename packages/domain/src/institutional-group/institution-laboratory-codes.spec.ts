import { institutionLaboratoryCodes } from "./institution-laboratory-codes.ts";

const OMP_ORGANIZATION = "03am2jy38";

describe("institutionLaboratoryCodes", () => {
  it("should resolve an organization to every laboratory of that organisme", () => {
    expect(
      institutionLaboratoryCodes(`organization:${OMP_ORGANIZATION}`),
    ).toEqual(["UMR5110", "USR3278", "UMR228", "UMR8176"]);
  });

  it.each([
    ["osu:02en5vm52/OSU-Externe", ["FR636"]],
    ["osu:05f82e368/OSU-Externe", ["FR636"]],
  ])(
    "should resolve %s to its laboratories of that organisme alone",
    (filter, expected) => {
      expect(institutionLaboratoryCodes(filter)).toEqual(expected);
    },
  );

  it.each([
    ["laboratory:UMR8254", ["UMR8254", "UMR8109"]],
    ["laboratory:UPS2074", ["UAR2074"]],
  ])(
    "should resolve %s to the current codes of it and those it replaced",
    (filter, expected) => {
      expect(institutionLaboratoryCodes(filter)).toEqual(expected);
    },
  );

  it("should resolve an invalid filter to no laboratory", () => {
    expect(institutionLaboratoryCodes("laboratory:UMR9999")).toEqual([]);
  });
});
