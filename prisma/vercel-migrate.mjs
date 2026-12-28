// Migrations no build da Vercel: só no deploy de produção.
// Os previews usam o mesmo banco da produção; se migrassem, uma branch não mergeada mudaria o banco real.
import { spawnSync } from "node:child_process";

const prisma = (args) => spawnSync(`npx prisma ${args}`, { stdio: "inherit", shell: true }).status ?? 1;

if (process.env.VERCEL_ENV !== "production") {
  console.log(`Migrations ignoradas: ambiente "${process.env.VERCEL_ENV ?? "local"}" não é produção.`);
  process.exit(0);
}

// TEMPORÁRIO: libera a migration que falhou em 17/12/2026 pelo preview de outra branch. Ela parou no
// primeiro comando (coluna "category" já existia), sem aplicar nada. Se já estiver resolvida, este
// comando só avisa; qualquer problema real faz o `migrate deploy` abaixo falhar.
prisma("migrate resolve --rolled-back 20261217120000_subcategories");

process.exit(prisma("migrate deploy"));
