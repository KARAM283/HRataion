import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { AlarmClock, BellRing } from "lucide-react";

const REMINDER_ID = 9009;

export default function CheckInReminder({ lang }: { lang: "en" | "ar" }) {
  const ar = lang === "ar";
  const native = Capacitor.isNativePlatform();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!native) return;
    let active = true;
    LocalNotifications.getPending().then(({ notifications }) => {
      if (active) setEnabled(notifications.some((item) => item.id === REMINDER_ID));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [native]);

  async function turnOn() {
    setBusy(true);
    setMessage("");
    try {
      let permission = await LocalNotifications.checkPermissions();
      if (permission.display !== "granted") {
        permission = await LocalNotifications.requestPermissions();
      }
      if (permission.display !== "granted") {
        throw new Error(ar ? "اسمح للتطبيق بإرسال الإشعارات من إعدادات الهاتف." : "Allow notifications for HRration in your phone settings.");
      }

      let exact = true;
      if (Capacitor.getPlatform() === "android") {
        const exactStatus = await LocalNotifications.checkExactNotificationSetting();
        exact = exactStatus.exact_alarm === "granted";
        if (!exact) {
          await LocalNotifications.changeExactNotificationSetting();
          exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === "granted";
        }
      }

      if (Capacitor.getPlatform() === "android") {
        await LocalNotifications.createChannel({
          id: "hrration-checkin",
          name: "Check-in Alarm",
          description: "Daily 9:00 AM attendance reminder",
          importance: 5,
          sound: "hrration_alarm.wav",
          vibration: true,
          visibility: 1
        });
      }

      await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
      await LocalNotifications.schedule({
        notifications: [{
          id: REMINDER_ID,
          title: ar ? "حان وقت تسجيل الحضور" : "Time to Check In",
          body: ar ? "افتح HRration وسجّل حضورك للدوام." : "Open HRration and record your attendance.",
          schedule: { on: { hour: 9, minute: 0 }, allowWhileIdle: true },
          channelId: Capacitor.getPlatform() === "android" ? "hrration-checkin" : undefined,
          sound: Capacitor.getPlatform() === "ios" ? "default" : undefined,
          extra: { route: "/attendance" }
        }]
      });
      setEnabled(true);
      setMessage(exact
        ? (ar ? "تم تفعيل منبّه الحضور يومياً الساعة 9:00 صباحاً." : "Daily 9:00 AM check-in alarm enabled.")
        : (ar ? "تم تفعيل التذكير، لكن دقته قد تتأثر بإعدادات توفير الطاقة." : "Reminder enabled; Android may deliver it a little later because exact alarms are disabled."));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : (ar ? "تعذر تفعيل المنبّه." : "Could not enable the reminder."));
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setMessage("");
    try {
      await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
      setEnabled(false);
      setMessage(ar ? "تم إيقاف منبّه الحضور." : "Check-in alarm disabled.");
    } catch {
      setMessage(ar ? "تعذر إيقاف المنبّه." : "Could not disable the reminder.");
    } finally {
      setBusy(false);
    }
  }

  if (!native) return null;

  return <section style={{ margin: "0 0 16px", padding: 14, border: "1px solid #dce5ef", borderRadius: 12, background: "rgba(255,255,255,.72)", display: "grid", gap: 9 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 9, color: "#263b55", fontWeight: 700 }}>
      <AlarmClock size={18} />
      <span>{ar ? "منبّه تسجيل الحضور" : "Daily Check-in Alarm"}</span>
      <span style={{ marginInlineStart: "auto", fontSize: 12, color: "#718198" }}>09:00 AM</span>
    </div>
    <p style={{ margin: 0, color: "#718198", fontSize: 12, lineHeight: 1.6 }}>
      {ar ? "سيصدر صوت تنبيه يومياً الساعة 9 صباحاً حتى إذا كان التطبيق مغلقاً." : "A daily alarm-style sound reminder at 9:00 AM, even when the app is closed."}
    </p>
    <button type="button" className={enabled ? "secondary-button" : "primary-button"} disabled={busy} onClick={() => void (enabled ? turnOff() : turnOn())} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <BellRing size={15} />
      {busy ? (ar ? "يرجى الانتظار..." : "Please wait...") : enabled ? (ar ? "إيقاف المنبّه" : "Disable alarm") : (ar ? "تفعيل منبّه الساعة 9" : "Enable 9:00 AM alarm")}
    </button>
    {message && <small role="status" style={{ color: "#52647b", lineHeight: 1.5 }}>{message}</small>}
  </section>;
}
