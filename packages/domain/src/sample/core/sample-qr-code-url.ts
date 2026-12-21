import { sampleDoi } from "./sample-doi.ts";

export const DOI_RESOLVER_URL = "https://doi.org/";

export const sampleDoiUrl = (igsn: string, doiPrefix: string): string =>
  `${DOI_RESOLVER_URL}${sampleDoi(igsn, doiPrefix)}`;

/**
 * URL encoded in a sample's QR code: the DOI resolver URL once the sample
 * has a DOI prefix, so printed labels outlive any change of the site address,
 * and the landing page otherwise.
 */
export const sampleQrCodeUrl = (
  { igsn, doiPrefix }: { igsn: string; doiPrefix: string | null },
  landingPage: string,
): string => (doiPrefix ? sampleDoiUrl(igsn, doiPrefix) : landingPage);
