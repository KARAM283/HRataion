# HRration Android APK

The Android debug APK is built by the GitHub Actions workflow `Build Android APK`.

- The native shell is generated with Capacitor 7.
- The employee attendance screen can enable a daily 9:00 AM local check-in reminder.
- The reminder uses an included alarm-style WAV tone and Android local notifications, so it does not depend on a network request at reminder time.
- Android 12+ may require enabling exact alarms in system settings. Notification permission is also required.

Download the `HRration-Android-APK` artifact from the successful workflow run.
