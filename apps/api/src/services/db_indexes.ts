// unique admission numbers and employee IDs, and token TTLs all depend on the
// indexes existing. Development keeps autoIndex, so this is a no-op there.

import { createAllIndexes, type IndexBuildResult } from "@fluxlearn/db";
import type { ServerEnv } from "@fluxlearn/config/server";
import { logger } from "../utils/logger.js";

export async function ensureIndexesOnBoot(
  env: Pick<ServerEnv, "NODE_ENV">
): Promise<IndexBuildResult | null> {
  if (env.NODE_ENV !== "production") return null;
  try {
    const result = await createAllIndexes();
    if (result.failed.length > 0) {
      // Loud but not fatal: the API still serves, and an operator can fix the
      // conflicting index (often an old one with different options).
      logger.error(
        { failed: result.failed, models: result.models },
        "index build failed for some models - unique / TTL guarantees may be missing"
      );
    } else {
      logger.info({ models: result.models }, "indexes ensured");
    }
    return result;
  } catch (err) {
    logger.error(
      { err },
      "index build failed - unique / TTL guarantees may be missing"
    );
    return null;
  }
}
