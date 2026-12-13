import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { createCareersHandler } from "../_shared/careers/handler.ts";
import { reportServerError } from "../_shared/edge-report.ts";

const columns = "id,manager_name,reputation,created_at,dataset_version_id";

Deno.serve(createCareersHandler({
  origins: (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map(x => x.trim()).filter(Boolean),
  log: entry => console.log(JSON.stringify(entry)),
  report: error => reportServerError(error),
  authenticate: async authorization => {
    const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization }, fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) }) }
    });
    const { data: { user }, error } = await client.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
    if (error || !user) return null;
    return {
      list: async () => await client.from("careers").select(columns).eq("user_id", user.id).limit(1),
      datasetId: async code => {
        const { data, error } = await client.from("dataset_versions").select("id").eq("code", code).single();
        return error || !data ? null : data.id;
      },
      create: async ({ datasetVersionId, managerName }) => await client.from("careers")
        .insert({ user_id: user.id, dataset_version_id: datasetVersionId, manager_name: managerName }).select(columns).single(),
      remove: async careerId => await client.rpc("delete_career", { p_career_id: careerId })
    };
  }
}));
