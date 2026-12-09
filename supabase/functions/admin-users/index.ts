// Supabase Edge Function: admin-users
// Deploy with: supabase functions deploy admin-users
// Required project secret: SUPABASE_SERVICE_ROLE_KEY
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "인증이 필요합니다." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "서버 환경변수가 설정되지 않았습니다." }, 500);

  const token = authHeader.slice(7);
  const authClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "유효하지 않은 로그인입니다." }, 401);
  if (authData.user.app_metadata?.role !== "admin") return json({ error: "관리자 권한이 없습니다." }, 403);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const body = await req.json();
    const action = body?.action;

    if (action === "list") {
      const page = Math.max(1, Math.min(1000, Number(body.page) || 1));
      const perPage = Math.max(1, Math.min(100, Number(body.perPage) || 50));
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) throw error;
      return json({
        users: data.users.map((u) => ({
          id: u.id,
          email: u.email ?? "",
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at ?? null,
          email_confirmed_at: u.email_confirmed_at ?? null,
          banned_until: u.banned_until ?? null,
          role: u.app_metadata?.role ?? "user",
          display_name: u.user_metadata?.display_name ?? u.user_metadata?.name ?? "",
        })),
        nextPage: data.users.length === perPage ? page + 1 : null,
      });
    }

    if (action === "set_ban") {
      const userId = String(body.userId ?? "");
      const ban = body.ban === true;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
        return json({ error: "잘못된 사용자 ID입니다." }, 400);
      }
      if (userId === authData.user.id) return json({ error: "현재 로그인한 관리자 계정은 변경할 수 없습니다." }, 400);

      const { data: target, error: findError } = await admin.auth.admin.getUserById(userId);
      if (findError) throw findError;
      if (target.user?.app_metadata?.role === "admin") return json({ error: "다른 관리자 계정은 이 화면에서 정지할 수 없습니다." }, 403);

      const { data, error } = await admin.auth.admin.updateUserById(userId, {
        ban_duration: ban ? "876000h" : "none",
      });
      if (error) throw error;
      return json({ ok: true, userId: data.user.id, banned: ban, banned_until: data.user.banned_until ?? null });
    }

    return json({ error: "지원하지 않는 작업입니다." }, 400);
  } catch (error) {
    console.error("admin-users:", error);
    return json({ error: error instanceof Error ? error.message : "서버 오류가 발생했습니다." }, 500);
  }
});
