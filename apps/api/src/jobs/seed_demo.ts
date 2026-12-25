// Seed the demo platform: a super admin, a fully set up school with 500
// students and every role, plus schools awaiting approval and one suspended.
//
//   pnpm seed                  # first run
//   pnpm seed -- --reset       # remove the demo data and seed a fresh copy
//   pnpm seed -- --password 'S3cret-pass' --students 300
//
// Reads MONGODB_URI and ENCRYPTION_MASTER_KEY from test.env (then .env).
// Only touches accounts on the reserved *.example demo domains and the
// schools they own. Refuses to run with NODE_ENV=production unless given
// --allow-production and a non-default --password.

import "../load-env.js"; // must stay first: loads env files before other modules read them

import { loadServerEnv } from "@fluxlearn/config/server";
import { connectDb, disconnectDb } from "@fluxlearn/db";
import { strongPassword } from "@fluxlearn/validation/common";
import { DEMO_DEFAULT_PASSWORD } from "../seed/demo_school.js";
import { DemoAlreadySeededError, runDemoSeed } from "../seed/run_demo_seed.js";

// This CLI's job is to print a report (and the demo sign-ins) to the terminal.
function say(line = ""): void {
  process.stdout.write(`${line}\n`);
}

const HELP = `Seed the fluxlearn demo platform.

Usage: pnpm seed [-- options]

Options:
  --reset              Remove existing demo schools and accounts, then seed again.
  --password <pw>      Password for every demo account (default: ${DEMO_DEFAULT_PASSWORD}).
  --students <n>       Students in the demo school, 20-600 (default: 500).
  --allow-production   Permit NODE_ENV=production (requires a custom --password).
  --help               Show this message.
`;

interface CliArgs {
  reset: boolean;
  password: string;
  passwordGiven: boolean;
  students: number;
  allowProduction: boolean;
}

function parseArgs(argv: string[]): CliArgs | null {
  const args = argv.filter((a) => a !== "--");
  if (args.includes("--help") || args.includes("-h")) return null;
  const value = (flag: string): string | null => {
    const i = args.indexOf(flag);
    if (i === -1) return null;
    const v = args[i + 1];
    if (!v || v.startsWith("--")) throw new Error(`Missing value for ${flag}`);
    return v;
  };
  const known = new Set([
    "--reset",
    "--password",
    "--students",
    "--allow-production",
  ]);
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith("--") && !known.has(a))
      throw new Error(`Unknown option ${a}\n\n${HELP}`);
    if (a === "--password" || a === "--students") i++;
  }
  const password = value("--password");
  const studentsRaw = value("--students");
  const students = studentsRaw === null ? 500 : Number(studentsRaw);
  if (!Number.isInteger(students) || students < 20 || students > 600) {
    throw new Error(
      "--students must be a whole number from 20 to 600 (20 sections × 30 seats)."
    );
  }
  return {
    reset: args.includes("--reset"),
    password: password ?? DEMO_DEFAULT_PASSWORD,
    passwordGiven: password !== null,
    students,
    allowProduction: args.includes("--allow-production"),
  };
}

function printLogins(
  logins: { role: string; email: string; note: string }[],
  password: string,
  showPassword: boolean
): void {
  const roleWidth = Math.max(...logins.map((l) => l.role.length), 4);
  const emailWidth = Math.max(...logins.map((l) => l.email.length), 5);
  say("\nSign in at /login with any of these accounts:\n");
  say(`  ${"Role".padEnd(roleWidth)}  ${"Email".padEnd(emailWidth)}  Notes`);
  say(`  ${"-".repeat(roleWidth)}  ${"-".repeat(emailWidth)}  -----`);
  for (const l of logins) {
    say(
      `  ${l.role.padEnd(roleWidth)}  ${l.email.padEnd(emailWidth)}  ${l.note}`
    );
  }
  say(
    `\n  Password for every account: ${showPassword ? password : "(the --password you passed)"}`
  );
  say(
    "  Every teacher also signs in as firstname.lastname@greenfield.example (see Teachers).\n"
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    say(HELP);
    return;
  }
  const env = loadServerEnv();
  if (env.NODE_ENV === "production") {
    if (!args.allowProduction || !args.passwordGiven) {
      throw new Error(
        "Refusing to seed demo accounts with NODE_ENV=production. If you really mean it, pass --allow-production and a strong --password of your own."
      );
    }
  }
  if (!process.env.ENCRYPTION_MASTER_KEY) {
    throw new Error(
      "ENCRYPTION_MASTER_KEY is not set. Generate one with `openssl rand -base64 32` and put it in test.env (see docs/services/encryption.md)."
    );
  }
  const policy = strongPassword.safeParse(args.password);
  if (!policy.success) {
    throw new Error(
      `--password: ${policy.error.issues.map((i) => i.message).join(" ")}`
    );
  }

  say(
    `Connecting to ${env.MONGODB_URI.replace(/\/\/([^:]+):[^@]+@/u, "//$1:***@")} …`
  );
  await connectDb(env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
  try {
    const started = Date.now();
    const result = await runDemoSeed({
      reset: args.reset,
      password: args.password,
      students: args.students,
      onProgress: (m) => say(`  ${m}`),
    });
    say(`\nDone in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
    for (const [label, n] of Object.entries(result.counts)) {
      say(`  ${String(n).padStart(6)}  ${label}`);
    }
    printLogins(result.logins, args.password, !args.passwordGiven);
  } finally {
    await disconnectDb();
  }
}

main().catch((err: unknown) => {
  if (err instanceof DemoAlreadySeededError) {
    console.error(`\n${err.message}\n`);
  } else {
    console.error(
      `\nSeed failed: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }
  process.exit(1);
});
