import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Sparkles, Plus, Minus, Trash2, Save, Wand2, X } from "lucide-react-native";
import { api } from "../../src/api/client";
import { colors, radius, spacing } from "../../src/theme";

type Goal = "lose" | "maintain" | "gain";
type Exp = "beginner" | "intermediate" | "advanced";
type Eq = "gym" | "home" | "bodyweight";

const GOALS: { id: Goal; label: string }[] = [
  { id: "lose", label: "LOSE" },
  { id: "maintain", label: "MAINTAIN" },
  { id: "gain", label: "GAIN" },
];
const EXPS: { id: Exp; label: string }[] = [
  { id: "beginner", label: "BEGINNER" },
  { id: "intermediate", label: "INTERMEDIATE" },
  { id: "advanced", label: "ADVANCED" },
];
const EQS: { id: Eq; label: string }[] = [
  { id: "gym", label: "GYM" },
  { id: "home", label: "HOME" },
  { id: "bodyweight", label: "BODYWEIGHT" },
];

export default function Workouts() {
  const [plan, setPlan] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showSetup, setShowSetup] = useState(false);
  const [goal, setGoal] = useState<Goal>("maintain");
  const [exp, setExp] = useState<Exp>("beginner");
  const [eq, setEq] = useState<Eq>("gym");
  const [days, setDays] = useState(4);

  const loadActive = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get("/workout/active");
      setPlan(r.data.plan);
      if (!r.data.plan) setShowSetup(true);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    loadActive();
  }, [loadActive]);

  const generate = async () => {
    setBusy(true);
    try {
      const r = await api.post("/workout/generate", {
        goal,
        experience: exp,
        equipment: eq,
        days_per_week: days,
      });
      setPlan(r.data);
      setShowSetup(false);
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Failed to generate plan");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      await api.post("/workout/save", { plan });
      Alert.alert("Saved", "Workout plan saved.");
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  const updateExercise = (di: number, ei: number, field: string, value: any) => {
    const next = { ...plan, days: plan.days.map((d: any) => ({ ...d, exercises: [...d.exercises] })) };
    next.days[di].exercises[ei] = { ...next.days[di].exercises[ei], [field]: value };
    setPlan(next);
  };
  const addExercise = (di: number) => {
    const next = { ...plan, days: plan.days.map((d: any) => ({ ...d, exercises: [...d.exercises] })) };
    next.days[di].exercises.push({ name: "New Exercise", sets: 3, reps: "10", rest_seconds: 60, notes: "" });
    setPlan(next);
  };
  const removeExercise = (di: number, ei: number) => {
    const next = { ...plan, days: plan.days.map((d: any) => ({ ...d, exercises: [...d.exercises] })) };
    next.days[di].exercises.splice(ei, 1);
    setPlan(next);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  if (showSetup || !plan) {
    return (
      <SafeAreaView style={styles.root} edges={["top"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.h1}>AI WORKOUT</Text>
                <Text style={styles.sub}>Tell us your goals. We'll build the plan.</Text>
              </View>
              {plan && (
                <TouchableOpacity onPress={() => setShowSetup(false)} testID="close-setup">
                  <X color={colors.text} size={24} />
                </TouchableOpacity>
              )}
            </View>

            <Section title="GOAL">
              <Row>
                {GOALS.map((g) => (
                  <Pill key={g.id} active={goal === g.id} label={g.label} onPress={() => setGoal(g.id)} testID={`gen-goal-${g.id}`} />
                ))}
              </Row>
            </Section>

            <Section title="EXPERIENCE">
              <Row>
                {EXPS.map((g) => (
                  <Pill key={g.id} active={exp === g.id} label={g.label} onPress={() => setExp(g.id)} testID={`gen-exp-${g.id}`} />
                ))}
              </Row>
            </Section>

            <Section title="EQUIPMENT">
              <Row>
                {EQS.map((g) => (
                  <Pill key={g.id} active={eq === g.id} label={g.label} onPress={() => setEq(g.id)} testID={`gen-eq-${g.id}`} />
                ))}
              </Row>
            </Section>

            <Section title="DAYS PER WEEK">
              <View style={styles.daysRow}>
                <TouchableOpacity style={styles.stepperBtn} onPress={() => setDays(Math.max(1, days - 1))} testID="days-minus">
                  <Minus color={colors.text} size={20} />
                </TouchableOpacity>
                <Text style={styles.daysNum}>{days}</Text>
                <TouchableOpacity style={styles.stepperBtn} onPress={() => setDays(Math.min(6, days + 1))} testID="days-plus">
                  <Plus color={colors.text} size={20} />
                </TouchableOpacity>
              </View>
            </Section>

            <TouchableOpacity
              style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
              onPress={generate}
              disabled={busy}
              testID="generate-plan-btn"
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Sparkles color="#fff" size={18} />
                  <Text style={styles.primaryBtnText}>GENERATE WITH AI</Text>
                </View>
              )}
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.h1} testID="plan-title">{plan.title}</Text>
            <Text style={styles.sub}>
              {plan.days?.length} days · {plan.experience} · {plan.equipment}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setShowSetup(true)} style={styles.iconBtn} testID="regen-btn">
            <Wand2 color={colors.primary} size={20} />
          </TouchableOpacity>
        </View>

        {plan.days.map((d: any, di: number) => (
          <View key={di} style={styles.dayCard} testID={`day-${di}`}>
            <View style={styles.dayHeader}>
              <Text style={styles.dayNum}>DAY {d.day}</Text>
              <Text style={styles.dayTitle}>{d.title?.toUpperCase()}</Text>
            </View>
            {d.exercises.map((ex: any, ei: number) => (
              <View key={ei} style={styles.exCard} testID={`exercise-${di}-${ei}`}>
                <TextInput
                  value={ex.name}
                  onChangeText={(v) => updateExercise(di, ei, "name", v)}
                  style={styles.exName}
                  testID={`ex-name-${di}-${ei}`}
                />
                <View style={styles.exRow}>
                  <View style={styles.exField}>
                    <Text style={styles.exLabel}>SETS</Text>
                    <TextInput
                      value={String(ex.sets)}
                      keyboardType="numeric"
                      onChangeText={(v) => updateExercise(di, ei, "sets", parseInt(v) || 0)}
                      style={styles.exInput}
                      testID={`ex-sets-${di}-${ei}`}
                    />
                  </View>
                  <View style={styles.exField}>
                    <Text style={styles.exLabel}>REPS</Text>
                    <TextInput
                      value={String(ex.reps)}
                      onChangeText={(v) => updateExercise(di, ei, "reps", v)}
                      style={styles.exInput}
                      testID={`ex-reps-${di}-${ei}`}
                    />
                  </View>
                  <View style={styles.exField}>
                    <Text style={styles.exLabel}>REST</Text>
                    <TextInput
                      value={String(ex.rest_seconds)}
                      keyboardType="numeric"
                      onChangeText={(v) => updateExercise(di, ei, "rest_seconds", parseInt(v) || 0)}
                      style={styles.exInput}
                      testID={`ex-rest-${di}-${ei}`}
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => removeExercise(di, ei)}
                    testID={`ex-delete-${di}-${ei}`}
                  >
                    <Trash2 color={colors.primary} size={18} />
                  </TouchableOpacity>
                </View>
                {ex.notes ? <Text style={styles.exNotes}>{ex.notes}</Text> : null}
              </View>
            ))}
            <TouchableOpacity style={styles.addBtn} onPress={() => addExercise(di)} testID={`add-ex-${di}`}>
              <Plus color={colors.primary} size={16} />
              <Text style={styles.addBtnText}>ADD EXERCISE</Text>
            </TouchableOpacity>
          </View>
        ))}

        <TouchableOpacity style={[styles.primaryBtn, busy && { opacity: 0.6 }]} onPress={save} disabled={busy} testID="save-plan-btn">
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Save color="#fff" size={18} />
              <Text style={styles.primaryBtnText}>SAVE PLAN</Text>
            </View>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: any) {
  return (
    <View style={{ marginTop: spacing.lg }}>
      <Text style={styles.sectionLabel}>{title}</Text>
      {children}
    </View>
  );
}
function Row({ children }: any) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}
function Pill({ active, label, onPress, testID }: any) {
  return (
    <TouchableOpacity
      style={[styles.pill, active && styles.pillActive]}
      onPress={onPress}
      testID={testID}
    >
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 140 },
  headerRow: { flexDirection: "row", alignItems: "center" },
  h1: { color: colors.text, fontSize: 28, fontWeight: "900", letterSpacing: 1 },
  sub: { color: colors.textMuted, marginTop: 4 },
  iconBtn: { padding: 10, borderRadius: radius.pill, backgroundColor: colors.bg2, borderWidth: 1, borderColor: colors.border },
  sectionLabel: { color: colors.textMuted, fontSize: 11, letterSpacing: 3, fontWeight: "700", marginBottom: spacing.sm },
  pill: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.bg2, borderWidth: 1, borderColor: colors.border },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { color: colors.textMuted, fontWeight: "800", letterSpacing: 1 },
  pillTextActive: { color: "#fff" },
  daysRow: { flexDirection: "row", alignItems: "center", gap: spacing.lg, justifyContent: "center", padding: spacing.md, backgroundColor: colors.bg2, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  stepperBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  daysNum: { color: colors.text, fontSize: 36, fontWeight: "900", minWidth: 60, textAlign: "center" },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingVertical: 16, alignItems: "center", marginTop: spacing.lg },
  primaryBtnText: { color: "#fff", fontWeight: "900", letterSpacing: 2 },
  dayCard: { backgroundColor: colors.bg2, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.md },
  dayHeader: { flexDirection: "row", alignItems: "baseline", gap: 10, marginBottom: spacing.sm },
  dayNum: { color: colors.primary, fontSize: 12, letterSpacing: 3, fontWeight: "900" },
  dayTitle: { color: colors.text, fontSize: 16, fontWeight: "900", letterSpacing: 1, flex: 1 },
  exCard: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, borderLeftWidth: 3, borderLeftColor: colors.primary },
  exName: { color: colors.text, fontWeight: "800", fontSize: 16, marginBottom: 8 },
  exRow: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  exField: { flex: 1 },
  exLabel: { color: colors.textMuted, fontSize: 9, letterSpacing: 2, fontWeight: "700", marginBottom: 4 },
  exInput: { backgroundColor: colors.bg, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, color: colors.text, padding: 8, fontWeight: "700", fontSize: 14 },
  deleteBtn: { padding: 10 },
  exNotes: { color: colors.textMuted, fontSize: 12, marginTop: 8, fontStyle: "italic" },
  addBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, padding: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.primary, borderStyle: "dashed" },
  addBtnText: { color: colors.primary, fontWeight: "800", letterSpacing: 2, fontSize: 12 },
});
