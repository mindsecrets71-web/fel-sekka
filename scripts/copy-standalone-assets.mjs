import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const standaloneDir = join(process.cwd(), ".next", "standalone");

if (!existsSync(standaloneDir)) {
  throw new Error(".next/standalone was not created by next build.");
}

mkdirSync(join(standaloneDir, ".next"), { recursive: true });

if (existsSync(join(process.cwd(), "public"))) {
  cpSync(
    join(process.cwd(), "public"),
    join(standaloneDir, "public"),
    { recursive: true, force: true },
  );
}

const staticDir = join(process.cwd(), ".next", "static");
if (!existsSync(staticDir)) {
  throw new Error(".next/static was not created by next build.");
}

cpSync(staticDir, join(standaloneDir, ".next", "static"), {
  recursive: true,
  force: true,
});
