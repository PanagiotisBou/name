import React, { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet, Text } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../src/contexts/AuthContext";
import { colors } from "../src/theme";

export default function Index() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (user) router.replace("/(tabs)/dashboard");
    else router.replace("/login");
  }, [user, loading, router]);

  return (
    <View style={styles.c} testID="splash-screen">
      <Text style={styles.brand}>FITTRACK</Text>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  brand: {
    color: colors.primary,
    fontSize: 36,
    fontWeight: "900",
    letterSpacing: 4,
    marginBottom: 24,
  },
});
