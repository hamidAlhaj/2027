import type { ReactNode } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer } from "../../../components/layout/Screen";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import {
  EmptyView,
  ErrorView,
  LoadingView,
  type IoniconName,
} from "../../../components/ui/States";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../../components/ui/Badges";
import {
  TASK_STATUS_LABELS,
} from "../../../lib/constants";
import {
  formatDateOnly,
  formatDateTime,
  formatMinutes,
} from "../../../lib/dates";
import { useAuth } from "../../../features/auth/AuthContext";
import { useI18n } from "../../../features/i18n/I18nContext";
import { getApiErrorMessage } from "../../../services/api/client";
import { getDashboard } from "../../../services/api/dashboard";
import { queryKeys } from "../../../services/api/queryKeys";
import { useAppTheme } from "../../../theme/ThemeContext";
import type {
  DashboardSummary,
  TaskStatus,
  TaskStatusCount,
  UpcomingMilestone,
  UpcomingTask,
} from "../../../types/api";

const appIcon = require("../../../../assets/icon.png");

const TASK_STATUS_ORDER: TaskStatus[] = [
  "TODO",
  "IN_PROGRESS",
  "DONE",
  "CANCELLED",
];

function isEmptyDashboard(data: DashboardSummary): boolean {
  const { overview, timeTracking, upcomingTasks, upcomingMilestones } = data;

  return (
    overview.totalGoals === 0 &&
    overview.totalMilestones === 0 &&
    overview.totalTasks === 0 &&
    upcomingTasks.length === 0 &&
    upcomingMilestones.length === 0 &&
    timeTracking.totalMinutes === 0 &&
    timeTracking.activeEntry === null
  );
}

