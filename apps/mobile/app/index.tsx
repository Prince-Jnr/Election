import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { getAccessToken } from "../src/secure-store";

export default function Index() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => { getAccessToken().then(setToken); }, []);
  if (token === undefined) return (<View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#06142F" }}><ActivityIndicator color="#fff" /></View>);
  return <Redirect href={token ? "/(tabs)/home" : "/login"} />;
}
