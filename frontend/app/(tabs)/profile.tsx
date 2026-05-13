import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { LogOut, User as UserIcon, Mail } from "lucide-react-native";
import { useAuth } from "../../src/contexts/AuthContext";
import { colors, radius, spacing } from "../../src/theme";

export default function Profile() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const confirmLogout = () => {
    Alert.alert("Log out", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log out",
        style: "destructive",
        onPress: async () => {
          await logout();
          router.replace("/login");
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.h1}>PROFILE</Text>

        <View style={styles.avatarCard} testID="profile-card">
          <View style={styles.avatar}>
            <UserIcon color={colors.text} size={36} />
          </View>
          <Text style={styles.name} testID="profile-name">{user?.name || "Athlete"}</Text>
          <View style={styles.emailRow}>
            <Mail color={colors.textMuted} size={14} />
            <Text style={styles.email}>{user?.email}</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout} testID="logout-btn">
          <LogOut color={colors.primary} size={18} />
          <Text style={styles.logoutText}>LOG OUT</Text>
        </TouchableOpacity>

        <Text style={styles.versionTxt}>FitTrack · v1.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 140 },
  h1: { color: colors.text, fontSize: 28, fontWeight: "900", letterSpacing: 1, marginBottom: spacing.lg },
  avatarCard: {
    backgroundColor: colors.bg2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: "center",
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.primary,
  },
  name: { color: colors.text, fontSize: 22, fontWeight: "900", marginTop: spacing.md, letterSpacing: 1 },
  emailRow: { flexDirection: "row", gap: 6, alignItems: "center", marginTop: 4 },
  email: { color: colors.textMuted, fontSize: 14 },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: spacing.xl,
    backgroundColor: "rgba(255,59,48,0.1)",
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.pill,
    paddingVertical: 14,
  },
  logoutText: { color: colors.primary, fontWeight: "900", letterSpacing: 2 },
  versionTxt: { color: colors.textDim, textAlign: "center", marginTop: spacing.xl, fontSize: 12 },
});
