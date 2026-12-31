import type { ReactNode } from "react";
import {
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

import { ScreenContainer } from "../../components/layout/Screen";
import { StackHeader } from "../../components/layout/StackHeader";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ProgressBar } from "../../components/ui/ProgressBar";
import {
  EmptyView,
  ErrorView,
  LoadingView,
  type IoniconName,
} from "../../components/ui/States";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../components/ui/Badges";
import {
  formatDateOnly,
  formatDateTime,
  formatMinutes,
} from "../../lib/dates";
import { isTimeEntryPaused } from "../../lib/timerAccounting";
import { useI18n } from "../../features/i18n/I18nContext";
import { getApiErrorMessage } from "../../services/api/client";
import { getDashboard } from "../../services/api/dashboard";
import { queryKeys } from "../../services/api/queryKeys";
import { useAppTheme } from "../../theme/ThemeContext";
import type {
  DashboardSummary,
  UpcomingMilestone,
  UpcomingTask,
} from "../../types/api";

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
      accessibilityLabel={`${t(label)}: ${detail}`}
      style={({ pressed }) => [styles.statPressable, { opacity: pressed ? 0.85 : 1 }]}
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
          {detail}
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

export function DashboardContent({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t } = useI18n();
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
          description={t(
            "No goals, tasks, milestones or time entries yet. Start by creating a goal or a task and your dashboard will show real progress.",
          )}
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

    const { overview, timeTracking, upcomingTasks, upcomingMilestones } = data;
    const completionRate = Math.min(100, Math.max(0, overview.completionRate));
    const completedCount = overview.completedTasks;
    const notCompletedCount = Math.max(
      0,
      overview.totalTasks - overview.completedTasks,
    );
    const activePaused = timeTracking.activeEntry
      ? isTimeEntryPaused(timeTracking.activeEntry)
      : false;

    return (
      <>
        <View style={styles.statsGrid}>
          <StatCard
            label="Goals"
            icon="flag-outline"
            value={overview.totalGoals}
            detail={t("Total goals")}
            onPress={() => router.push("/goals")}
          />
          <StatCard
            label="Milestones"
            icon="git-commit-outline"
            value={overview.totalMilestones}
            detail={t("Total milestones")}
            onPress={() => router.push("/roadmap")}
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
            title="Upcoming tasks"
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
            title="Upcoming milestones"
            actionLabel="View roadmap"
            onAction={() => router.push("/roadmap")}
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
          <SectionTitle title="Task status" />
          <Card>
            {overview.totalTasks === 0 ? (
              <Text style={[styles.emptyRowText, { color: colors.textSecondary }]}>
                {t("No tasks yet. Add tasks to see their status breakdown.")}
              </Text>
            ) : (
              <>
                <View style={styles.statusRow}>
                  <Text
                    style={[styles.statusLabel, { color: colors.textSecondary }]}
                  >
                    {t("Not completed")}
                  </Text>
                  <Text
                    style={[styles.statusCount, { color: colors.textPrimary }]}
                  >
                    {notCompletedCount}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusRow,
                    { borderTopWidth: 1, borderTopColor: colors.border },
                  ]}
                >
                  <Text
                    style={[styles.statusLabel, { color: colors.textSecondary }]}
                  >
                    {t("Completed")}
                  </Text>
                  <Text
                    style={[styles.statusCount, { color: colors.brand }]}
                  >
                    {completedCount}
                  </Text>
                </View>
              </>
            )}
          </Card>
        </View>

        <View>
          <SectionTitle
            title="Time tracking"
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
              <Pressable
                onPress={() => router.push("/time-tracking")}
                accessibilityRole="button"
                style={[
                  styles.activeTimerBox,
                  {
                    backgroundColor: activePaused
                      ? colors.warningSoft
                      : colors.brandSoft,
                    borderColor: activePaused ? colors.warning : colors.brand,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.activeTimerLabel,
                    { color: activePaused ? colors.warning : colors.brand },
                  ]}
                >
                  {activePaused ? t("TIMER PAUSED") : t("TIMER RUNNING")}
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
              </Pressable>
            ) : (
              <Text style={[styles.emptyRowText, { color: colors.textSecondary }]}>
                {timeTracking.loggedMinutes > 0
                  ? t("No timer is currently running.")
                  : t("No time has been tracked yet.")}
              </Text>
            )}
          </Card>
        </View>
      </>
    );
  };

  if (embedded) {
    return <View style={styles.embeddedContent}>{renderBody()}</View>;
  }

  return (
    <ScreenContainer>
      <StackHeader
        title="Dashboard"
        subtitle="Overview of your progress"
      />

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

export default function DashboardScreen() {
  return <DashboardContent />;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 18,
  },
  embeddedContent: {
    gap: 18,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  statPressable: {
    flexBasis: "46%",
    flexGrow: 1,
  },
  statCard: {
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
