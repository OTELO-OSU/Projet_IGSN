import type {
  CoreAgentRole,
  CoreRole,
  CoreSample,
} from "../core/core-sample-schema.ts";
import type {
  DataCiteContributor,
  DataCiteContributorType,
  DataCiteCreator,
} from "./datacite-schema.ts";

import { findLaboratory } from "../../institutional-group/find-laboratory.ts";
import { findOsu } from "../../institutional-group/find-osu.ts";
import { fromLaboratoryUri, fromOsuUri } from "../core/institution-uri.ts";
import {
  ORCID_SCHEME_URI,
  RNSR_SCHEME_URI,
  ROR_SCHEME_URI,
} from "./datacite-schema.ts";

// The project's host institution supports the work: DataCite's Sponsor. Its
// HostingInstitution is the archive holding the sample, from the curation.
const CONTRIBUTOR_TYPE_BY_ROLE: Record<
  CoreRole,
  DataCiteContributorType | null
> = {
  Creator: null,
  Registrant: null,
  Collector: "DataCollector",
  ChiefScientist: "ProjectLeader",
  HostingInstitution: "Sponsor",
  SampleOwner: "RightsHolder",
  Researcher: "Researcher",
  ProjectManager: "ProjectManager",
  ProjectMember: "ProjectMember",
  DataManager: "DataManager",
};

type Registry = {
  id: string;
  scheme: "ORCID" | "ROR" | "RNSR";
  schemeUri: string;
};

// The Core names an OSU or a laboratory by its code; DataCite gets the RNSR
// number our catalog keys it by, none for a structure RNSR does not list.
const rnsrOf = (uri: string): Registry | null => {
  const osu = fromOsuUri(uri);
  const laboratory = fromLaboratoryUri(uri);
  const id =
    osu == null
      ? laboratory == null
        ? undefined
        : findLaboratory(laboratory)?.id
      : findOsu(osu)?.id;
  if (id == null || id.startsWith("local:")) return null;
  return { id, scheme: "RNSR", schemeUri: RNSR_SCHEME_URI };
};

const registryOf = (id: string | undefined): Registry | null => {
  if (id == null) return null;
  if (id.startsWith(`${ORCID_SCHEME_URI}/`)) {
    return { id, scheme: "ORCID", schemeUri: ORCID_SCHEME_URI };
  }
  if (id.startsWith(`${ROR_SCHEME_URI}/`)) {
    return { id, scheme: "ROR", schemeUri: ROR_SCHEME_URI };
  }
  return rnsrOf(id);
};

const toAffiliation = (organization: Organization) => {
  const registry = registryOf(organization.id);
  if (registry == null) return { name: organization.name };
  return {
    name: organization.name,
    affiliationIdentifier: registry.id,
    affiliationIdentifierScheme: registry.scheme,
    schemeUri: registry.schemeUri,
  };
};

type Organization = { id?: string; name: string };

// An OSU and its support laboratory (PYTHEAS and UAR3470) stay apart in the
// Core by their URNs, but share a name and an RNSR number in DataCite.
const uniqueOrganizations = (organizations: readonly Organization[]) => {
  const seen = new Set<string>();
  return organizations.filter((organization) => {
    const key = JSON.stringify(toAffiliation(organization));
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const toAffiliations = (organizations: readonly Organization[] | undefined) =>
  organizations == null
    ? undefined
    : uniqueOrganizations(organizations).map(toAffiliation);

const toNameIdentifiers = (id: string | undefined) => {
  const registry = registryOf(id);
  return registry == null
    ? undefined
    : [
        {
          nameIdentifier: registry.id,
          nameIdentifierScheme: registry.scheme,
          schemeUri: registry.schemeUri,
        },
      ];
};

const toPerson = (
  firstname: string | undefined,
  lastname: string | undefined,
) => ({
  name: [lastname, firstname].filter(Boolean).join(", "),
  nameType: "Personal" as const,
  givenName: firstname,
  familyName: lastname,
});

const toAgent = ({ agent }: CoreAgentRole): DataCiteCreator => {
  const nameIdentifiers = toNameIdentifiers(agent.id);
  if (agent.agentType === "Organization") {
    return { name: agent.name, nameType: "Organizational", nameIdentifiers };
  }
  return {
    ...toPerson(agent.firstname, agent.lastname),
    nameIdentifiers,
    affiliation: toAffiliations(agent.affiliations),
  };
};

const withRole = (
  responsibility: CoreSample["responsibility"],
  role: CoreRole,
): DataCiteCreator[] =>
  responsibility.filter(({ roles }) => roles[0] === role).map(toAgent);

// DataCite refuses a record without a creator, and our Core emits the Creator
// only when the owner's account carries a name: fall back on the collector,
// then on the registrant organization, as DataCite advises for IGSNs.
export function toDataCiteCreators(
  responsibility: CoreSample["responsibility"],
): DataCiteCreator[] {
  for (const role of ["Creator", "Collector", "Registrant"] as const) {
    const creators = withRole(responsibility, role);
    if (creators.length > 0) return creators;
  }
  return [];
}

export function toDataCiteContributors(
  responsibility: CoreSample["responsibility"],
): DataCiteContributor[] {
  return responsibility.flatMap((agentRole) => {
    const role = agentRole.roles[0];
    const contributorType =
      role == null ? null : CONTRIBUTOR_TYPE_BY_ROLE[role];
    return contributorType == null
      ? []
      : [{ ...toAgent(agentRole), contributorType }];
  });
}

type CoreRepository = NonNullable<CoreSample["curation"]["currentRepository"]>;

// The contact is credited by name only: the record never carries an email.
export function toDataCiteRepositoryContributors(
  repository: CoreRepository | undefined,
): DataCiteContributor[] {
  if (repository == null) return [];
  const archives = uniqueOrganizations(repository.organizations ?? []);
  const { contactFirstName, contactLastName } = repository;
  return [
    ...archives.map(({ id, name }): DataCiteContributor => ({
      name,
      nameType: "Organizational",
      nameIdentifiers: toNameIdentifiers(id),
      contributorType: "HostingInstitution",
    })),
    ...(contactFirstName == null && contactLastName == null
      ? []
      : [
          {
            ...toPerson(contactFirstName, contactLastName),
            contributorType: "ContactPerson" as const,
          },
        ]),
  ];
}
