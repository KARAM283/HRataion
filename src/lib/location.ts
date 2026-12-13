import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";

export async function getPreciseCurrentPosition() {
  const options = {
    enableHighAccuracy: true,
    timeout: 30000,
    maximumAge: 0
  };

  if (Capacitor.isNativePlatform()) {
    let permissions = await Geolocation.checkPermissions();
    if (permissions.location !== "granted") {
      permissions = await Geolocation.requestPermissions({
        permissions: ["location", "coarseLocation"]
      });
    }
    if (permissions.location !== "granted") {
      throw new Error("LOCATION_PERMISSION_DENIED");
    }
    return Geolocation.getCurrentPosition(options);
  }

  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("GEOLOCATION_UNSUPPORTED"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}
