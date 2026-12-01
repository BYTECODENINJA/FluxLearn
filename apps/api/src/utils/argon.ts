// Password hashing.: argon2id only.

import * as argon2 from "argon2";
import { loadServerEnv } from "@fluxlearn/config/server";

// `raw: false` (the default) selects the overload that returns the encoded string.
function options(): argon2.HashOptions & { raw?: false } {
  const env = loadServerEnv();
  return {
    type: argon2.argon2id,
    memoryCost: env.ARGON2_MEMORY_COST,
    timeCost: env.ARGON2_TIME_COST,
    parallelism: env.ARGON2_PARALLELISM,
  };
}

export async function hashPassword(plaintext: string): Promise<string> {
  return argon2.hash(plaintext, options());
}

export async function verifyPassword(
  hash: string,
  plaintext: string
): Promise<boolean> {
  try {
    return await argon2.verify(hash, plaintext);
  } catch {
    return false;
  }
}
