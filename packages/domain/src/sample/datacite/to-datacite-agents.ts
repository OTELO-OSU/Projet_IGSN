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

import { ORCID_SCHEME_URI, ROR_SCHEME_URI } from "./datacite-schema.ts";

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
  scheme: "ORCID" | "ROR";
  schemeUri: string;
};

const registryOf = (id: string | undefined): Registry | null => {
  if (id == null) return null;
  if (id.startsWith(`${ORCID_SCHEME_URI}/`)) {
    return { id, scheme: "ORCID", schemeUri: ORCID_SCHEME_URI };
  }
  if (id.startsWith(`${ROR_SCHEME_URI}/`)) {
    return { id, scheme: "ROR", schemeUri: ROR_SCHEME_URI };
  }
  return null;
};

const toAffiliation = (organization: { id?: string; name: string }) => {
  const registry = registryOf(organization.id);
  if (registry == null) return { name: organization.name };
  return {
    name: organization.name,
    affiliationIdentifier: registry.id,
    affiliationIdentifierScheme: registry.scheme,
    schemeUri: registry.schemeUri,
  };
};

// An OSU and a laboratory sharing a name stay apart in the Core by their URNs,
// but DataCite only gets their name: the second would read as a duplicate.
const toAffiliations = (
  organizations: readonly { id?: string; name: string }[] | undefined,
) => {
  if (organizations == null) return undefined;
  const seen = new Set<string>();
  return organizations.map(toAffiliation).filter((affiliation) => {
    const key = JSON.stringify(affiliation);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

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
  const archives = toAffiliations(repository.organizations) ?? [];
  const { contactFirstName, contactLastName } = repository;
  return [
    ...archives.map(({ name, affiliationIdentifier }): DataCiteContributor => ({
      name,
      nameType: "Organizational",
      nameIdentifiers: toNameIdentifiers(affiliationIdentifier),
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
