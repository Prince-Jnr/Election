import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { getAccessToken, getUser } from "../src/secure-store";

export default function Index() {
  const [destination, setDestination] = useState<string | null>(null);
  useEffect(() => {
    void Promise.all([getAccessToken(), getUser<{ roles?: string[] }>()]).then(([token, user]) => {
      if (!token) setDestination("/login");
      else setDestination(user?.roles?.includes("POLLING_UNIT_AGENT") ? "/(tabs)/agent-home" : "/(tabs)/home");
    });
  }, []);
  if (!destination) return (<View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#06142F" }}><ActivityIndicator color="#fff" /></View>);
  return <Redirect href={destination as never} />;
}
