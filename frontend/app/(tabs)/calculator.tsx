import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../../src/api/client";
import { colors, radius, spacing } from "../../src/theme";

type Gender = "male" | "female";
type Activity = "sedentary" | "light" | "moderate" | "active" | "very_active";
type Goal = "lose" | "maintain" | "gain" | "custom";

const ACTIVITY: { id: Activity; label: string; desc: string }[] = [
  { id: "sedentary", label: "SEDENTARY", desc: "Office job, little movement" },
  { id: "light", label: "LIGHT", desc: "1-3 workouts/week" },
  { id: "moderate", label: "MODERATE", desc: "3-5 workouts/week" },
  { id: "active", label: "ACTIVE", desc: "6-7 workouts/week" },
  { id: "very_active", label: "ATHLETE", desc: "2x/day or physical job" },
];

const GOALS: { id: Goal; label: string }[] = [
  { id: "lose", label: "LOSE FAT" },
  { id: "maintain", label: "MAINTAIN" },
  { id: "gain", label: "BUILD MUSCLE" },
  { id: "custom", label: "CUSTOM" },
];

export default function CalculatorScreen() {
  const [age, setAge] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [gender, setGender] = useState<Gender>("male");
  const [activity, setActivity] = useState<Activity>("moderate");
  const [goal, setGoal] = useState<Goal>("maintain");
  const [customCals, setCustomCals] = useState("");
  const [metrics, setMetrics] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await api.get("/profile");
        if (r.data.profile) {
          const p = r.data.profile;
          setAge(String(p.age));
          setHeightCm(String(p.height_cm));
          setWeightKg(String(p.weight_kg));
          setGender(p.gender);
          setActivity(p.activity_level);
          setGoal(p.goal);
          setCustomCals(p.custom_calories ? String(p.custom_calories) : "");
          setMetrics(r.data.metrics);
        }
      } catch {}
    })();
  }, []);

  const submit = async () => {
    setErr(null);
    const a = parseInt(age),
      h = parseFloat(heightCm),
      w = parseFloat(weightKg);
    if (!a || !h || !w) {
      setErr("Please enter age, height and weight");
      return;
    }
    setBusy(true);
    try {
      const body: any = {
        age: a,
        gender,
        height_cm: h,
        weight_kg: w,
        activity_level: activity,
        goal,
      };
      if (goal === "custom") body.custom_calories = parseInt(customCals) || 2000;
      const r = await api.post("/profile", body);
      setMetrics(r.data.metrics);
    } catch (e: any) {
      setErr(e?.response?.data?.detail || "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  const target = (() => {
    if (!metrics) return null;
    if (goal === "custom") return parseInt(customCals) || metrics.tdee;
    return metrics.calorie_targets[goal];
  })();

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.h1}>BMI · BMR · TDEE</Text>
          <Text style={styles.sub}>Enter your stats to unlock your numbers.</Text>

          {metrics && (
            <View style={styles.results} testID="metrics-result">
              <View style={styles.resRow}>
                <Stat label="BMI" value={metrics.bmi} sub={metrics.bmi_category} />
                <Stat label="BMR" value={metrics.bmr} sub="kcal" />
                <Stat label="TDEE" value={metrics.tdee} sub="kcal" />
              </View>
              <View style={styles.targetBox}>
                <Text style={styles.targetLabel}>DAILY CALORIE TARGET</Text>
                <Text style={styles.targetNum} testID="calorie-target-value">{target}</Text>
                <Text style={styles.targetSub}>kcal · {GOALS.find(g => g.id === goal)?.label}</Text>
              </View>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>GENDER</Text>
            <View style={styles.pillRow}>
              {(["male", "female"] as Gender[]).map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[styles.pill, gender === g && styles.pillActive]}
                  onPress={() => setGender(g)}
                  testID={`gender-${g}`}
                >
                  <Text style={[styles.pillText, gender === g && styles.pillTextActive]}>
                    {g.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.rowInputs}>
            <Field label="AGE" value={age} onChange={setAge} kb="numeric" suffix="yrs" testID="age-input" />
            <Field label="HEIGHT" value={heightCm} onChange={setHeightCm} kb="numeric" suffix="cm" testID="height-input" />
            <Field label="WEIGHT" value={weightKg} onChange={setWeightKg} kb="numeric" suffix="kg" testID="weight-input" />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>ACTIVITY LEVEL</Text>
            {ACTIVITY.map((a) => (
              <TouchableOpacity
                key={a.id}
                style={[styles.optRow, activity === a.id && styles.optRowActive]}
                onPress={() => setActivity(a.id)}
                testID={`activity-${a.id}`}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optTitle, activity === a.id && { color: colors.text }]}>{a.label}</Text>
                  <Text style={styles.optDesc}>{a.desc}</Text>
                </View>
                {activity === a.id && <View style={styles.dot} />}
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>GOAL</Text>
            <View style={styles.goalGrid}>
              {GOALS.map((g) => (
                <TouchableOpacity
                  key={g.id}
                  style={[styles.goalPill, goal === g.id && styles.goalPillActive]}
                  onPress={() => setGoal(g.id)}
                  testID={`goal-${g.id}`}
                >
                  <Text style={[styles.goalText, goal === g.id && styles.goalTextActive]}>{g.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {goal === "custom" && (
              <View style={{ marginTop: spacing.sm }}>
                <Field
                  label="CUSTOM KCAL"
                  value={customCals}
                  onChange={setCustomCals}
                  kb="numeric"
                  suffix="kcal"
                  testID="custom-cals-input"
                  fullWidth
                />
              </View>
            )}
          </View>

          {err ? <Text style={styles.err}>{err}</Text> : null}

          <TouchableOpacity
            style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
            onPress={submit}
            disabled={busy}
            testID="calculate-btn"
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>CALCULATE & SAVE</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Stat({ label, value, sub }: { label: string; value: any; sub: string }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statSub}>{sub}</Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  kb,
  suffix,
  testID,
  fullWidth,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  kb?: any;
  suffix?: string;
  testID?: string;
  fullWidth?: boolean;
}) {
  return (
    <View style={[styles.fieldWrap, fullWidth ? { flex: 0, width: "100%" } : null]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.fieldInner}>
        <TextInput
          testID={testID}
          style={styles.fieldInput}
          value={value}
          onChangeText={onChange}
          keyboardType={kb}
          placeholderTextColor={colors.textDim}
        />
        {suffix && <Text style={styles.fieldSuffix}>{suffix}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 140 },
  h1: { color: colors.text, fontSize: 28, fontWeight: "900", letterSpacing: 1 },
  sub: { color: colors.textMuted, marginTop: 4, marginBottom: spacing.lg },
  results: {
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  resRow: { flexDirection: "row", gap: spacing.sm },
  statBox: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  statLabel: { color: colors.textMuted, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  statValue: { color: colors.text, fontSize: 22, fontWeight: "900", marginTop: 4 },
  statSub: { color: colors.textDim, fontSize: 11 },
  targetBox: { alignItems: "center", marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  targetLabel: { color: colors.primary, fontSize: 11, letterSpacing: 3, fontWeight: "700" },
  targetNum: { color: colors.text, fontSize: 48, fontWeight: "900" },
  targetSub: { color: colors.textMuted, fontSize: 12, letterSpacing: 2 },
  section: { marginTop: spacing.lg },
  sectionLabel: { color: colors.textMuted, fontSize: 11, letterSpacing: 3, fontWeight: "700", marginBottom: spacing.sm },
  pillRow: { flexDirection: "row", gap: spacing.sm },
  pill: { flex: 1, paddingVertical: 14, borderRadius: radius.pill, backgroundColor: colors.bg2, borderWidth: 1, borderColor: colors.border, alignItems: "center" },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { color: colors.textMuted, fontWeight: "800", letterSpacing: 2 },
  pillTextActive: { color: "#fff" },
  rowInputs: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  fieldWrap: { flex: 1 },
  fieldLabel: { color: colors.textMuted, fontSize: 10, letterSpacing: 2, fontWeight: "700", marginBottom: 6 },
  fieldInner: { flexDirection: "row", alignItems: "center", backgroundColor: colors.bg2, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10 },
  fieldInput: { flex: 1, color: colors.text, paddingVertical: 12, fontSize: 16, fontWeight: "700" },
  fieldSuffix: { color: colors.textDim, fontSize: 12, marginLeft: 6 },
  optRow: { flexDirection: "row", alignItems: "center", backgroundColor: colors.bg2, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm },
  optRowActive: { borderColor: colors.primary, backgroundColor: "rgba(255,59,48,0.08)" },
  optTitle: { color: colors.textMuted, fontWeight: "800", letterSpacing: 2 },
  optDesc: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary },
  goalGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  goalPill: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg2 },
  goalPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  goalText: { color: colors.textMuted, fontWeight: "800", letterSpacing: 1 },
  goalTextActive: { color: "#fff" },
  err: { color: colors.primary, marginTop: spacing.md },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingVertical: 16, alignItems: "center", marginTop: spacing.lg },
  primaryBtnText: { color: "#fff", fontWeight: "900", letterSpacing: 2 },
});
