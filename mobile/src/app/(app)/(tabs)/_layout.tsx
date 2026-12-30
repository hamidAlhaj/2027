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
          paddingTop: 4,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
        },
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="goals/index"
        options={{
          title: t("Goals"),
          tabBarIcon: ({ size, focused }) => (
            <Ionicons
              name={focused ? "flag" : "flag-outline"}
              size={Math.min(size, 22)}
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
              size={Math.min(size, 22)}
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
              size={Math.min(size, 22)}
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
              size={Math.min(size, 22)}
              color={iconColor(focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="roadmap"
        options={{
          title: t("Roadmap"),
          tabBarIcon: ({ size, focused }) => (
            <Ionicons
              name={focused ? "map" : "map-outline"}
              size={Math.min(size, 22)}
              color={iconColor(focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t("Settings"),
          tabBarIcon: ({ size, focused }) => (
            <Ionicons
              name={focused ? "settings" : "settings-outline"}
              size={Math.min(size, 22)}
              color={iconColor(focused)}
            />
          ),
        }}
      />
    </Tabs>
  );
}
