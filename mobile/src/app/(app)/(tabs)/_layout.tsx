import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { useI18n } from "../../../features/i18n/I18nContext";
import { useAppTheme } from "../../../theme/ThemeContext";

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const iconColor = (focused: boolean) =>
    focused ? colors.brand : colors.textMuted;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("Home"),
          tabBarIcon: ({ size, focused }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              size={size}
              color={iconColor(focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="goals/index"
        options={{
          title: t("Goals"),
          tabBarIcon: ({ size, focused }) => (
            <Ionicons
              name={focused ? "flag" : "flag-outline"}
              size={size}
              color={iconColor(focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="tasks/index"
        options={{
          title: t("Tasks"),
          tabBarIcon: ({ size, focused }) => (
            <Ionicons
              name={focused ? "checkbox" : "checkbox-outline"}
              size={size}
              color={iconColor(focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: t("Calendar"),
          tabBarIcon: ({ size, focused }) => (
            <Ionicons
              name={focused ? "calendar" : "calendar-outline"}
              size={size}
              color={iconColor(focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="time-tracking"
        options={{
          title: t("Time"),
          tabBarIcon: ({ size, focused }) => (
            <Ionicons
              name={focused ? "time" : "time-outline"}
              size={size}
              color={iconColor(focused)}
            />
          ),
        }}
      />
    </Tabs>
  );
}
