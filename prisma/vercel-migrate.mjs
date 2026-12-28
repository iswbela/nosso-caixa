// Migrations no build da Vercel: só no deploy de produção.
// Os previews usam o mesmo banco da produção; se migrassem, uma branch não mergeada mudaria o banco real.
import { spawnSync } from "node:child_process";

const prisma = (args) => spawnSync(`npx prisma ${args}`, { stdio: "inherit", shell: true }).status ?? 1;

if (process.env.VERCEL_ENV !== "production") {
  console.log(`Migrations ignoradas: ambiente "${process.env.VERCEL_ENV ?? "local"}" não é produção.`);
  process.exit(0);
}

process.exit(prisma("migrate deploy"));
