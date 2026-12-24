import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type Task = {
  id: string;
  title: string;
  date: string;
  dateKey?: string;
  hours: number;
};

type Schedule = {
  targetHours: number;
  dailyHours: number;
  workingDays: number[];
  dayOffs: string[];
  startDate: string;
};

const TASKS_KEY = '@internly/tasks';
const SCHEDULE_KEY = '@internly/schedule';
const THEME_KEY = '@internly/theme';
const STORAGE_RESET_KEY = '@internly/storage-reset-v1';

void SplashScreen.preventAutoHideAsync();

const toDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getMonthLabel = (date: Date) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(date);

const defaultSchedule: Schedule = {
  targetHours: 200,
  dailyHours: 8,
  workingDays: [1, 2, 3, 4, 5],
  dayOffs: [],
  startDate: toDateKey(new Date()),
};

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [schedule, setSchedule] = useState<Schedule>(defaultSchedule);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [isStorageHydrated, setIsStorageHydrated] = useState(false);
  const [calendarAction, setCalendarAction] = useState<'task' | 'startDate'>('task');
  const [taskModalVisible, setTaskModalVisible] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [calendarTaskDraft, setCalendarTaskDraft] = useState('');
  const [calendarTaskHours, setCalendarTaskHours] = useState('8');
  const [calendarMonth, setCalendarMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );

  useEffect(() => {
    void AsyncStorage.getItem(STORAGE_RESET_KEY).then(async (hasReset) => {
      if (hasReset !== '1') {
        await AsyncStorage.clear();
        await AsyncStorage.setItem(STORAGE_RESET_KEY, '1');
        setTasks([]);
        setSchedule(defaultSchedule);
        setTheme('light');
        setIsStorageHydrated(true);
        return;
      }

      const [savedTasks, savedSchedule, savedTheme] = await Promise.all([
        AsyncStorage.getItem(TASKS_KEY),
        AsyncStorage.getItem(SCHEDULE_KEY),
        AsyncStorage.getItem(THEME_KEY),
      ]);
      if (savedTasks) {
        try {
          setTasks(JSON.parse(savedTasks) as Task[]);
        } catch {
          setTasks([]);
        }
      }
      if (savedSchedule) {
        try {
          setSchedule({ ...defaultSchedule, ...(JSON.parse(savedSchedule) as Schedule) });
        } catch {
          setSchedule(defaultSchedule);
        }
      }
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setTheme(savedTheme);
      }
      setIsStorageHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (isStorageHydrated) {
      void AsyncStorage.setItem(SCHEDULE_KEY, JSON.stringify(schedule));
    }
  }, [isStorageHydrated, schedule]);

  useEffect(() => {
    if (isStorageHydrated) {
      void AsyncStorage.setItem(THEME_KEY, theme);
    }
  }, [isStorageHydrated, theme]);

  useEffect(() => {
    if (isStorageHydrated) {
      void SplashScreen.hideAsync();
    }
  }, [isStorageHydrated]);

  const deleteTask = (id: string) => {
    const nextTasks = tasks.filter((task) => task.id !== id);
    setTasks(nextTasks);
    void AsyncStorage.setItem(TASKS_KEY, JSON.stringify(nextTasks));
  };

  const formatDate = (isoDate: string, dateKey?: string) => {
    if (dateKey) {
      const [year, month, day] = dateKey.split('-').map(Number);
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(year, month - 1, day));
    }
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(isoDate));
  };

  const updateSchedule = (patch: Partial<Schedule>) => {
    setSchedule((current) => ({ ...current, ...patch }));
  };

  const toggleWorkingDay = (day: number) => {
    const workingDays = schedule.workingDays.includes(day)
      ? schedule.workingDays.filter((item) => item !== day)
      : [...schedule.workingDays, day];
    updateSchedule({ workingDays });
  };

  const markCalendarDate = (date: Date) => {
    const key = toDateKey(date);
    if (calendarAction === 'startDate') {
      const dayOffs = schedule.dayOffs.filter((item) => item !== key);
      updateSchedule({ startDate: key, dayOffs });
      setCalendarAction('task');
      return;
    }
    openTaskModal(date);
  };

  const getLoggedHoursPerDay = () => {
    const hoursByDate = new Map<string, number>();
    tasks.forEach((task) => {
      const key = task.dateKey ?? toDateKey(new Date(task.date));
      hoursByDate.set(
        key,
        (hoursByDate.get(key) ?? 0) + (Number.isFinite(task.hours) ? task.hours : 0),
      );
    });

    if (!hoursByDate.size) {
      return schedule.dailyHours;
    }

    const total = Array.from(hoursByDate.values()).reduce(
      (sum, hours) => sum + hours,
      0,
    );
    return Math.round((total / hoursByDate.size) * 10) / 10;
  };

  const openTaskModal = (date: Date) => {
    setSelectedDate(date);
    setCalendarTaskDraft('');
    setCalendarTaskHours('8');
    setTaskModalVisible(true);
  };

  const saveCalendarTask = () => {
    const title = calendarTaskDraft.trim();
    const hours = Number.parseFloat(calendarTaskHours);
    if (!title || !selectedDate || !Number.isFinite(hours) || hours <= 0) {
      return;
    }

    const dateKey = toDateKey(selectedDate);
    const [year, month, day] = dateKey.split('-').map(Number);
    const task: Task = {
      id: `${Date.now()}`,
      title,
      date: new Date(year, month - 1, day, 12).toISOString(),
      dateKey,
      hours,
    };
    const nextTasks = [task, ...tasks];
    setTasks(nextTasks);
    void AsyncStorage.setItem(TASKS_KEY, JSON.stringify(nextTasks));
    setCalendarTaskDraft('');
    setTaskModalVisible(false);
  };

  const calculateCompletion = () => {
    const target = Math.max(0, schedule.targetHours);
    const daily = Math.max(0.5, getLoggedHoursPerDay());
    const completed = tasks.reduce((total, task) => total + (task.hours || 0), 0);
    const [year, month, day] = schedule.startDate.split('-').map(Number);
    const cursor = schedule.startDate
      ? new Date(year, month - 1, day)
      : new Date();
    cursor.setHours(0, 0, 0, 0);
    let remaining = Math.max(0, target - completed);

    if (!schedule.workingDays.length) {
      return null;
    }

    let safetyCount = 0;
    while (remaining > 0 && safetyCount < 3650) {
      const key = toDateKey(cursor);
      if (
        schedule.workingDays.includes(cursor.getDay()) &&
        !schedule.dayOffs.includes(key)
      ) {
        remaining -= daily;
      }
      if (remaining > 0) {
        cursor.setDate(cursor.getDate() + 1);
      }
      safetyCount += 1;
    }

    if (remaining > 0) {
      return null;
    }
    return cursor;
  };

  const completionDate = calculateCompletion();
  const completedHours = tasks.reduce(
    (total, task) => total + (Number.isFinite(task.hours) ? task.hours : 0),
    0,
  );
  const today = new Date();
  const [startYear, startMonth, startDay] = schedule.startDate.split('-').map(Number);
  const startDate = schedule.startDate
    ? new Date(startYear, startMonth - 1, startDay)
    : today;
  startDate.setHours(0, 0, 0, 0);
  const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
  const firstCellOffset = monthStart.getDay();
  const calendarCells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(
      monthStart.getFullYear(),
      monthStart.getMonth(),
      index - firstCellOffset + 1,
    );
    return date;
  });
  const isCurrentMonth = (date: Date) =>
    date.getMonth() === calendarMonth.getMonth() &&
    date.getFullYear() === calendarMonth.getFullYear();
  const isToday = (date: Date) => toDateKey(date) === toDateKey(today);
  const isProjectedWorkday = (date: Date) => {
    if (!completionDate) {
      return false;
    }

    const day = new Date(date);
    day.setHours(0, 0, 0, 0);
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(completionDate);
    end.setHours(23, 59, 59, 999);

    return (
      day >= start &&
      day <= end &&
      schedule.workingDays.includes(day.getDay()) &&
      !schedule.dayOffs.includes(toDateKey(day))
    );
  };
  const monthCount = completionDate
    ? Math.max(
        1,
        (completionDate.getFullYear() - startDate.getFullYear()) * 12 +
          completionDate.getMonth() -
          startDate.getMonth() +
          1,
      )
    : 0;
  const isDark = theme === 'dark';
  const themeColors = {
    background: isDark ? '#0F172A' : '#F6F7FB',
    surface: isDark ? '#1E293B' : '#FFFFFF',
    surfaceMuted: isDark ? '#334155' : '#F1F5F9',
    text: isDark ? '#F8FAFC' : '#0F172A',
    textSecondary: isDark ? '#CBD5E1' : '#64748B',
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: themeColors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <View>
              <Text style={[styles.eyebrow, { color: themeColors.textSecondary }]}>INTERNLY</Text>
              <Text style={[styles.title, { color: themeColors.text }]}>Good day</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} mode`}
              onPress={() => setTheme(isDark ? 'light' : 'dark')}
              style={[
                styles.themeToggle,
                { backgroundColor: isDark ? '#334155' : '#E8EDF6' },
              ]}
            >
              <Text style={[styles.themeToggleIcon, { color: isDark ? '#FDE68A' : '#64748B' }]}>
                {isDark ? '☀' : '☾'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.hoursCard}>
            <View style={styles.hoursRow}>
              <View>
                <Text style={styles.cardLabel}>Target hours</Text>
                <View style={styles.hoursInputRow}>
                  <TextInput
                    value={`${schedule.targetHours}`}
                    onChangeText={(value) =>
                      updateSchedule({
                        targetHours: Math.max(0, Number.parseInt(value.replace(/\D/g, ''), 10) || 0),
                      })
                    }
                    keyboardType="number-pad"
                    style={styles.hoursInput}
                    accessibilityLabel="Target OJT hours"
                  />
                  <Text style={styles.hoursUnit}>hrs</Text>
                </View>
              </View>
              <View style={styles.hoursBadge}>
                <Text style={styles.hoursBadgeText}>
                  {completionDate ? `${monthCount} ${monthCount === 1 ? 'month' : 'months'}` : 'No schedule'}
                </Text>
              </View>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(
                      100,
                      (completedHours / Math.max(1, schedule.targetHours)) * 100,
                    )}%`,
                  },
                ]}
              />
            </View>
            <Text style={styles.completedHoursLabel}>
              {completedHours}/{schedule.targetHours} hrs
            </Text>
            <Text style={styles.progressLabel}>
              {completionDate
                ? `Estimated finish: ${new Intl.DateTimeFormat('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  }).format(completionDate)}`
                : 'Choose at least one working day'}
            </Text>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Internship schedule</Text>
            <Text style={[styles.draftLabel, { color: themeColors.textSecondary }]}>
              {calendarAction === 'startDate'
                ? 'Tap your start date'
                : 'Tap or hold a date for tasks'}
            </Text>
          </View>

          <View style={[styles.scheduleCard, { backgroundColor: themeColors.surface }]}>
            <View style={styles.scheduleSettings}>
              <View style={styles.calendarActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setCalendarAction('task')}
                  style={[
                    styles.calendarActionButton,
                    calendarAction === 'task' && styles.calendarActionButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.calendarActionText,
                      calendarAction === 'task' && styles.calendarActionTextActive,
                    ]}
                  >
                    Add task
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setCalendarAction('startDate')}
                  style={[
                    styles.calendarActionButton,
                    calendarAction === 'startDate' && styles.calendarActionButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.calendarActionText,
                      calendarAction === 'startDate' && styles.calendarActionTextActive,
                    ]}
                  >
                    Set start date
                  </Text>
                </Pressable>
              </View>
              {schedule.startDate && (
                <Text style={styles.startDateText}>
                  Started: {new Intl.DateTimeFormat('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  }).format(startDate)}
                </Text>
              )}
            </View>

            <View style={styles.weekdaysRow}>
              {[
                { name: 'Sun', short: 'S' },
                { name: 'Mon', short: 'M' },
                { name: 'Tue', short: 'T' },
                { name: 'Wed', short: 'W' },
                { name: 'Thu', short: 'TH' },
                { name: 'Fri', short: 'F' },
                { name: 'Sat', short: 'S' },
              ].map(({ name, short }, day) => {
                const active = schedule.workingDays.includes(day);
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    accessibilityLabel={`${active ? 'Remove' : 'Add'} ${name} as a workday`}
                    onPress={() => toggleWorkingDay(day)}
                    style={[
                      styles.weekdayChip,
                      !active && { backgroundColor: themeColors.surfaceMuted },
                      active && styles.weekdayChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.weekdayText,
                        !active && { color: themeColors.textSecondary },
                        active && styles.weekdayTextActive,
                      ]}
                    >
                      {short}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.calendarHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() =>
                  setCalendarMonth(
                    new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1),
                  )
                }
                hitSlop={8}
                style={styles.monthButton}
              >
                <Text style={styles.monthButtonText}>‹</Text>
              </Pressable>
              <Text style={[styles.monthLabel, { color: themeColors.text }]}>{getMonthLabel(calendarMonth)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                onPress={() =>
                  setCalendarMonth(
                    new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1),
                  )
                }
                hitSlop={8}
                style={styles.monthButton}
              >
                <Text style={styles.monthButtonText}>›</Text>
              </Pressable>
            </View>

            <View style={styles.weekdayLabels}>
              {['S', 'M', 'T', 'W', 'TH', 'F', 'S'].map((label, index) => (
                <Text key={`${label}-${index}`} style={styles.weekdayLabel}>
                  {label}
                </Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((date) => {
                const key = toDateKey(date);
                const dayOff = schedule.dayOffs.includes(key);
                const startDateCell = key === schedule.startDate;
                const inMonth = isCurrentMonth(date);
                const todayCell = isToday(date);
                const workday = isProjectedWorkday(date);
                const dateTasks = tasks.filter(
                  (task) => (task.dateKey ?? toDateKey(new Date(task.date))) === key,
                );

                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={`${date.toLocaleDateString()}${startDateCell ? ', start date' : dayOff ? ', day off' : workday ? ', projected workday' : ''}`}
                    onPress={() => markCalendarDate(date)}
                    onLongPress={() => openTaskModal(date)}
                    style={[
                      styles.calendarDay,
                      !inMonth && [
                        styles.calendarDayOutside,
                        { opacity: isDark ? 0.6 : 0.28 },
                      ],
                      todayCell && styles.calendarDayToday,
                      dayOff && styles.calendarDayOff,
                      startDateCell && styles.calendarDayStart,
                      workday && !dayOff && styles.calendarDayWork,
                    ]}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        !dayOff && !startDateCell && !workday && { color: themeColors.text },
                        !inMonth && styles.calendarDayTextOutside,
                        !inMonth && { color: themeColors.textSecondary },
                        dayOff && styles.calendarDayTextOff,
                        startDateCell && styles.calendarDayTextStart,
                        workday && !dayOff && styles.calendarDayTextWork,
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                    {dateTasks.length > 0 && <View style={styles.calendarTaskDot} />}
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.calendarLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.legendDotWork]} />
                <Text style={styles.legendText}>Work day</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.legendDotStart]} />
                <Text style={styles.legendText}>Start</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.legendDotOff]} />
                <Text style={styles.legendText}>Day off</Text>
              </View>
              {completionDate && (
                <Text style={styles.calendarSummary}>
                  {monthCount} {monthCount === 1 ? 'month' : 'months'} remaining
                </Text>
              )}
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Accomplished tasks</Text>
            <Text style={styles.taskCount}>{tasks.length}</Text>
          </View>

          {tasks.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: themeColors.surface }]}>
              <Text style={[styles.emptyTitle, { color: themeColors.textSecondary }]}>No accomplished tasks yet</Text>
              <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>
                Tap or hold a calendar date to record what you accomplished.
              </Text>
            </View>
          ) : (
            <View style={styles.taskList}>
              {tasks.map((task) => (
                <View key={task.id} style={[styles.taskCard, { backgroundColor: themeColors.surface }]}>
                  <View style={styles.taskAccent} />
                  <View style={styles.taskContent}>
                    <Text style={[styles.taskTitle, { color: themeColors.text }]}>{task.title}</Text>
                    <Text style={styles.taskDate}>{formatDate(task.date, task.dateKey)}</Text>
                    {task.hours > 0 && (
                      <Text style={styles.taskHours}>{task.hours} hrs</Text>
                    )}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${task.title}`}
                    onPress={() => deleteTask(task.id)}
                    hitSlop={10}
                    style={styles.deleteButton}
                  >
                    <Text style={styles.deleteText}>×</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <Modal
        animationType="fade"
        transparent
        visible={taskModalVisible}
        onRequestClose={() => setTaskModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalKeyboardView}
          >
            <View style={[styles.taskModalCard, { backgroundColor: themeColors.surface }]}>
              <Text style={styles.modalEyebrow}>ACCOMPLISHED TASK</Text>
              <Text style={[styles.modalDate, { color: themeColors.text }]}>
                {selectedDate
                  ? new Intl.DateTimeFormat('en-US', {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                    }).format(selectedDate)
                  : ''}
              </Text>
              <TextInput
                value={calendarTaskDraft}
                onChangeText={setCalendarTaskDraft}
                placeholder="What did you accomplish?"
                placeholderTextColor="#94A3B8"
                multiline
                autoFocus
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: themeColors.background,
                    borderColor: isDark ? '#475569' : '#E2E8F0',
                    color: themeColors.text,
                  },
                ]}
                textAlignVertical="top"
              />
              <View style={styles.modalHoursRow}>
                <Text style={styles.modalHoursLabel}>Hours worked</Text>
                <TextInput
                  value={calendarTaskHours}
                  onChangeText={setCalendarTaskHours}
                  keyboardType="decimal-pad"
                  style={[
                    styles.modalHoursInput,
                    {
                      backgroundColor: themeColors.background,
                      borderColor: isDark ? '#475569' : '#E2E8F0',
                      color: themeColors.text,
                    },
                  ]}
                  accessibilityLabel="Hours worked"
                />
              </View>
              {selectedDate &&
                tasks
                  .filter(
                    (task) =>
                      (task.dateKey ?? toDateKey(new Date(task.date))) ===
                      toDateKey(selectedDate),
                  )
                  .map((task) => (
                    <View key={task.id} style={styles.modalTaskRow}>
                      <View style={styles.modalTaskContent}>
                        <Text style={[styles.modalTaskTitle, { color: themeColors.text }]}>{task.title}</Text>
                        {task.hours > 0 && (
                          <Text style={styles.modalTaskHours}>{task.hours} hrs</Text>
                        )}
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${task.title}`}
                        onPress={() => deleteTask(task.id)}
                        hitSlop={8}
                      >
                        <Text style={styles.modalDeleteText}>×</Text>
                      </Pressable>
                    </View>
                  ))}
              <View style={styles.modalActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setTaskModalVisible(false)}
                  style={styles.modalCancelButton}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={
                    !calendarTaskDraft.trim() ||
                    !Number.isFinite(Number.parseFloat(calendarTaskHours)) ||
                    Number.parseFloat(calendarTaskHours) <= 0
                  }
                  onPress={saveCalendarTask}
                  style={[
                    styles.modalSaveButton,
                    (!calendarTaskDraft.trim() ||
                      !Number.isFinite(Number.parseFloat(calendarTaskHours)) ||
                      Number.parseFloat(calendarTaskHours) <= 0) &&
                      styles.modalSaveButtonDisabled,
                  ]}
                >
                  <Text style={styles.modalSaveText}>Save task</Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F7FB',
  },
  keyboardView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 56,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  eyebrow: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
    marginBottom: 3,
  },
  title: {
    color: '#0F172A',
    fontSize: 28,
    fontWeight: '800',
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: '#E8F0FF',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  avatarText: {
    color: '#2F66D0',
    fontSize: 13,
    fontWeight: '800',
  },
  themeToggle: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  themeToggleIcon: {
    fontSize: 21,
  },
  hoursCard: {
    backgroundColor: '#2F66D0',
    borderRadius: 20,
    marginBottom: 26,
    padding: 20,
  },
  hoursRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cardLabel: {
    color: '#DCE7FF',
    fontSize: 14,
    fontWeight: '600',
  },
  hoursValue: {
    color: '#FFFFFF',
    fontSize: 42,
    fontWeight: '800',
    lineHeight: 48,
  },
  hoursBadge: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  hoursBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 999,
    height: 7,
    marginTop: 14,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    height: 7,
  },
  progressLabel: {
    color: '#E7EEFF',
    fontSize: 12,
    marginTop: 8,
  },
  completedHoursLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 8,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
  },
  draftLabel: {
    color: '#64748B',
    fontSize: 13,
  },
  hoursInputRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
  },
  hoursInput: {
    color: '#FFFFFF',
    fontSize: 42,
    fontWeight: '800',
    lineHeight: 48,
    minWidth: 72,
    paddingHorizontal: 0,
  },
  hoursUnit: {
    color: '#DCE7FF',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 5,
  },
  scheduleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 28,
    padding: 14,
  },
  scheduleSettings: {
    marginBottom: 12,
  },
  calendarActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  calendarActionButton: {
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 9,
  },
  calendarActionButtonActive: {
    backgroundColor: '#E8F0FF',
  },
  calendarActionText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '800',
  },
  calendarActionTextActive: {
    color: '#2563EB',
  },
  startDateText: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 8,
  },
  compactInput: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '800',
    height: 40,
    textAlign: 'center',
    width: 62,
  },
  weekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  weekdayChip: {
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  weekdayChipActive: {
    backgroundColor: '#2F66D0',
  },
  weekdayText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '800',
  },
  weekdayTextActive: {
    color: '#FFFFFF',
  },
  calendarHeader: {
    alignItems: 'center',
    borderTopColor: '#EDF2F7',
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  monthButton: {
    alignItems: 'center',
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  monthButtonText: {
    color: '#2F66D0',
    fontSize: 28,
    lineHeight: 32,
  },
  monthLabel: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '800',
  },
  weekdayLabels: {
    flexDirection: 'row',
    marginTop: 8,
  },
  weekdayLabel: {
    color: '#94A3B8',
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDay: {
    alignItems: 'center',
    borderRadius: 18,
    height: 48,
    justifyContent: 'center',
    maxWidth: '14.285%',
    width: '14.285%',
  },
  calendarDayOutside: {
    opacity: 0.28,
  },
  calendarDayToday: {
    borderColor: '#77A0E8',
    borderWidth: 1,
  },
  calendarDayOff: {
    backgroundColor: '#FEE2E2',
  },
  calendarDayStart: {
    backgroundColor: '#16A34A',
  },
  calendarDayWork: {
    backgroundColor: '#DBEAFE',
  },
  calendarDayText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  calendarDayTextWork: {
    color: '#2563EB',
  },
  calendarDayTextStart: {
    color: '#FFFFFF',
  },
  calendarDayTextOutside: {
    color: '#94A3B8',
  },
  calendarDayTextOff: {
    color: '#DC2626',
  },
  calendarLegend: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  legendItem: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  legendDot: {
    borderRadius: 5,
    height: 10,
    marginRight: 6,
    width: 10,
  },
  legendDotOff: {
    backgroundColor: '#FCA5A5',
  },
  legendDotWork: {
    backgroundColor: '#93C5FD',
  },
  legendDotStart: {
    backgroundColor: '#16A34A',
  },
  legendText: {
    color: '#64748B',
    fontSize: 12,
  },
  calendarSummary: {
    color: '#2F66D0',
    fontSize: 12,
    fontWeight: '800',
  },
  draftCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 28,
    padding: 14,
  },
  taskInput: {
    color: '#0F172A',
    fontSize: 16,
    minHeight: 88,
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: '#2F66D0',
    borderRadius: 12,
    marginTop: 10,
    paddingVertical: 13,
  },
  saveButtonPressed: {
    opacity: 0.82,
  },
  saveButtonDisabled: {
    backgroundColor: '#CBD5E1',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  taskCount: {
    backgroundColor: '#E8EDF6',
    borderRadius: 10,
    color: '#475569',
    fontSize: 12,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  calendarTaskDot: {
    backgroundColor: '#7C3AED',
    borderColor: '#FFFFFF',
    borderRadius: 4,
    borderWidth: 1,
    bottom: 5,
    height: 8,
    position: 'absolute',
    width: 8,
  },
  modalBackdrop: {
    backgroundColor: 'rgba(15,23,42,0.45)',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalKeyboardView: {
    width: '100%',
  },
  taskModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
  },
  modalEyebrow: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  modalDate: {
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
  },
  modalInput: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderRadius: 12,
    borderWidth: 1,
    color: '#0F172A',
    fontSize: 15,
    marginTop: 14,
    minHeight: 96,
    padding: 12,
  },
  modalHoursRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  modalHoursLabel: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '700',
  },
  modalHoursInput: {
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 15,
    fontWeight: '800',
    height: 42,
    textAlign: 'center',
    width: 76,
  },
  modalTaskRow: {
    alignItems: 'center',
    borderBottomColor: '#EDF2F7',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  modalTaskContent: {
    flex: 1,
  },
  modalTaskTitle: {
    color: '#334155',
    fontSize: 14,
  },
  modalTaskHours: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 3,
  },
  modalDeleteText: {
    color: '#94A3B8',
    fontSize: 22,
    paddingHorizontal: 8,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  modalCancelButton: {
    alignItems: 'center',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    flex: 1,
    paddingVertical: 13,
  },
  modalCancelText: {
    color: '#475569',
    fontSize: 15,
    fontWeight: '800',
  },
  modalSaveButton: {
    alignItems: 'center',
    backgroundColor: '#2F66D0',
    borderRadius: 12,
    flex: 1,
    paddingVertical: 13,
  },
  modalSaveButtonDisabled: {
    backgroundColor: '#CBD5E1',
  },
  modalSaveText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  taskList: {
    gap: 10,
  },
  taskCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    flexDirection: 'row',
    minHeight: 82,
    overflow: 'hidden',
  },
  taskAccent: {
    backgroundColor: '#77A0E8',
    width: 5,
  },
  taskContent: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  taskTitle: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
  },
  taskDate: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 6,
  },
  taskHours: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 4,
  },
  deleteButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    marginRight: 4,
    marginTop: 6,
    width: 44,
  },
  deleteText: {
    color: '#94A3B8',
    fontSize: 24,
    lineHeight: 24,
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  emptyTitle: {
    color: '#334155',
    fontSize: 15,
    fontWeight: '700',
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    textAlign: 'center',
  },
});
