import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.blueline.hrration",
  appName: "HRration",
  webDir: "dist",
  bundledWebRuntime: false,
  plugins: {
    LocalNotifications: {
      sound: "hrration_alarm.wav",
      iconColor: "#004A46",
      presentationOptions: ["badge", "sound", "banner", "list"]
    }
  }
};

export default config;
