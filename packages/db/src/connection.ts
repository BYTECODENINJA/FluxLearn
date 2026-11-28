import mongoose, { type ConnectOptions } from "mongoose";

let connecting: Promise<typeof mongoose> | null = null;

export async function connectDb(
  uri: string,
  options: ConnectOptions = {}
): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!connecting) {
    mongoose.set("strictQuery", true);
    connecting = mongoose.connect(uri, {
      autoIndex: process.env.NODE_ENV !== "production",
      dbName: "fluxlearn",
      ...options,
    });
  }
  return connecting;
}

export async function disconnectDb(): Promise<void> {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
  connecting = null;
}

/**
 * Redacts credentials from a MongoDB / database connection string so it can be safely logged.
 */
export function redactUri(uri: string): string {
  try {
    const parsed = new URL(uri);
    if (parsed.password) {
      parsed.password = "******";
    }
    return parsed.toString();
  } catch {
    return uri.replace(/:\/\/([^:]+):([^@]+)@/, "://$1:******@");
  }
}

export interface IndexBuildResult {
  models: number;
  failed: { model: string; error: string }[];
}

/**
 * Builds every registered model's declared indexes (unique, TTL, compound).
 * `createIndexes` only adds what is missing – it never drops an index, unlike
 * `syncIndexes`. Production connects with `autoIndex: false`, so the API
 * calls this on boot; without it a fresh production database would have no
 * unique indexes at all. Per-model failures are collected, not thrown.
 */
export async function createAllIndexes(): Promise<IndexBuildResult> {
  const names = mongoose.modelNames();
  const failed: IndexBuildResult["failed"] = [];
  await Promise.all(
    names.map(async (name) => {
      try {
        await mongoose.model(name).createIndexes();
      } catch (err) {
        failed.push({
          model: name,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })
  );
  return { models: names.length, failed };
}
