import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "@node-rs/argon2", "postgres", "sharp"],
  poweredByHeader: false,
  // Vercel Hobby limita el espacio de funciones a 10 GB por cuenta. Sin esto cada función
  // pesaba ~80 MB (PGlite + sharp para musl y wasm), unos 2 GB por despliegue.
  outputFileTracingExcludes: {
    "/**": [
      "node_modules/@electric-sql/pglite/**",
      "node_modules/@img/sharp-libvips-linuxmusl-*/**",
      "node_modules/@img/sharp-linuxmusl-*/**",
      "node_modules/@img/sharp-wasm32/**",
      "node_modules/@node-rs/argon2-linux-x64-musl/**",
      "node_modules/@node-rs/argon2-wasm32-wasi/**",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
