/**
 * Native push (Expo Notifications → FCM/APNs). Tokens registered with backend.
 * Push payloads never contain sensitive result evidence or confidential PII.
 */
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { client } from "./api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }),
});

export async function registerForPush(): Promise<string | null> {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return null;
    const token = (await Notifications.getExpoPushTokenAsync()).data;
    // register device with backend; provider outcomes tracked server-side; no sensitive data in payloads
    await client.post("/notifications/devices", { name: "Mobile device", platform: Platform.OS === "ios" ? "IOS" : "ANDROID", pushToken: token, pushProvider: "expo" });
    return token;
  } catch { return null; }
}
