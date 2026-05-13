import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Flame, Activity, Target, ChevronRight, Dumbbell } from "lucide-react-native";
import { useAuth } from "../../src/contexts/AuthContext";
import { api } from "../../src/api/client";
import { colors, radius, spacing } from "../../src/theme";

type Metrics = {
  bmi: number;
  bmi_category: string;
  bmr: number;
  tdee: number;
  calorie_targets: { lose: number; maintain: number; gain: number };
};

export default function Dashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, w] = await Promise.all([api.get("/profile"), api.get("/workout/active")]);
      setProfile(p.data.profile);
      setMetrics(p.data.metrics);
      setPlan(w.data.plan);
    } catch {}
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const goalLabel: Record<string, string> = {
    lose: "LOSE FAT",
    maintain: "MAINTAIN",
    gain: "BUILD MUSCLE",
    custom: "CUSTOM",
  };
  const calorieTarget = (() => {
    if (!metrics || !profile) return null;
    if (profile.goal === "custom" && profile.custom_calories) return profile.custom_calories;
    return metrics.calorie_targets[profile.goal as "lose" | "maintain" | "gain"];
  })();

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />
        }
      >
        <View style={styles.header}>
          <Text style={styles.hello}>WELCOME BACK</Text>
          <Text style={styles.name} testID="dashboard-username">
            {user?.name || user?.email}
          </Text>
        </View>

        {loading && !metrics ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : !metrics ? (
          <View style={styles.emptyCard} testID="empty-stats">
            <Text style={styles.emptyTitle}>NO STATS YET</Text>
            <Text style={styles.emptyDesc}>
              Enter your body metrics to unlock your BMI, BMR, TDEE & calorie targets.
            </Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => router.push("/(tabs)/calculator")}
              testID="setup-stats-btn"
            >
              <Text style={styles.primaryBtnText}>SET UP MY STATS</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.heroCard} testID="hero-target">
              <Text style={styles.heroLabel}>DAILY TARGET</Text>
              <Text style={styles.heroNum}>{calorieTarget}</Text>
              <Text style={styles.heroUnit}>KCAL · {goalLabel[profile.goal]}</Text>
            </View>

            <View style={styles.row}>
              <StatBox label="BMI" value={String(metrics.bmi)} sub={metrics.bmi_category} icon={<Activity color={colors.secondary} size={18} />} testID="stat-bmi" />
              <StatBox label="BMR" value={String(metrics.bmr)} sub="kcal/day" icon={<Flame color={colors.primary} size={18} />} testID="stat-bmr" />
            </View>
            <View style={styles.row}>
              <StatBox label="TDEE" value={String(metrics.tdee)} sub="kcal/day" icon={<Target color={colors.warning} size={18} />} testID="stat-tdee" />
              <StatBox
                label="GOAL"
                value={goalLabel[profile.goal].split(" ")[0]}
                sub={profile.goal === "custom" ? "Custom" : "Active"}
                icon={<Dumbbell color={colors.success} size={18} />}
                testID="stat-goal"
              />
            </View>
          </>
        )}

        <TouchableOpacity
          style={styles.bigCta}
          onPress={() => router.push("/(tabs)/workouts")}
          testID="open-workout-btn"
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.bigCtaLabel}>{plan ? "YOUR WORKOUT" : "GENERATE AI PLAN"}</Text>
            <Text style={styles.bigCtaTitle}>
              {plan ? plan.title : "Train smarter with AI"}
            </Text>
            <Text style={styles.bigCtaSub}>
              {plan
                ? `${plan.days?.length || 0} days · ${plan.experience || "any"}`
                : "Tap to build your custom plan"}
            </Text>
          </View>
          <ChevronRight color={colors.primary} size={28} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatBox({ label, value, sub, icon, testID }: { label: string; value: string; sub: string; icon: React.ReactNode; testID?: string }) {
  return (
    <View style={styles.stat} testID={testID}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {icon}
        <Text style={styles.statLabel}>{label}</Text>
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statSub}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 120 },
  header: { marginBottom: spacing.lg },
  hello: { color: colors.textMuted, fontSize: 12, letterSpacing: 3, fontWeight: "700" },
  name: { color: colors.text, fontSize: 28, fontWeight: "900", marginTop: 4 },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  heroLabel: { color: "rgba(255,255,255,0.85)", fontSize: 11, letterSpacing: 3, fontWeight: "700" },
  heroNum: { color: "#fff", fontSize: 56, fontWeight: "900", marginTop: 4 },
  heroUnit: { color: "rgba(255,255,255,0.9)", fontSize: 12, letterSpacing: 2, fontWeight: "700" },
  row: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.md },
  stat: {
    flex: 1,
    backgroundColor: colors.bg2,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  statLabel: { color: colors.textMuted, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  statValue: { color: colors.text, fontSize: 26, fontWeight: "900", marginTop: 6 },
  statSub: { color: colors.textDim, fontSize: 11 },
  emptyCard: {
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginVertical: spacing.md,
  },
  emptyTitle: { color: colors.text, fontWeight: "900", letterSpacing: 3, fontSize: 18 },
  emptyDesc: { color: colors.textMuted, marginVertical: spacing.md, lineHeight: 20 },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingVertical: 14, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontWeight: "900", letterSpacing: 2 },
  bigCta: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  bigCtaLabel: { color: colors.primary, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  bigCtaTitle: { color: colors.text, fontSize: 20, fontWeight: "900", marginTop: 4 },
  bigCtaSub: { color: colors.textMuted, marginTop: 2, fontSize: 13 },
});