function StatCard({
  label,
  icon,
  value,
  detail,
  onPress,
  children,
}: {
  label: string;
  icon: IoniconName;
  value: ReactNode;
  detail: string;
  onPress: () => void;
  children?: ReactNode;
}) {
  const { colors } = useAppTheme();
  const { t } = useI18n();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t(label)}: ${t(detail)}`}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
    >
      <Card style={styles.statCard}>
        <View style={styles.statHeader}>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
            {t(label)}
          </Text>
          <View
            style={[
              styles.statIcon,
              { backgroundColor: colors.surfaceMuted },
            ]}
          >
            <Ionicons name={icon} size={16} color={colors.textSecondary} />
          </View>
        </View>
        <Text style={[styles.statValue, { color: colors.textPrimary }]}>
          {value}
        </Text>
        {children}
        <Text style={[styles.statDetail, { color: colors.textMuted }]}>
          {t(detail)}
        </Text>
      </Card>
    </Pressable>
  );
}

function SectionTitle({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useAppTheme();
  const { t } = useI18n();

  return (
    <View style={styles.sectionTitleRow}>
      <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
        {t(title)}
      </Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.sectionAction, { color: colors.brand }]}>
            {t(actionLabel)}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: getDashboard,
  });

  const renderBody = () => {
    if (isPending) {
      return <LoadingView label={t("Loading dashboard...")} />;
    }

    if (isError) {
      return (
        <ErrorView
          title={t("Unable to load dashboard")}
          message={getApiErrorMessage(error)}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      );
    }

    if (isEmptyDashboard(data)) {
      return (
        <EmptyView
          icon="rocket-outline"
          title={t("Your planner is ready")}
          description={t("No goals, tasks, milestones or time entries yet. Start by creating a goal or a task and your dashboard will show real progress.")}
          action={
            <View style={styles.emptyActions}>
              <Button
                label={t("Go to Goals")}
                onPress={() => router.push("/goals")}
                fullWidth={false}
              />
              <Button
                label={t("Go to Tasks")}
                variant="secondary"
                onPress={() => router.push("/tasks")}
                fullWidth={false}
              />
            </View>
          }
        />
      );
    }

    const { overview, timeTracking, tasksByStatus, upcomingTasks, upcomingMilestones } =
      data;
    const completionRate = Math.min(
      100,
      Math.max(0, overview.completionRate),
    );
    const statusCounts = new Map(
      tasksByStatus.map((item: TaskStatusCount) => [item.status, item.count]),
    );

    return (
      <>
        <View style={styles.statsGrid}>
          <StatCard
            label="Goals"
            icon="flag-outline"
            value={overview.totalGoals}
            detail="Total goals"
            onPress={() => router.push("/goals")}
          />
          <StatCard
            label="Milestones"
            icon="git-commit-outline"
            value={overview.totalMilestones}
            detail="Total milestones"
            onPress={() => router.push("/goals")}
          />
          <StatCard
            label="Tasks"
            icon="checkbox-outline"
            value={`${overview.completedTasks} / ${overview.totalTasks}`}
            detail={`${overview.completionRate}% ${t("complete")}`}
            onPress={() => router.push("/tasks")}
          >
            <View style={styles.statProgress}>
              <ProgressBar percent={completionRate} height={6} />
            </View>
          </StatCard>
          <StatCard
            label="Tracked time"
            icon="time-outline"
            value={formatMinutes(timeTracking.totalMinutes)}
            detail={`${formatMinutes(timeTracking.loggedMinutes)} ${t("logged")}`}
            onPress={() => router.push("/time-tracking")}
          />
        </View>

        <View>
          <SectionTitle
            title={t("Upcoming tasks")}
            actionLabel="View all"
            onAction={() => router.push("/tasks")}
          />
          <Card style={styles.listCard}>
            {upcomingTasks.length === 0 ? (
              <Text style={[styles.emptyRowText, { color: colors.textSecondary }]}>
                {t("No upcoming tasks with a due date.")}
              </Text>
            ) : (
              upcomingTasks.map((task: UpcomingTask, index) => (
                <Pressable
                  key={task.id}
                  onPress={() => router.push(`/tasks/${task.id}`)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.row,
                    index > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    pressed && { backgroundColor: colors.surfaceHover },
                  ]}
                >
                  <View style={styles.rowText}>
                    <Text
                      style={[styles.rowTitle, { color: colors.textPrimary }]}
                      numberOfLines={1}
                    >
                      {task.title}
                    </Text>
                    <Text
                      style={[styles.rowMeta, { color: colors.textSecondary }]}
                    >
                      {formatDateOnly(task.dueDate)}
                    </Text>
                  </View>
                  <View style={styles.badgeRow}>
                    <TaskPriorityBadge priority={task.priority} />
                    <TaskStatusBadge status={task.status} />
                  </View>
                </Pressable>
              ))
            )}
          </Card>
        </View>

        <View>
          <SectionTitle
            title={t("Upcoming milestones")}
            actionLabel="View goals"
            onAction={() => router.push("/goals")}
          />
          <Card style={styles.listCard}>
            {upcomingMilestones.length === 0 ? (
              <Text style={[styles.emptyRowText, { color: colors.textSecondary }]}>
                {t("No upcoming milestones.")}
              </Text>
            ) : (
              upcomingMilestones.map(
                (milestone: UpcomingMilestone, index) => (
                  <Pressable
                    key={milestone.id}
                    onPress={() => router.push(`/goals/${milestone.goal.id}`)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.row,
                      index > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                      },
                      pressed && { backgroundColor: colors.surfaceHover },
                    ]}
                  >
                    <View style={styles.rowText}>
                      <Text
                        style={[styles.rowTitle, { color: colors.textPrimary }]}
                        numberOfLines={1}
                      >
                        {milestone.title}
                      </Text>
                      <Text
                        style={[styles.rowMeta, { color: colors.textSecondary }]}
                        numberOfLines={1}
                      >
                        {milestone.goal.title}
                      </Text>
                    </View>
                    <Text
                      style={[styles.rowMeta, { color: colors.textSecondary }]}
                    >
                      {formatDateOnly(milestone.dueDate)}
                    </Text>
                  </Pressable>
                ),
              )
            )}
          </Card>
        </View>

        <View>
          <SectionTitle title={t("Task status")} />
          <Card>
            {overview.totalTasks === 0 ? (
              <Text style={[styles.emptyRowText, { color: colors.textSecondary }]}>
                {t("No tasks yet. Add tasks to see their status breakdown.")}
              </Text>
            ) : (
              TASK_STATUS_ORDER.map((status, index) => (
                <View
                  key={status}
                  style={[
                    styles.statusRow,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.statusLabel, { color: colors.textSecondary }]}
                  >
                    {t(TASK_STATUS_LABELS[status])}
                  </Text>
                  <Text
                    style={[styles.statusCount, { color: colors.textPrimary }]}
                  >
                    {statusCounts.get(status) ?? 0}
                  </Text>
                </View>
              ))
            )}
          </Card>
        </View>

        <View>
          <SectionTitle
            title={t("Time tracking")}
            actionLabel="Open"
            onAction={() => router.push("/time-tracking")}
          />
          <Card style={styles.timeCard}>
            <View style={styles.timeRow}>
              <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>
                {t("Logged time")}
              </Text>
              <Text style={[styles.timeValue, { color: colors.textPrimary }]}>
                {formatMinutes(timeTracking.loggedMinutes)}
              </Text>
            </View>
            <View style={styles.timeRow}>
              <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>
                {t("Today's time")}
              </Text>
              <Text style={[styles.timeValue, { color: colors.textPrimary }]}>
                {formatMinutes(timeTracking.todayMinutes)}
              </Text>
            </View>
            <View style={styles.timeRow}>
              <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>
                {t("Active timer")}
              </Text>
              <Text style={[styles.timeValue, { color: colors.textPrimary }]}>
                {formatMinutes(timeTracking.activeMinutes)}
              </Text>
            </View>
            <View
              style={[
                styles.timeRow,
                styles.timeTotalRow,
                { borderTopColor: colors.border },
              ]}
            >
              <Text style={[styles.timeTotalLabel, { color: colors.textPrimary }]}>
                {t("Total tracked")}
              </Text>
              <Text style={[styles.timeTotalValue, { color: colors.textPrimary }]}>
                {formatMinutes(timeTracking.totalMinutes)}
              </Text>
            </View>

            {timeTracking.activeEntry ? (
              <View
                style={[
                  styles.activeTimerBox,
                  {
                    backgroundColor: colors.brandSoft,
                    borderColor: colors.brand,
                  },
                ]}
              >
                <Text style={[styles.activeTimerLabel, { color: colors.brand }]}>
                  TIMER RUNNING
                </Text>
                <Text
                  style={[styles.activeTimerTitle, { color: colors.textPrimary }]}
                  numberOfLines={1}
                >
                  {timeTracking.activeEntry.goal?.title ??
                    timeTracking.activeEntry.task?.title ??
                    t("Unassigned time entry")}
                </Text>
                <Text
                  style={[styles.activeTimerMeta, { color: colors.textSecondary }]}
                >
                  {t("Started")} {formatDateTime(timeTracking.activeEntry.startAt)}
                </Text>
              </View>
            ) : (
              <Text style={[styles.emptyRowText, { color: colors.textSecondary }]}>
                {timeTracking.loggedMinutes > 0
                  ? "No timer is currently running."
                  : "No time has been tracked yet."}
              </Text>
            )}
          </Card>
        </View>
      </>
    );
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Image
          source={appIcon}
          style={[styles.logo, { borderColor: colors.border }]}
          accessibilityLabel={t("2027 Planner logo")}
        />
        <View style={styles.headerText}>
          <Text
            style={[styles.title, { color: colors.textPrimary }]}
            numberOfLines={1}
          >
            {t("Dashboard")}
          </Text>
          <Text
            style={[styles.subtitle, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {user ? user.email : t("Your productivity plan")}
          </Text>
        </View>
        <IconButton
          icon="settings-outline"
          accessibilityLabel={t("Open settings")}
          onPress={() => router.push("/settings")}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isPending}
            onRefresh={() => void refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        {renderBody()}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  subtitle: {
    marginTop: 1,
    fontSize: 12,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 18,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  statCard: {
    flexBasis: "46%",
    flexGrow: 1,
    padding: 14,
  },
  statHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: {
    marginTop: 10,
    fontSize: 22,
    fontWeight: "700",
  },
  statProgress: {
    marginTop: 8,
  },
  statDetail: {
    marginTop: 6,
    fontSize: 12,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: "700",
  },
  listCard: {
    padding: 0,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowText: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  rowMeta: {
    fontSize: 12,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  emptyRowText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  statusLabel: {
    fontSize: 14,
  },
  statusCount: {
    fontSize: 14,
    fontWeight: "700",
  },
  timeCard: {
    gap: 10,
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  timeLabel: {
    fontSize: 14,
  },
  timeValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  timeTotalRow: {
    borderTopWidth: 1,
    paddingTop: 10,
  },
  timeTotalLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  timeTotalValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  activeTimerBox: {
    marginTop: 4,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  activeTimerLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  activeTimerTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  activeTimerMeta: {
    fontSize: 12,
  },
  emptyActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
  },
});
