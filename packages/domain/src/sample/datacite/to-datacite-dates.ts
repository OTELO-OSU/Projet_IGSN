import type { CoreSample } from "../core/core-sample-schema.ts";
import type { DataCiteSample } from "./datacite-schema.ts";

import { toOffsetDateTime } from "../../date/to-offset-date-time.ts";

type CoreEventType =
  CoreSample["record"]["lifecycleEvents"][number]["eventType"];

type DataCiteDate = DataCiteSample["dates"][number];

const DATE_TYPE_BY_EVENT: Record<
  CoreEventType,
  DataCiteDate["dateType"] | null
> = {
  created: "Created",
  validated: "Valid",
  registered: "Issued",
  published: "Available",
  updated: "Updated",
  withdrawn: "Withdrawn",
  tombstone: null,
};

export function toDataCiteDates(core: CoreSample): DataCiteDate[] {
  const {
    collection_date_start: localStart,
    collection_date_end: localEnd,
    collectionDateTimeZone: timeZone,
  } = core.production;
  const zoned = (date: string | undefined): string | undefined =>
    date == null || timeZone == null ? date : toOffsetDateTime(date, timeZone);
  const start = zoned(localStart);
  const end = zoned(localEnd);
  return [
    ...core.record.lifecycleEvents.flatMap(({ eventType, timestamp }) => {
      const dateType = DATE_TYPE_BY_EVENT[eventType];
      return dateType == null ? [] : [{ date: timestamp, dateType }];
    }),
    ...(start == null
      ? []
      : [
          {
            date: start === end ? start : `${start}/${end}`,
            dateType: "Collected" as const,
          },
        ]),
  ];
}
