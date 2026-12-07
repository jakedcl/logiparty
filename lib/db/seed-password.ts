import { randomBytes } from "crypto";

export function resolveSeedPassword(): {
  value: string;
  source: "env" | "generated";
} {
  const fromEnv = process.env.SEED_PASSWORD?.trim();
  if (fromEnv) {
    return { value: fromEnv, source: "env" };
  }
  return {
    value: randomBytes(18).toString("base64url"),
    source: "generated",
  };
}

export function logSeedPasswordNotice(
  source: "env" | "generated",
  generatedPlaintext: string
): void {
  if (source === "env") {
    console.log(
      "[db:seed] Using SEED_PASSWORD from environment (value not printed)."
    );
    return;
  }
  console.log(
    "\n[db:seed] Generated a new seed password (stdout only — add to .env.local):"
  );
  console.log(`SEED_PASSWORD=${generatedPlaintext}`);
  console.log(
    "Set DEV_PERSONA_SEED_PASSWORD to the same value if you use the dev persona panel.\n"
  );
}

/** For local walk/capture scripts that sign in as seed users. */
export function requireSeedPassword(): string {
  const fromEnv = process.env.SEED_PASSWORD?.trim();
  if (!fromEnv) {
    throw new Error(
      "SEED_PASSWORD is not set. Run `npm run db:seed` and copy the printed line into .env.local."
    );
  }
  return fromEnv;
}