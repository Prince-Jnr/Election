/**
 * Native camera + media (section 5.4). Request permissions only when needed
 * with clear explanations. Evidence capture + file validation + preview.
 */
import * as ImagePicker from "expo-image-picker";
import { Camera } from "expo-camera";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic"];
const MAX_BYTES = 25_000_000;

export interface CapturedEvidence { uri: string; mimeType: string; width?: number; height?: number; fileSize?: number; }

export async function ensureCameraPermission(): Promise<{ granted: boolean; canAskAgain: boolean }> {
  const { status, canAskAgain } = await Camera.requestCameraPermissionsAsync();
  return { granted: status === "granted", canAskAgain };
}

export async function ensureMediaPermission(): Promise<{ granted: boolean }> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return { granted: status === "granted" };
}

export async function pickFromLibrary(): Promise<CapturedEvidence | null> {
  const perm = await ensureMediaPermission();
  if (!perm.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
  if (result.canceled || !result.assets[0]) return null;
  return validate(result.assets[0]);
}

export async function takePhoto(): Promise<CapturedEvidence | null> {
  const perm = await ensureCameraPermission();
  if (!perm.granted) return null;
  const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
  if (result.canceled || !result.assets[0]) return null;
  return validate(result.assets[0]);
}

function validate(a: ImagePicker.ImagePickerAsset): CapturedEvidence | null {
  const mime = a.mimeType ?? "image/jpeg";
  if (!ALLOWED.includes(mime)) return null;
  if ((a.fileSize ?? 0) > MAX_BYTES) return null;
  return { uri: a.uri, mimeType: mime, width: a.width, height: a.height, fileSize: a.fileSize };
}
