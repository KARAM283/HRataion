import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { LogOut, MapPin, RefreshCw, ShieldAlert } from "lucide-react";
import { getPreciseCurrentPosition } from "../lib/location";

const OFFICE = { latitude: 36.36056931159832, longitude: 43.14616438172047, radius: 100 };

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (value: number) => value * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function OfficeAccessGate({ children, lang, onSignOut }: { children: ReactNode; lang: "ar" | "en"; onSignOut: () => void }) {
  const [state, setState] = useState<"checking" | "allowed" | "blocked">("checking");
  const [message, setMessage] = useState("");

  const verifyLocation = useCallback(async () => {
    setState("checking");
    setMessage("");
    try {
      const { coords } = await getPreciseCurrentPosition();
      if (coords.accuracy > 100) {
        setState("blocked");
        setMessage(lang === "ar"
          ? `دقة الموقع الحالية حوالي ${Math.round(coords.accuracy)} متر، وهي غير كافية. فعّل Precise Location وGPS وحاول مرة أخرى.`
          : `Current location accuracy is about ${Math.round(coords.accuracy)} metres. Enable Precise Location and GPS, then try again.`);
        return;
      }
      const distance = distanceMeters(coords.latitude, coords.longitude, OFFICE.latitude, OFFICE.longitude);
      if (distance <= OFFICE.radius) {
        setState("allowed");
        setMessage("");
      } else {
        setState("blocked");
        setMessage(lang === "ar"
          ? "هذا النظام متاح للموظفين من داخل مقر الشركة فقط."
          : "Employee access is available only from the company office.");
      }
    } catch (error) {
      setState("blocked");
      const denied = error instanceof Error && error.message === "LOCATION_PERMISSION_DENIED";
      const unsupported = error instanceof Error && error.message === "GEOLOCATION_UNSUPPORTED";
      setMessage(denied
        ? (lang === "ar"
          ? "صلاحية الموقع الدقيق مرفوضة. افتح إعدادات التطبيق > الأذونات > الموقع، واختر السماح أثناء الاستخدام وفعّل الموقع الدقيق."
          : "Precise location permission is denied. Open App settings > Permissions > Location, allow it while using the app, and enable precise location.")
        : unsupported
          ? (lang === "ar" ? "الهاتف لا يدعم خدمة تحديد الموقع." : "This device does not support location services.")
          : (lang === "ar"
            ? "تعذر تحديد موقعك. شغّل GPS وفعّل الموقع الدقيق، ثم حاول مرة أخرى."
            : "Unable to get your location. Turn on GPS and enable precise location, then try again."));
    }
  }, [lang]);

  useEffect(() => { void verifyLocation(); }, [verifyLocation]);

  if (state === "allowed") return <>{children}</>;

  return (
    <main className="setup-screen" dir={lang === "ar" ? "rtl" : "ltr"}>
      <section className="setup-card" style={{ maxWidth: 460, textAlign: "center" }}>
        <div className="brand-mark" style={{ marginInline: "auto" }}>
          {state === "checking" ? <MapPin size={26} /> : <ShieldAlert size={26} />}
        </div>
        <span className="eyebrow">HRRATION · OFFICE ACCESS</span>
        <h1>{state === "checking"
          ? (lang === "ar" ? "جارٍ التحقق من موقعك" : "Verifying your location")
          : (lang === "ar" ? "الوصول من خارج المكتب غير مسموح" : "Office access required")}</h1>
        <p>{state === "checking"
          ? (lang === "ar" ? "يرجى الانتظار بينما نتحقق من وجودك داخل مقر الشركة." : "Please wait while we verify that you are at the company office.")
          : message}</p>
        <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
          <button className="primary-button full-button" onClick={() => void verifyLocation()} disabled={state === "checking"}>
            <RefreshCw size={16} /> {lang === "ar" ? "فحص الموقع / إعادة الفحص" : "Check / Recheck location"}
          </button>
          <button className="secondary-button full-button" onClick={onSignOut}>
            <LogOut size={16} /> {lang === "ar" ? "تسجيل الخروج" : "Sign out"}
          </button>
        </div>
      </section>
    </main>
  );
}
