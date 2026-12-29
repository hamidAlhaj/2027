import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer } from "../../components/layout/Screen";
import { useI18n } from "../../features/i18n/I18nContext";
import { StackHeader } from "../../components/layout/StackHeader";
import { Button } from "../../components/ui/Button";
import { OptionPicker } from "../../components/ui/OptionPicker";
import { TextField } from "../../components/ui/TextField";
import { GOAL_STATUS_OPTIONS } from "../../lib/constants";
import {
  fromDateInputValue,
  isValidDateInputValue,
  toDateInputValue,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { createGoal, getGoal, updateGoal } from "../../services/api/goals";
import { invalidateGoalRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import { useAppTheme } from "../../theme/ThemeContext";
import type { GoalPayload, GoalStatus } from "../../types/api";

export default function GoalFormScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const goalId = typeof params.id === "string" ? params.id : undefined;
  const editing = Boolean(goalId);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<GoalStatus>("NOT_STARTED");
  const [startDate, setStartDate] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [targetMinutes, setTargetMinutes] = useState("");
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const hydratedRef = useRef(false);

  const goalQuery = useQuery({
    queryKey: queryKeys.goal(goalId ?? ""),
    queryFn: () => getGoal(goalId!),
    enabled: Boolean(goalId),
  });

  useEffect(() => {
    if (!goalQuery.data || hydratedRef.current) return;

    const goal = goalQuery.data;
    hydratedRef.current = true;
    setTitle(goal.title);
    setDescription(goal.description ?? "");
    setStatus(goal.status);
    setStartDate(toDateInputValue(goal.startDate));
    setTargetDate(toDateInputValue(goal.targetDate));
    setTargetMinutes(
      goal.targetMinutes !== null ? String(goal.targetMinutes) : "",
    );
  }, [goalQuery.data]);

  const mutation = useMutation({
    mutationFn: (payload: GoalPayload) =>
      goalId ? updateGoal(goalId, payload) : createGoal(payload),
    onSuccess: async (saved) => {
      await invalidateGoalRelated(queryClient);

      if (goalId) {
        router.back();
      } else {
        router.replace(`/goals/${saved.id}`);
      }
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

  const handleSubmit = () => {
    setFormError(null);

    const errors: Record<string, string> = {};
    const trimmedTitle = title.trim();

    if (trimmedTitle.length < 2) {
      errors.title = t("Title must be at least 2 characters.");
    } else if (trimmedTitle.length > 150) {
      errors.title = t("Title must be 150 characters or fewer.");
    }

    if (description.trim().length > 5000) {
      errors.description = t("Description must be 5000 characters or fewer.");
    }

    const trimmedStart = startDate.trim();
    const trimmedTarget = targetDate.trim();

    if (trimmedStart && !isValidDateInputValue(trimmedStart)) {
      errors.startDate = t("Use the format YYYY-MM-DD.");
    }

    if (trimmedTarget && !isValidDateInputValue(trimmedTarget)) {
      errors.targetDate = t("Use the format YYYY-MM-DD.");
    }

    if (
      !errors.startDate &&
      !errors.targetDate &&
      trimmedStart &&
      trimmedTarget &&
      trimmedTarget < trimmedStart
    ) {
      errors.targetDate = t("Target date cannot be earlier than start date.");
    }

    let parsedTargetMinutes: number | null = null;
    if (targetMinutes.trim() !== "") {
      const value = Number(targetMinutes);
      if (!Number.isInteger(value) || value < 1) {
        errors.targetMinutes = t("Target minutes must be a whole number of 1 or more.");
      } else {
        parsedTargetMinutes = value;
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    mutation.mutate({
      title: trimmedTitle,
      description: description.trim() ? description.trim() : null,
      status,
      startDate: fromDateInputValue(trimmedStart),
      targetDate: fromDateInputValue(trimmedTarget),
      targetMinutes: parsedTargetMinutes,
    });
  };

  const selectedStatusLabel =
    GOAL_STATUS_OPTIONS.find((option) => option.value === status)?.label ??
    status;

  return (
    <ScreenContainer>
      <StackHeader
        title={t(editing ? "Edit goal" : "New goal")}
        subtitle={t(editing ? "Update goal details" : "Set a direction for 2027")}
      />

      {editing && goalQuery.isPending ? (
        <View style={styles.center}>
          <Text style={{ color: colors.textSecondary }}>{t("Loading goal...")}</Text>
        </View>
      ) : editing && goalQuery.isError ? (
        <View style={styles.errorCard}>
          <Text style={[styles.errorText, { color: colors.crimson }]}>
            {getApiErrorMessage(goalQuery.error)}
          </Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <TextField
              label={t("Title")}
              value={title}
              onChangeText={setTitle}
              placeholder={t("e.g. Launch my portfolio")}
              maxLength={150}
              error={fieldErrors.title}
              editable={!mutation.isPending}
              required
            />

            <TextField
              label={t("Description")}
              value={description}
              onChangeText={setDescription}
              placeholder={t("Optional details or why this matters")}
              multiline
              error={fieldErrors.description}
              editable={!mutation.isPending}
            />

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textPrimary }]}>
                Status
              </Text>
              <Button
                label={t(selectedStatusLabel)}
                variant="secondary"
                onPress={() => setStatusPickerOpen(true)}
                disabled={mutation.isPending}
                icon={
                  <Ionicons
                    name="chevron-down"
                    size={16}
                    color={colors.textSecondary}
                  />
                }
              />
            </View>

            <View style={styles.row}>
              <View style={styles.rowItem}>
                <TextField
                  label={t("Start date")}
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder={t("Use the format YYYY-MM-DD.")}
                  autoCapitalize="none"
                  error={fieldErrors.startDate}
                  editable={!mutation.isPending}
                />
              </View>
              <View style={styles.rowItem}>
                <TextField
                  label={t("Target date")}
                  value={targetDate}
                  onChangeText={setTargetDate}
                  placeholder={t("Use the format YYYY-MM-DD.")}
                  autoCapitalize="none"
                  error={fieldErrors.targetDate}
                  editable={!mutation.isPending}
                />
              </View>
            </View>

            <TextField
              label={t("Target minutes")}
              value={targetMinutes}
              onChangeText={setTargetMinutes}
              placeholder={t("e.g. 600")}
              keyboardType="number-pad"
              hint={t("Optional time target used to calculate progress.")}
              error={fieldErrors.targetMinutes}
              editable={!mutation.isPending}
            />

            {formError ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.crimsonSoft,
                    borderColor: colors.crimson,
                  },
                ]}
                accessibilityRole="alert"
              >
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={colors.crimson}
                />
                <Text style={[styles.errorText, { color: colors.crimson }]}>
                  {formError}
                </Text>
              </View>
            ) : null}

            <Button
              label={
                mutation.isPending
                  ? t("Saving...")
                  : editing
                    ? t("Save changes")
                    : t("Create goal")
              }
              onPress={handleSubmit}
              loading={mutation.isPending}
              disabled={mutation.isPending}
              style={styles.submit}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <OptionPicker
        visible={statusPickerOpen}
        title={t("Goal status")}
        options={GOAL_STATUS_OPTIONS}
        selectedValue={status}
        onSelect={(value) => setStatus(value as GoalStatus)}
        onClose={() => setStatusPickerOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  errorCard: {
    padding: 20,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 14,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  rowItem: {
    flex: 1,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  submit: {
    marginTop: 6,
  },
});
