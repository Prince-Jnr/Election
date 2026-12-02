/**
 * Biometric unlock SUPPLEMENTS secure auth; server-side authorization still applies.
 */
import * as LocalAuthentication from "expo-local-authentication";

export async function biometricAvailable(): Promise<boolean> {
  const has = await LocalAuthentication.hasHardwareAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  return has && enrolled;
}

export async function unlockWithBiometric(promptMessage = "Unlock SEMS"): Promise<boolean> {
  if (!(await biometricAvailable())) return false;
  const res = await LocalAuthentication.authenticateAsync({ promptMessage, disableDeviceFallback: false });
  return res.success;
}
