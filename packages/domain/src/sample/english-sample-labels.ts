import type { Messages } from "./create-sample-labels.ts";

import catalog from "../../messages/en.json" with { type: "json" };
import { createSampleLabels } from "./create-sample-labels.ts";

const messages = Object.fromEntries(
  Object.entries(catalog).map(([key, value]) => [key, () => value]),
) as unknown as Messages;

// Vocabulary labels in English, the language of every record we publish.
export const englishSampleLabels = createSampleLabels(messages);
