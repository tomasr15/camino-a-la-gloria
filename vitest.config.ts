import { defineConfig } from "vitest/config";
export default defineConfig({
  // Las Edge Functions importan el SDK con el especificador de Deno; en Node se resuelve al paquete real.
  resolve: { alias: { "npm:@supabase/supabase-js@2.117.2": "@supabase/supabase-js" } },
  test: {
    include: ["tests/**/*.test.ts"], environment: "node",
    // Logic shared by functions and the app; screens are covered by the browser runs.
    // The floor sits a few points under the 11/12/2026 measure so a drop fails `npm run check`.
    coverage: {
      provider: "v8", reporter: ["text-summary"],
      include: ["supabase/functions/_shared/**/*.ts", "src/lib/**/*.ts"],
      thresholds: { statements: 90, branches: 85, functions: 92, lines: 92 }
    }
  }
});
