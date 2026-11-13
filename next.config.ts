import { readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// A versão do app vem do package.json e aparece no menu.
const { version } = JSON.parse(readFileSync(path.join(__dirname, "package.json"), "utf8")) as { version: string };

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: version },
  // Na Vercel o build é gerenciado pela plataforma; "standalone" é para a imagem Docker.
  output: process.env.VERCEL ? undefined : "standalone",
  outputFileTracingRoot: path.join(__dirname),
  poweredByHeader: false,
  // Voltar para uma tela vista há pouco é instantâneo (o cache do navegador guarda 30 s).
  // Qualquer lançamento chama router.refresh(), que joga esse cache fora.
  experimental: { staleTimes: { dynamic: 30 } },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
