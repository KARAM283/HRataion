import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const cronSecret = Deno.env.get("ATTENDANCE_PUSH_CRON_SECRET");
  if (!cronSecret || req.headers.get("x-cron-secret") !== cronSecret) return new Response("Unauthorized", { status: 401, headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@blueline-iq.com";
  if (!publicKey || !privateKey) return Response.json({ error: "VAPID keys are not configured" }, { status: 500, headers: cors });
  webpush.setVapidDetails(subject, publicKey, privateKey);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const now = new Date();
  const baghdad = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baghdad", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const hour = Number(parts.find(p => p.type === "hour")?.value || 0);
  const minute = Number(parts.find(p => p.type === "minute")?.value || 0);
  const time = hour * 60 + minute;
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Baghdad", weekday: "short" }).format(now);
  if (weekday === "Fri") return Response.json({ skipped: "Friday" }, { headers: cors });
  const reminders = [
    { type: "check_in", at: 8 * 60 + 30, title: "HRration - تذكير الحضور", body: "صباح الخير! لا تنسَ تسجيل الحضور اليوم." },
    { type: "check_out_1445", at: 14 * 60 + 45, title: "HRration - تذكير الانصراف", body: "تذكير: لا تنسَ تسجيل الانصراف." },
    { type: "check_out_1650", at: 16 * 60 + 50, title: "HRration - التذكير الأخير", body: "تذكير أخير: يرجى تسجيل الانصراف إذا لم تسجله بعد." }
  ];
  const due = reminders.find(r => time >= r.at && time < r.at + 1);
  if (!due) return Response.json({ sent: 0, reason: "No reminder due" }, { headers: cors });
  const { data: profiles, error: profileError } = await db.from("user_profiles").select("user_id,employee_id").eq("role", "employee").eq("is_active", true).not("employee_id", "is", null);
  if (profileError) return Response.json({ error: profileError.message }, { status: 500, headers: cors });
  let sent = 0;
  for (const profile of profiles || []) {
    const { data: attendance } = await db.from("attendance").select("check_in,check_out").eq("employee_id", profile.employee_id).eq("attendance_date", baghdad).maybeSingle();
    if (due.type === "check_in" && attendance?.check_in) continue;
    if (due.type !== "check_in" && (!attendance?.check_in || attendance?.check_out)) continue;
    const { data: subscriptions } = await db.from("push_subscriptions").select("id,subscription").eq("user_id", profile.user_id);
    for (const sub of subscriptions || []) {
      const { data: already } = await db.from("attendance_push_log").select("id").eq("user_id", profile.user_id).eq("attendance_date", baghdad).eq("reminder_type", due.type).maybeSingle();
      if (already) continue;
      try {
        await webpush.sendNotification(sub.subscription, JSON.stringify({ title: due.title, body: due.body, tag: due.type, url: "/" }));
        await db.from("attendance_push_log").insert({ user_id: profile.user_id, attendance_date: baghdad, reminder_type: due.type });
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", sub.id);
        else console.error("Push send failed", e);
      }
    }
  }
  return Response.json({ sent, reminder: due.type, date: baghdad }, { headers: cors });
});
