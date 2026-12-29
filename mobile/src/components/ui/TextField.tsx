import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { useI18n } from "../../features/i18n/I18nContext";
import { useAppTheme } from "../../theme/ThemeContext";

interface TextFieldProps extends Omit<TextInputProps, "style"> {
  label?: string;
  error?: string | null;
  hint?: string;
  required?: boolean;
}

export function TextField({
  label,
  error,
  hint,
  required,
  secureTextEntry,
  multiline,
  editable = true,
  ...props
}: TextFieldProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const [showSecure, setShowSecure] = useState(false);
  const isSecure = Boolean(secureTextEntry);

  return (
    <View style={styles.field}>
      {label ? (
        <Text style={[styles.label, { color: colors.textPrimary }]}>
          {t(label)}
          {required ? <Text style={{ color: colors.crimson }}> *</Text> : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: editable ? colors.surface : colors.surfaceMuted,
            borderColor: error ? colors.crimson : colors.borderStrong,
            alignItems: multiline ? "flex-start" : "center",
          },
        ]}
      >
        <TextInput
          {...props}
          editable={editable}
          secureTextEntry={isSecure && !showSecure}
          multiline={multiline}
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            {
              color: colors.textPrimary,
              minHeight: multiline ? 88 : undefined,
              textAlignVertical: multiline ? "top" : "center",
              paddingTop: multiline ? 10 : 0,
            },
          ]}
        />
        {isSecure ? (
          <Pressable
            onPress={() => setShowSecure((current) => !current)}
            accessibilityRole="button"
            accessibilityLabel={showSecure ? t("Hide password") : t("Show password")}
            hitSlop={8}
            style={styles.eyeButton}
          >
            <Ionicons
              name={showSecure ? "eye-off-outline" : "eye-outline"}
              size={20}
              color={colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={[styles.error, { color: colors.crimson }]}>{t(error)}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { color: colors.textMuted }]}>{t(hint)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  inputRow: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  eyeButton: {
    paddingLeft: 8,
    paddingVertical: 8,
  },
  error: {
    fontSize: 12,
    fontWeight: "500",
  },
  hint: {
    fontSize: 12,
  },
});
