import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  {
    ignores: [".next/**", "out/**", "next-env.d.ts", "src/lib/api/schema.d.ts", "test-results/**"],
  },
  ...next,
  ...typescript,
];

export default config;
