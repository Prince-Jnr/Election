import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, ActivityIndicator, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { client } from "../src/api";
import { setTokens, setUser } from "../src/secure-store";
import { registerForPush } from "../src/notifications";
import { colors } from "@ewn/ui-tokens";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onLogin() {
    setBusy(true); setError(null);
    try {
      const identifier = email.trim();
      const pair = await client.login({
        ...(identifier.includes("@") ? { email: identifier } : { phone: identifier }),
        password,
        devicePlatform: "ANDROID",
        deviceName: "Mobile",
      });
      await setTokens(pair.accessToken, pair.refreshToken);
      await setUser(pair.user);
      registerForPush().catch(() => undefined);
      router.replace(pair.user.roles.includes("POLLING_UNIT_AGENT") ? "/(tabs)/agent-home" : "/(tabs)/home");
    } catch (e) { setError(e instanceof Error ? e.message : "Login failed"); } finally { setBusy(false); }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.midnightNavy }}>
      <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
        <Image source={require("../assets/icon.png")} style={styles.logo} accessibilityLabel="SEMS logo" />
        <Text style={styles.title}>SEMS</Text>
        <Text style={styles.sub}>Electoral monitoring &amp; transparency</Text>

        <TextInput style={styles.input} placeholder="Email or phone number" placeholderTextColor={colors.coolGrey} autoCapitalize="none" keyboardType="default" value={email} onChangeText={setEmail} />
        <TextInput style={styles.input} placeholder="Password" placeholderTextColor={colors.coolGrey} secureTextEntry value={password} onChangeText={setPassword} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable style={[styles.button, busy && { opacity: 0.6 }]} onPress={onLogin} disabled={busy} accessibilityRole="button" accessibilityLabel="Sign in">
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Sign in</Text>}
        </Pressable>
        <Text style={styles.hint}>Contact your administrator if you need account access.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 12 },
  logo: { width: 64, height: 64, borderRadius: 16, alignSelf: "center" },
  title: { color: "#fff", fontSize: 24, fontWeight: "700", textAlign: "center" },
  sub: { color: colors.coolGrey, textAlign: "center", marginBottom: 12 },
  input: { backgroundColor: "#0E2350", borderColor: "#1B2C52", borderWidth: 1, borderRadius: 12, padding: 16, color: "#fff", fontSize: 16, minHeight: 52 },
  button: { backgroundColor: colors.royalBlue, borderRadius: 12, paddingVertical: 16, alignItems: "center", minHeight: 52, justifyContent: "center" },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  error: { color: colors.dangerRed, textAlign: "center" },
  hint: { color: colors.coolGrey, textAlign: "center", fontSize: 12 },
  demo: { color: colors.warningAmber, textAlign: "center", fontSize: 11, marginTop: 8, fontWeight: "600" },
});
