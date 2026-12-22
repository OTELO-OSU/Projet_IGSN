# 0066. DataCite's HostingInstitution is the archive, the project's host a Sponsor, an OSU or a laboratory its RNSR number

Date: 2026-12-22

## Status

Proposed.

## Context

- A sample names two kinds of institution: the host institution of its research project (`scientificContext.hostInstitution`, RORs, research project samples only), and the OSU and laboratory archiving it now, with a contact (`repository.currentArchive*`).
- The Core carries the first as `responsibility[HostingInstitution]` and the second as `curation.currentRepository`.
- DataCite defines `HostingInstitution` as the organization hosting the resource, offline storage included, and `Sponsor` as an organization supporting the work, in-kind support included; SESAR maps a sample's current archive to `HostingInstitution`.
- Until now the DataCite projection sent the project's host as `HostingInstitution` and dropped the archive, so a DataCite record never said where the sample was kept nor whom to ask.

## Decision

- The Core role `HostingInstitution` goes out as `contributorType: "Sponsor"`, its ROR in `nameIdentifiers`.
- `curation.currentRepository.organizations` goes out as `HostingInstitution`, OSU then laboratory; a laboratory sharing its OSU's name is sent once.
- An OSU or a laboratory, archive or Creator affiliation, carries the RNSR number our catalog keys it by, scheme `RNSR`, none for a `local:` structure.
- The archive contact goes out as `ContactPerson`, by name only.
- The Core, `/service` and iSamples are unchanged.

## Consequences

- Every published sample naming an archive gains up to three contributors at its next DataCite sync.
- The RNSR number is the id the database already stores (ADR 0061), so it needs no new catalog field and no sync change.
- The Core keeps its `urn:otelo:` URNs: the RNSR number is resolved in the DataCite projection alone.
- The contact's email never leaves the application.

## Rejected

- **Both institutions as `HostingInstitution`.** A reader could not tell the archive from the project's host.
- **A ROR for each OSU and laboratory.** Our catalogs hold none, and many laboratories have none in ROR.
- **The project's host as `ResearchGroup`.** DataCite reserves it for the group that did the work, a laboratory more than a host university.
