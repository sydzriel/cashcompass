import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AICoachChatModal from '../../components/AICoachChatModal';
import AppBackground from '../../components/AppBackground';
import InteractivePieChart from '../../components/InteractivePieChart';
import {
  getCategoryColor,
  MONTH_NAMES_FULL,
  MONTH_NAMES_SHORT,
  parseItemDate,
  useApp,
} from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export default function InsightsScreen() {
  const {
    isHydrated,
    incomes,
    expenses,
    recurringExpenses,
    impulseItems,
    totalIncome: allTotalIncome,
    totalExpenses: allTotalExpenses,
    leftThisMonth: allLeftThisMonth,
    totalResistedSavings,
    dailyBudgetLimit,
    goals,
    addGoal,
    addGoalContribution,
    deleteGoal,
  } = useApp();
  const { language, t } = useLanguage();
  const isBM = language === 'BM';

  const [timeTab, setTimeTab] = useState('month'); // 'week' | 'month' | 'all'
  const [periodOffset, setPeriodOffset] = useState(0);
  const [categoryTab, setCategoryTab] = useState('expenses'); // 'expenses' | 'income'
  const [selectedPieCategory, setSelectedPieCategory] = useState(null);
  const [isCoachModalOpen, setIsCoachModalOpen] = useState(false);

  // Add Goal Modal State
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalSaved, setGoalSaved] = useState('');

  // Manage / Manual Savings Goal Modal State
  const [selectedGoalId, setSelectedGoalId] = useState(null);
  const [goalDeltaMode, setGoalDeltaMode] = useState('add'); // 'add' | 'withdraw'
  const [goalDeltaAmount, setGoalDeltaAmount] = useState('');

  const selectedGoal = useMemo(
    () => goals.find((g) => g.id === selectedGoalId) || null,
    [goals, selectedGoalId]
  );

  const now = useMemo(() => new Date(), []);

  // Compute active period bounds & label
  const periodInfo = useMemo(() => {
    if (timeTab === 'week') {
      const today = startOfDay(now);
      const dayOfWeek = today.getDay(); // 0 = Sun
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - dayOfWeek + periodOffset * 7);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);

      const startLabel = `${weekStart.getDate()} ${MONTH_NAMES_SHORT[weekStart.getMonth()]}`;
      const endLabel = `${weekEnd.getDate()} ${MONTH_NAMES_SHORT[weekEnd.getMonth()]} ${weekEnd.getFullYear()}`;
      const elapsedDays =
        periodOffset === 0
          ? Math.max(1, dayOfWeek + 1)
          : periodOffset < 0
            ? 7
            : 1;

      return {
        label: `${startLabel} – ${endLabel}`,
        start: weekStart,
        end: weekEnd,
        daysCount: elapsedDays,
      };
    }

    if (timeTab === 'month') {
      const targetDate = new Date(now.getFullYear(), now.getMonth() + periodOffset, 1);
      const targetYear = targetDate.getFullYear();
      const targetMonth = targetDate.getMonth();
      const monthStart = new Date(targetYear, targetMonth, 1);
      const monthEnd = new Date(targetYear, targetMonth + 1, 0);
      const isCurrentMonth =
        targetYear === now.getFullYear() && targetMonth === now.getMonth();

      return {
        label: `${MONTH_NAMES_FULL[targetMonth]} ${targetYear}`,
        start: monthStart,
        end: monthEnd,
        targetYear,
        targetMonth,
        daysCount: isCurrentMonth ? Math.max(1, now.getDate()) : monthEnd.getDate(),
      };
    }

    // 'all'
    const allDates = [...incomes, ...expenses, ...recurringExpenses].map(parseItemDate);
    let spanDays = Math.max(1, now.getDate());
    if (allDates.length > 0) {
      const minMs = Math.min(...allDates.map((d) => startOfDay(d).getTime()));
      const maxMs = Math.max(startOfDay(now).getTime(), ...allDates.map((d) => startOfDay(d).getTime()));
      spanDays = Math.max(1, Math.round((maxMs - minMs) / (1000 * 60 * 60 * 24)) + 1);
    }

    return {
      label: t('tab_all_time'),
      start: null,
      end: null,
      daysCount: spanDays,
    };
  }, [timeTab, periodOffset, now, incomes, expenses, recurringExpenses, t]);

  const filterByPeriod = useCallback(
    (items) => {
      if (timeTab === 'all') return items;
      return items.filter((item) => {
        const d = startOfDay(parseItemDate(item));
        return d >= periodInfo.start && d <= periodInfo.end;
      });
    },
    [timeTab, periodInfo.start, periodInfo.end]
  );

  const periodIncomes = useMemo(() => filterByPeriod(incomes), [incomes, filterByPeriod]);
  const periodRegularExpenses = useMemo(() => filterByPeriod(expenses), [expenses, filterByPeriod]);
  const periodRecurringExpenses = useMemo(
    () => filterByPeriod(recurringExpenses),
    [recurringExpenses, filterByPeriod]
  );

  const periodIncomeTotal = useMemo(
    () => periodIncomes.reduce((sum, it) => sum + it.amount, 0),
    [periodIncomes]
  );
  const periodRegularTotal = useMemo(
    () => periodRegularExpenses.reduce((sum, it) => sum + it.amount, 0),
    [periodRegularExpenses]
  );
  const periodRecurringTotal = useMemo(
    () => periodRecurringExpenses.reduce((sum, it) => sum + it.amount, 0),
    [periodRecurringExpenses]
  );
  const periodExpenseTotal = periodRegularTotal + periodRecurringTotal;
  const periodNetBalance = periodIncomeTotal - periodExpenseTotal;

  const savingsRate =
    periodIncomeTotal > 0
      ? Math.max(0, Math.min(100, Math.round(((periodIncomeTotal - periodExpenseTotal) / periodIncomeTotal) * 100)))
      : 0;

  // Build Category Breakdown for Pie Chart (Expenses or Income)
  const categoryBreakdown = useMemo(() => {
    const sourceItems =
      categoryTab === 'income'
        ? periodIncomes
        : [...periodRecurringExpenses, ...periodRegularExpenses];

    const map = {};
    sourceItems.forEach((item) => {
      const cat = item.category || item.title || 'Other';
      if (!map[cat]) {
        map[cat] = {
          name: cat,
          emoji: item.emoji || '💸',
          amount: 0,
          count: 0,
          color: getCategoryColor(cat),
        };
      }
      map[cat].amount += item.amount;
      map[cat].count += 1;
    });

    const grandTotal = Object.values(map).reduce((sum, c) => sum + c.amount, 0);

    return Object.values(map)
      .map((c) => ({
        ...c,
        percentage: grandTotal > 0 ? Math.round((c.amount / grandTotal) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [categoryTab, periodIncomes, periodRecurringExpenses, periodRegularExpenses]);

  const activeCategoryTotal = categoryTab === 'income' ? periodIncomeTotal : periodExpenseTotal;

  // Expense-only breakdown for Highlights & Observations
  const expenseCategoriesForHighlights = useMemo(() => {
    const allPeriodExp = [...periodRecurringExpenses, ...periodRegularExpenses];
    const map = {};
    allPeriodExp.forEach((item) => {
      const cat = item.category || item.title || 'Other';
      if (!map[cat]) {
        map[cat] = { name: cat, emoji: item.emoji || '💸', amount: 0, count: 0 };
      }
      map[cat].amount += item.amount;
      map[cat].count += 1;
    });
    const total = Object.values(map).reduce((s, c) => s + c.amount, 0);
    return Object.values(map)
      .map((c) => ({
        ...c,
        percentage: total > 0 ? Math.round((c.amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [periodRecurringExpenses, periodRegularExpenses]);

  const topExpenseCategory = expenseCategoriesForHighlights[0] || null;

  const biggestExpenseItem = useMemo(() => {
    const allPeriodExp = [...periodRecurringExpenses, ...periodRegularExpenses];
    if (allPeriodExp.length === 0) return null;
    return allPeriodExp.reduce((max, item) => (item.amount > max.amount ? item : max), allPeriodExp[0]);
  }, [periodRecurringExpenses, periodRegularExpenses]);

  const avgDailySpend = periodExpenseTotal / Math.max(1, periodInfo.daysCount);
  const variableAvgDaily = periodRegularTotal / Math.max(1, periodInfo.daysCount);
  const isWithinDailyLimit = variableAvgDaily <= dailyBudgetLimit;

  const resistedCount = useMemo(
    () => impulseItems.filter((it) => it.status === 'resisted').length,
    [impulseItems]
  );

  // Fixed vs Variable Ratios
  const fixedPercent =
    periodExpenseTotal > 0 ? Math.round((periodRecurringTotal / periodExpenseTotal) * 100) : 0;
  const variablePercent = periodExpenseTotal > 0 ? Math.max(0, 100 - fixedPercent) : 0;

  // 6-Month Income vs Expenses History
  const sixMonthSeries = useMemo(() => {
    const anchorYear =
      timeTab === 'month' && periodInfo.targetYear !== undefined
        ? periodInfo.targetYear
        : now.getFullYear();
    const anchorMonth =
      timeTab === 'month' && periodInfo.targetMonth !== undefined
        ? periodInfo.targetMonth
        : now.getMonth();

    const list = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(anchorYear, anchorMonth - offset, 1);
      const mIdx = d.getMonth();
      const y = d.getFullYear();

      const incSum = incomes
        .filter((it) => {
          const pd = parseItemDate(it);
          return pd.getMonth() === mIdx && pd.getFullYear() === y;
        })
        .reduce((s, it) => s + it.amount, 0);

      const expSum = [...expenses, ...recurringExpenses]
        .filter((it) => {
          const pd = parseItemDate(it);
          return pd.getMonth() === mIdx && pd.getFullYear() === y;
        })
        .reduce((s, it) => s + it.amount, 0);

      list.push({
        label: MONTH_NAMES_SHORT[mIdx],
        income: incSum,
        expense: expSum,
        isFocus: offset === 0,
      });
    }
    return list;
  }, [timeTab, periodInfo, now, incomes, expenses, recurringExpenses]);

  const maxChartValue = useMemo(() => {
    const allVals = sixMonthSeries.flatMap((m) => [m.income, m.expense]);
    const maxV = Math.max(...allVals);
    return maxV > 0 ? maxV : 100;
  }, [sixMonthSeries]);

  // Smart Practical Financial Observations
  const smartObservations = useMemo(() => {
    const notes = [];

    if (periodExpenseTotal === 0 && periodIncomeTotal === 0) {
      notes.push(
        isBM
          ? 'Tiada transaksi direkodkan untuk tempoh ini lagi. Tambah perbelanjaan atau pendapatan untuk melihat analisis pintar.'
          : 'No transactions recorded for this period yet. Log an expense or income to unlock tailored observations.'
      );
      return notes;
    }

    if (topExpenseCategory) {
      notes.push(
        isBM
          ? `${topExpenseCategory.emoji} ${topExpenseCategory.name} ialah kategori belanja terbesar anda (${topExpenseCategory.percentage}%, RM${topExpenseCategory.amount.toFixed(0)}).`
          : `${topExpenseCategory.emoji} ${topExpenseCategory.name} is your largest spending driver at ${topExpenseCategory.percentage}% (RM${topExpenseCategory.amount.toFixed(0)}).`
      );
    }

    if (periodRegularTotal > 0) {
      if (isWithinDailyLimit) {
        notes.push(
          isBM
            ? `✅ Purata belanja harian anda (RM${variableAvgDaily.toFixed(2)}/hari) berada dalam had harian RM${dailyBudgetLimit.toFixed(0)}.`
            : `✅ Your daily discretionary pace (RM${variableAvgDaily.toFixed(2)}/day) is safely within your RM${dailyBudgetLimit.toFixed(0)} daily limit.`
        );
      } else {
        notes.push(
          isBM
            ? `⚠️ Purata belanja harian (RM${variableAvgDaily.toFixed(2)}/hari) melebihi had harian RM${dailyBudgetLimit.toFixed(0)}. Cuba tangguh pembelian kehendak.`
            : `⚠️ Daily discretionary pace (RM${variableAvgDaily.toFixed(2)}/day) exceeds your RM${dailyBudgetLimit.toFixed(0)} limit. Consider using 48h Chill Lock.`
        );
      }
    }

    if (periodIncomeTotal > 0 && fixedPercent > 50) {
      notes.push(
        isBM
          ? `📌 Komitmen tetap merangkumi ${fixedPercent}% daripada perbelanjaan — semak langganan atau bil untuk lebih ruang tunai.`
          : `📌 Fixed commitments account for ${fixedPercent}% of spending — reviewing subscriptions could free up extra monthly room.`
      );
    } else if (resistedCount > 0) {
      notes.push(
        isBM
          ? `🛡️ Anda telah berjaya menahan ${resistedCount} pembelian impuls dan menjimatkan RM${totalResistedSavings.toFixed(0)}!`
          : `🛡️ You resisted ${resistedCount} impulse urge${resistedCount > 1 ? 's' : ''}, saving RM${totalResistedSavings.toFixed(0)} with Chill Lock!`
      );
    }

    return notes;
  }, [
    isBM,
    periodExpenseTotal,
    periodIncomeTotal,
    topExpenseCategory,
    periodRegularTotal,
    isWithinDailyLimit,
    variableAvgDaily,
    dailyBudgetLimit,
    fixedPercent,
    resistedCount,
    totalResistedSavings,
  ]);

  const handleTimeTabChange = (nextTab) => {
    setTimeTab(nextTab);
    setPeriodOffset(0);
    setSelectedPieCategory(null);
  };

  const handleSaveGoal = () => {
    const parsedTarget = parseFloat(goalTarget);
    const parsedSaved = parseFloat(goalSaved) || 0;
    if (!goalTitle.trim() || isNaN(parsedTarget) || parsedTarget <= 0) {
      const msg = isBM
        ? 'Sila masukkan nama matlamat dan jumlah sasaran yang sah.'
        : 'Please enter a goal name and valid target amount.';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert(t('goals_title'), msg);
      return;
    }

    addGoal({
      title: goalTitle.trim(),
      emoji: '🎯',
      targetAmount: parsedTarget,
      savedAmount: parsedSaved,
      monthlyTarget: Math.max(50, Math.round(parsedTarget / 6)),
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalSaved('');
    setIsGoalModalOpen(false);
  };

  const handleGoalPress = (goal) => {
    setSelectedGoalId(goal.id);
    setGoalDeltaMode('add');
    setGoalDeltaAmount('');
  };

  const handleApplyGoalSavings = () => {
    if (!selectedGoal) return;
    const parsed = parseFloat(goalDeltaAmount);
    if (isNaN(parsed) || parsed <= 0) {
      const msg = isBM
        ? 'Sila masukkan jumlah yang sah.'
        : 'Please enter a valid amount greater than 0.';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert(t('goals_title'), msg);
      return;
    }

    const signedDelta = goalDeltaMode === 'withdraw' ? -parsed : parsed;
    addGoalContribution(selectedGoal.id, signedDelta);
    setGoalDeltaAmount('');
    setSelectedGoalId(null);
  };

  const handleDeleteSelectedGoal = () => {
    if (!selectedGoal) return;
    const targetId = selectedGoal.id;
    const targetTitle = selectedGoal.title;

    const doDelete = () => {
      deleteGoal(targetId);
      setSelectedGoalId(null);
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Delete goal "${targetTitle}"?`)) {
        doDelete();
      }
    } else {
      Alert.alert(
        t('delete_goal_btn'),
        isBM
          ? `Adakah anda pasti mahu memadam "${targetTitle}"?`
          : `Are you sure you want to delete "${targetTitle}"?`,
        [
          { text: t('cancel'), style: 'cancel' },
          { text: t('delete_action'), style: 'destructive', onPress: doDelete },
        ]
      );
    }
  };

  return (
    <AppBackground opacity={1.0} style={styles.gradientContainer}>
      <SafeAreaView style={styles.container}>
        {!isHydrated ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color="#9264ff" />
            <Text style={styles.loadingText}>{t('loading_finances')}</Text>
          </View>
        ) : (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Top Header: Title + Prestigious "Talk to Coach" Button */}
            <View style={styles.topHeader}>
              <View>
                <Text style={styles.screenTitle}>{t('insights_title')}</Text>
              </View>

              <TouchableOpacity
                style={styles.coachButton}
                activeOpacity={0.8}
                onPress={() => setIsCoachModalOpen(true)}
              >
                <LinearGradient
                  colors={['#F4EDFF', '#FFFFFF']}
                  style={styles.coachGradient}
                >
                  <Text style={styles.coachButtonText}>{t('talk_to_coach')}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            {/* Segmented Tab: Weekly / Monthly / All-time */}
            <View style={styles.timeSegmentContainer}>
              <TouchableOpacity
                style={[
                  styles.timeSegmentButton,
                  timeTab === 'week' && styles.activeTimeSegment,
                ]}
                onPress={() => handleTimeTabChange('week')}
              >
                <Text
                  style={[
                    styles.timeSegmentText,
                    timeTab === 'week' && styles.activeTimeSegmentText,
                  ]}
                  numberOfLines={1}
                >
                  {t('tab_week')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.timeSegmentButton,
                  timeTab === 'month' && styles.activeTimeSegment,
                ]}
                onPress={() => handleTimeTabChange('month')}
              >
                <Text
                  style={[
                    styles.timeSegmentText,
                    timeTab === 'month' && styles.activeTimeSegmentText,
                  ]}
                  numberOfLines={1}
                >
                  {t('tab_month')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.timeSegmentButton,
                  timeTab === 'all' && styles.activeTimeSegment,
                ]}
                onPress={() => handleTimeTabChange('all')}
              >
                <Text
                  style={[
                    styles.timeSegmentText,
                    timeTab === 'all' && styles.activeTimeSegmentText,
                  ]}
                  numberOfLines={1}
                >
                  {t('tab_all_time')}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Date Navigator */}
            <View style={styles.dateNavigator}>
              <TouchableOpacity
                disabled={timeTab === 'all'}
                onPress={() => {
                  setPeriodOffset((p) => p - 1);
                  setSelectedPieCategory(null);
                }}
                hitSlop={12}
                style={{ opacity: timeTab === 'all' ? 0.25 : 1 }}
              >
                <Ionicons name="chevron-back" size={18} color="#666666" />
              </TouchableOpacity>

              <Text style={styles.dateNavigatorText} numberOfLines={1}>
                {periodInfo.label}
              </Text>

              <TouchableOpacity
                disabled={timeTab === 'all' || periodOffset >= 0}
                onPress={() => {
                  setPeriodOffset((p) => Math.min(0, p + 1));
                  setSelectedPieCategory(null);
                }}
                hitSlop={12}
                style={{ opacity: timeTab === 'all' || periodOffset >= 0 ? 0.25 : 1 }}
              >
                <Ionicons name="chevron-forward" size={18} color="#666666" />
              </TouchableOpacity>
            </View>

            {/* Money Kept Card */}
            <View style={styles.card}>
              <Text style={styles.cardSubLabel}>{t('money_kept')}</Text>
              <Text
                style={[
                  styles.mainAmount,
                  periodNetBalance < 0 && { color: '#EF4444' },
                ]}
              >
                {periodNetBalance < 0
                  ? `-RM${Math.abs(periodNetBalance).toFixed(2)}`
                  : `RM${periodNetBalance.toFixed(2)}`}
              </Text>
              <View style={styles.savingsRateRow}>
                <Text style={styles.savingsRateLabel}>{t('savings_rate')}</Text>
                <Text style={styles.savingsRateValue}>{savingsRate}%</Text>
              </View>
              <View style={styles.progressBarBackground}>
                <View
                  style={[
                    styles.progressBarFill,
                    { width: `${savingsRate}%` },
                  ]}
                />
              </View>
            </View>

            {/* Where it goes: Interactive Pie Chart + Category Breakdown */}
            <View style={styles.card}>
              <View style={styles.goalsHeaderRow}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {t('where_it_goes')}
                </Text>
                <View style={styles.miniSegmentContainer}>
                  <TouchableOpacity
                    style={[
                      styles.miniSegmentBtn,
                      categoryTab === 'expenses' && styles.activeMiniSegment,
                    ]}
                    onPress={() => {
                      setCategoryTab('expenses');
                      setSelectedPieCategory(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.miniSegmentText,
                        categoryTab === 'expenses' && styles.activeMiniSegmentText,
                      ]}
                    >
                      {t('filter_expense')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.miniSegmentBtn,
                      categoryTab === 'income' && styles.activeMiniSegment,
                    ]}
                    onPress={() => {
                      setCategoryTab('income');
                      setSelectedPieCategory(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.miniSegmentText,
                        categoryTab === 'income' && styles.activeMiniSegmentText,
                      ]}
                    >
                      {t('filter_income')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {categoryBreakdown.length === 0 ? (
                <View style={styles.emptyChartBox}>
                  <Text style={styles.emptyChartEmoji}>📊</Text>
                  <Text style={styles.emptyChartTitle}>{t('no_data_period')}</Text>
                  <Text style={styles.emptyChartDesc}>{t('no_data_period_desc')}</Text>
                </View>
              ) : (
                <>
                  {/* Interactive Pie Chart */}
                  <View style={styles.donutContainer}>
                    <InteractivePieChart
                      data={categoryBreakdown}
                      total={activeCategoryTotal}
                      selectedName={selectedPieCategory}
                      onSelectCategory={(item) =>
                        setSelectedPieCategory(item ? item.name : null)
                      }
                      centerLabel={
                        categoryTab === 'income'
                          ? t('total_received_label')
                          : t('total_spent_label')
                      }
                      centerSubLabel={
                        categoryTab === 'income'
                          ? t('income_sources')
                          : t('commitments_daily')
                      }
                      accentColor={categoryTab === 'income' ? '#10B981' : '#EF4444'}
                    />
                    <Text style={styles.chartHintText}>{t('tap_slice_hint')}</Text>
                  </View>

                  {/* Sorted Category Breakdown Rows */}
                  {categoryBreakdown.map((cat) => {
                    const isSelected = selectedPieCategory === cat.name;
                    return (
                      <TouchableOpacity
                        key={cat.name}
                        activeOpacity={0.75}
                        onPress={() =>
                          setSelectedPieCategory(isSelected ? null : cat.name)
                        }
                        style={[
                          styles.catItem,
                          isSelected && styles.catItemSelected,
                        ]}
                      >
                        <View style={styles.catInfoRow}>
                          <View style={[styles.itemLeft, { flex: 1, marginRight: 8 }]}>
                            <View style={[styles.dot, { backgroundColor: cat.color }]} />
                            <Text style={styles.catTitle} numberOfLines={1}>
                              {cat.emoji} {cat.name}
                            </Text>
                          </View>
                          <View style={styles.catRightRow}>
                            <Text style={styles.catPercent}>
                              {cat.percentage}% ({cat.count})
                            </Text>
                            <Text style={styles.catAmount}>
                              RM{cat.amount.toFixed(cat.amount % 1 === 0 ? 0 : 2)}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.catBarBg}>
                          <View
                            style={[
                              styles.catBarFill,
                              {
                                width: `${Math.max(4, cat.percentage)}%`,
                                backgroundColor: cat.color,
                              },
                            ]}
                          />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </>
              )}
            </View>

            {/* Spending Summary Metrics Grid */}
            <Text style={styles.sectionHeaderTitle}>{t('highlights_title')}</Text>

            <View style={styles.highlightsGrid}>
              <View style={styles.highlightBox}>
                <Text style={styles.hlBoxLabel}>{t('spent_per_day')}</Text>
                <Text style={styles.hlBoxValue}>RM{avgDailySpend.toFixed(2)}</Text>
                <Text style={styles.hlBoxSub}>
                  {t('daily_limit_label')}: RM{dailyBudgetLimit.toFixed(0)}
                </Text>
              </View>

              <View style={styles.highlightBox}>
                <Text style={styles.hlBoxLabel}>{t('budget_status')}</Text>
                <Text
                  style={[
                    styles.hlBoxValue,
                    {
                      fontSize: 15,
                      color:
                        periodRegularTotal === 0 || isWithinDailyLimit
                          ? '#10B981'
                          : '#EF4444',
                    },
                  ]}
                  numberOfLines={2}
                >
                  {periodRegularTotal === 0 || isWithinDailyLimit
                    ? t('within_limit')
                    : t('over_limit')}
                </Text>
                <Text style={styles.hlBoxSub}>
                  RM{variableAvgDaily.toFixed(2)} / day
                </Text>
              </View>

              <View style={styles.highlightBox}>
                <Text style={styles.hlBoxLabel}>{t('top_category')}</Text>
                <Text style={styles.hlBoxTitle} numberOfLines={1}>
                  {topExpenseCategory
                    ? `${topExpenseCategory.emoji} ${topExpenseCategory.name}`
                    : '—'}
                </Text>
                <Text style={styles.hlBoxSub}>
                  {topExpenseCategory
                    ? `${topExpenseCategory.percentage}% (RM${topExpenseCategory.amount.toFixed(0)})`
                    : t('no_daily_expenses')}
                </Text>
              </View>

              <View style={styles.highlightBox}>
                <Text style={styles.hlBoxLabel}>{t('biggest_expense')}</Text>
                <Text style={styles.hlBoxValue}>
                  {biggestExpenseItem
                    ? `RM${biggestExpenseItem.amount.toFixed(0)}`
                    : 'RM0'}
                </Text>
                <Text style={styles.hlBoxSub} numberOfLines={1}>
                  {biggestExpenseItem ? biggestExpenseItem.title : '—'}
                </Text>
              </View>

              <View style={styles.highlightBox}>
                <Text style={styles.hlBoxLabel}>{t('chill_resisted_title')}</Text>
                <Text style={[styles.hlBoxValue, { color: '#9264ff' }]}>
                  {resistedCount} {t('items_saved')}
                </Text>
                <Text style={styles.hlBoxSub}>
                  +RM{totalResistedSavings.toFixed(0)}
                </Text>
              </View>

              <View style={styles.highlightBox}>
                <Text style={styles.hlBoxLabel}>{t('total_spent_label')}</Text>
                <Text style={[styles.hlBoxValue, { color: '#EF4444' }]}>
                  RM{periodExpenseTotal.toFixed(0)}
                </Text>
                <Text style={styles.hlBoxSub}>
                  {periodRegularExpenses.length + periodRecurringExpenses.length}{' '}
                  {t('transactions_count_suffix')}
                </Text>
              </View>
            </View>

            {/* Smart Practical Financial Observations Card */}
            <View style={styles.card}>
              <View style={styles.chartHeaderRow}>
                <Text style={styles.cardTitle}>{t('smart_insights_title')}</Text>
                <Ionicons name="sparkles" size={18} color="#9264ff" />
              </View>
              {smartObservations.map((obs, idx) => (
                <View key={idx} style={styles.observationRow}>
                  <Text style={styles.observationText}>{obs}</Text>
                </View>
              ))}
            </View>

            {/* Fixed vs Variable Card */}
            <View style={styles.card}>
              <Text style={[styles.cardTitle, { marginBottom: 4 }]}>
                {t('fixed_vs_variable')}
              </Text>
              <View style={styles.fixedVariableBarBg}>
                {periodExpenseTotal > 0 ? (
                  <>
                    <View
                      style={[
                        styles.fixedBarFill,
                        { width: `${fixedPercent}%` },
                      ]}
                    />
                    <View
                      style={[
                        styles.variableBarFill,
                        { width: `${variablePercent}%` },
                      ]}
                    />
                  </>
                ) : null}
              </View>
              <View style={styles.fixedVariableLegendRow}>
                <View style={styles.fvLegendItem}>
                  <View style={styles.legendRow}>
                    <View style={[styles.dot, { backgroundColor: '#9264ff' }]} />
                    <Text style={styles.legendLabel}>
                      {t('fixed_commitments')} {fixedPercent}%
                    </Text>
                  </View>
                  <Text style={styles.fvAmount}>RM{periodRecurringTotal.toFixed(2)}</Text>
                </View>
                <View style={styles.fvLegendItem}>
                  <View style={styles.legendRow}>
                    <View style={[styles.dot, { backgroundColor: '#C4B5FD' }]} />
                    <Text style={styles.legendLabel}>
                      {t('variable_spending')} {variablePercent}%
                    </Text>
                  </View>
                  <Text style={styles.fvAmount}>RM{periodRegularTotal.toFixed(2)}</Text>
                </View>
              </View>
            </View>

            {/* Income vs Expenses 6-Month Chart Card */}
            <View style={styles.card}>
              <View style={styles.chartHeaderRow}>
                <Text style={styles.cardTitle}>{t('income_vs_expenses')}</Text>
                <Text style={styles.chartSubText}>{t('last_6_months')}</Text>
              </View>

              <View style={styles.incomeExpenseSummary}>
                <View>
                  <View style={styles.legendRow}>
                    <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
                    <Text style={styles.legendLabel}>{t('filter_income')}</Text>
                  </View>
                  <Text style={[styles.summaryValue, { color: '#10B981' }]}>
                    RM{periodIncomeTotal.toFixed(0)}
                  </Text>
                </View>
                <View>
                  <View style={styles.legendRow}>
                    <View style={[styles.dot, { backgroundColor: '#EF4444' }]} />
                    <Text style={styles.legendLabel}>{t('filter_expense')}</Text>
                  </View>
                  <Text style={[styles.summaryValue, { color: '#EF4444' }]}>
                    RM{periodExpenseTotal.toFixed(0)}
                  </Text>
                </View>
              </View>

              <View style={styles.barChartContainer}>
                <View style={styles.chartBaseline} />
                <View style={styles.barsRow}>
                  {sixMonthSeries.map((m) => {
                    const incH =
                      m.income > 0
                        ? Math.max(8, Math.round((m.income / maxChartValue) * 86))
                        : 4;
                    const expH =
                      m.expense > 0
                        ? Math.max(8, Math.round((m.expense / maxChartValue) * 86))
                        : 4;
                    return (
                      <View key={m.label} style={styles.barMonthGroup}>
                        <View style={styles.barPairRow}>
                          <View
                            style={[
                              styles.greenBar,
                              {
                                height: incH,
                                opacity: m.income > 0 ? 1 : 0.2,
                              },
                            ]}
                          />
                          <View
                            style={[
                              styles.redBar,
                              {
                                height: expH,
                                opacity: m.expense > 0 ? 1 : 0.2,
                              },
                            ]}
                          />
                        </View>
                        <Text
                          style={[
                            styles.barMonth,
                            m.isFocus && { fontWeight: '700', color: '#0D0E15' },
                          ]}
                        >
                          {m.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Goals Card */}
            <View style={styles.card}>
              <View style={styles.goalsHeaderRow}>
                <Text style={styles.cardTitle}>{t('goals_title')}</Text>
                <TouchableOpacity
                  style={styles.addGoalPill}
                  onPress={() => setIsGoalModalOpen(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.addGoalPillText}>{t('add_goal')}</Text>
                </TouchableOpacity>
              </View>

              {goals.length === 0 ? (
                <Text style={styles.emptyGoalsText}>{t('no_data_period_desc')}</Text>
              ) : (
                goals.map((goal) => {
                  const pct = Math.min(
                    100,
                    Math.round((goal.savedAmount / Math.max(1, goal.targetAmount)) * 100)
                  );
                  return (
                    <TouchableOpacity
                      key={goal.id}
                      style={styles.goalItemRow}
                      activeOpacity={0.8}
                      onPress={() => handleGoalPress(goal)}
                    >
                      <View style={styles.goalTopLine}>
                        <View style={[styles.itemLeft, { flex: 1, marginRight: 8 }]}>
                          <Text style={styles.emojiIcon}>{goal.emoji || '🎯'}</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.itemTitle} numberOfLines={1}>
                              {goal.title}
                            </Text>
                            <Text style={styles.itemSubtitle}>
                              RM{goal.savedAmount.toFixed(0)} {t('of_target')} RM
                              {goal.targetAmount.toFixed(0)} ({pct}%)
                            </Text>
                          </View>
                        </View>
                        <View style={styles.goalRight}>
                          <View style={styles.onTrackBadgeSmall}>
                            <Text style={styles.onTrackText}>
                              {goal.savedAmount >= goal.targetAmount
                                ? t('goal_completed')
                                : t('on_track')}
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={16}
                            color="#94A3B8"
                            style={{ marginLeft: 8 }}
                          />
                        </View>
                      </View>
                      <View style={[styles.catBarBg, { marginTop: 10 }]}>
                        <View
                          style={[
                            styles.catBarFill,
                            { width: `${pct}%`, backgroundColor: '#10B981' },
                          ]}
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          </ScrollView>
        )}

        {/* Add Goal Modal */}
        <Modal
          visible={isGoalModalOpen}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setIsGoalModalOpen(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalOverlay}
          >
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalHeaderTitle}>{t('add_goal_title')}</Text>
                <TouchableOpacity
                  onPress={() => setIsGoalModalOpen(false)}
                  style={styles.modalCloseBtn}
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.modalInput}
                placeholder={t('goal_name_placeholder')}
                placeholderTextColor="#94A3B8"
                value={goalTitle}
                onChangeText={setGoalTitle}
              />
              <TextInput
                style={styles.modalInput}
                placeholder={t('goal_target_placeholder')}
                placeholderTextColor="#94A3B8"
                keyboardType="decimal-pad"
                value={goalTarget}
                onChangeText={setGoalTarget}
              />
              <TextInput
                style={styles.modalInput}
                placeholder={t('goal_saved_placeholder')}
                placeholderTextColor="#94A3B8"
                keyboardType="decimal-pad"
                value={goalSaved}
                onChangeText={setGoalSaved}
              />

              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={handleSaveGoal}
                activeOpacity={0.85}
              >
                <Text style={styles.modalSaveBtnText}>{t('save_goal')}</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Manage / Manual Goal Savings Modal */}
        <Modal
          visible={!!selectedGoal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setSelectedGoalId(null)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalOverlay}
          >
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                  {selectedGoal?.emoji || '🎯'} {selectedGoal?.title || t('update_goal_savings')}
                </Text>
                <TouchableOpacity
                  onPress={() => setSelectedGoalId(null)}
                  style={styles.modalCloseBtn}
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              {selectedGoal && (
                <>
                  <View style={styles.goalProgressSummaryBox}>
                    <View style={styles.goalProgressTextRow}>
                      <Text style={styles.goalProgressLabel}>{t('current_saved')}</Text>
                      <Text style={styles.goalProgressValue}>
                        RM{selectedGoal.savedAmount.toFixed(2)} {t('of_target')} RM
                        {selectedGoal.targetAmount.toFixed(2)}
                      </Text>
                    </View>
                    <View style={styles.catBarBg}>
                      <View
                        style={[
                          styles.catBarFill,
                          {
                            width: `${Math.min(
                              100,
                              Math.round(
                                (selectedGoal.savedAmount / Math.max(1, selectedGoal.targetAmount)) *
                                  100
                              )
                            )}%`,
                            backgroundColor: '#10B981',
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={[styles.timeSegmentContainer, { backgroundColor: '#F1F5F9' }]}>
                    <TouchableOpacity
                      style={[
                        styles.timeSegmentButton,
                        goalDeltaMode === 'add' && styles.activeTimeSegment,
                      ]}
                      onPress={() => setGoalDeltaMode('add')}
                    >
                      <Text
                        style={[
                          styles.timeSegmentText,
                          goalDeltaMode === 'add' && styles.activeTimeSegmentText,
                        ]}
                      >
                        {t('add_savings_tab')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.timeSegmentButton,
                        goalDeltaMode === 'withdraw' && styles.activeTimeSegment,
                      ]}
                      onPress={() => setGoalDeltaMode('withdraw')}
                    >
                      <Text
                        style={[
                          styles.timeSegmentText,
                          goalDeltaMode === 'withdraw' && styles.activeTimeSegmentText,
                        ]}
                      >
                        {t('withdraw_savings_tab')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.goalAmountInputRow}>
                    <Text style={styles.goalCurrencyPrefix}>RM</Text>
                    <TextInput
                      style={styles.goalAmountInput}
                      placeholder={t('enter_amount_rm')}
                      placeholderTextColor="#94A3B8"
                      keyboardType="decimal-pad"
                      value={goalDeltaAmount}
                      onChangeText={setGoalDeltaAmount}
                      autoFocus={Platform.OS !== 'web'}
                    />
                  </View>

                  <View style={styles.quickAmountsRow}>
                    {['10', '25', '50', '100'].map((preset) => (
                      <TouchableOpacity
                        key={preset}
                        style={styles.quickAmountPill}
                        onPress={() => setGoalDeltaAmount(preset)}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.quickAmountPillText}>
                          {goalDeltaMode === 'withdraw' ? '-' : '+'}RM{preset}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <TouchableOpacity
                    style={styles.modalSaveBtn}
                    onPress={handleApplyGoalSavings}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.modalSaveBtnText}>{t('save_amount_btn')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteGoalBtn}
                    onPress={handleDeleteSelectedGoal}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.deleteGoalBtnText}>{t('delete_goal_btn')}</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* AI Financial Coach Live Chat Modal */}
        <AICoachChatModal
          visible={isCoachModalOpen}
          onClose={() => setIsCoachModalOpen(false)}
          totalIncome={allTotalIncome}
          totalExpenses={allTotalExpenses}
          leftThisMonth={allLeftThisMonth}
        />
      </SafeAreaView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  gradientContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  loadingState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666666',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 110,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#0D0E15',
  },
  coachButton: {
    borderRadius: 27,
    overflow: 'hidden',
    borderWidth: 0,
    borderColor: 'rgba(146, 100, 255, 0.25)',
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  coachGradient: {
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  coachButtonText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#9264ff',
  },
  timeSegmentContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 25,
    padding: 3,
    marginBottom: 14,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  timeSegmentButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 22,
  },
  activeTimeSegment: {
    backgroundColor: '#FFFFFF',
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  timeSegmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666666',
  },
  activeTimeSegmentText: {
    color: '#0D0E15',
    fontWeight: '700',
  },
  dateNavigator: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 27,
    marginBottom: 16,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  dateNavigatorText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
    marginHorizontal: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  cardSubLabel: {
    fontSize: 13,
    color: '#666666',
    marginBottom: 4,
  },
  mainAmount: {
    fontSize: 34,
    fontWeight: '800',
    color: '#0D0E15',
    marginBottom: 12,
  },
  savingsRateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  savingsRateLabel: {
    fontSize: 13,
    color: '#666666',
  },
  savingsRateValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D0E15',
  },
  progressBarBackground: {
    height: 7,
    backgroundColor: '#F1F5F9',
    borderRadius: 3.5,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 3.5,
  },
  goalsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 8,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#0D0E15',
    flexShrink: 1,
  },
  addGoalPill: {
    backgroundColor: '#F4EDFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 27,
  },
  addGoalPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9264ff',
  },
  emptyGoalsText: {
    fontSize: 13,
    color: '#666666',
    textAlign: 'center',
    paddingVertical: 12,
  },
  onTrackBadgeSmall: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  onTrackText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#16A34A',
  },
  goalItemRow: {
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 14,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    marginBottom: 10,
  },
  goalTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emojiIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0D0E15',
  },
  itemSubtitle: {
    fontSize: 12,
    color: '#666666',
    marginTop: 2,
  },
  goalRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  chartSubText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  incomeExpenseSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  legendLabel: {
    fontSize: 12,
    color: '#666666',
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0D0E15',
  },
  barChartContainer: {
    height: 126,
    justifyContent: 'flex-end',
    position: 'relative',
    marginTop: 8,
  },
  chartBaseline: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  barsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: '100%',
    paddingHorizontal: 4,
  },
  barMonthGroup: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
  },
  barPairRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginBottom: 8,
    gap: 3,
  },
  barMonth: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
  },
  greenBar: {
    width: 10,
    backgroundColor: '#10B981',
    borderRadius: 5,
  },
  redBar: {
    width: 10,
    backgroundColor: '#EF4444',
    borderRadius: 5,
  },
  miniSegmentContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    padding: 2,
  },
  miniSegmentBtn: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  activeMiniSegment: {
    backgroundColor: '#FFFFFF',
    borderWidth: 0,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  miniSegmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666666',
  },
  activeMiniSegmentText: {
    color: '#0D0E15',
  },
  donutContainer: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  chartHintText: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 8,
    fontWeight: '500',
  },
  emptyChartBox: {
    alignItems: 'center',
    paddingVertical: 26,
    paddingHorizontal: 12,
  },
  emptyChartEmoji: {
    fontSize: 30,
    marginBottom: 8,
  },
  emptyChartTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
    marginBottom: 4,
    textAlign: 'center',
  },
  emptyChartDesc: {
    fontSize: 13,
    color: '#666666',
    textAlign: 'center',
    lineHeight: 18,
  },
  catItem: {
    marginBottom: 10,
    padding: 8,
    borderRadius: 12,
  },
  catItemSelected: {
    backgroundColor: '#F8FAFC',
  },
  catInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  catTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0D0E15',
    flexShrink: 1,
  },
  catRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catPercent: {
    fontSize: 12,
    color: '#94A3B8',
    marginRight: 8,
  },
  catAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0D0E15',
  },
  catBarBg: {
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
  },
  catBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  sectionHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0D0E15',
    marginBottom: 12,
    marginTop: 4,
  },
  highlightsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  highlightBox: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  hlBoxLabel: {
    fontSize: 12,
    color: '#666666',
    marginBottom: 6,
  },
  hlBoxValue: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0D0E15',
  },
  hlBoxTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0D0E15',
    marginBottom: 2,
  },
  hlBoxSub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 3,
  },
  observationRow: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  observationText: {
    fontSize: 13,
    color: '#0D0E15',
    lineHeight: 19,
    fontWeight: '500',
  },
  fixedVariableBarBg: {
    height: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 5,
    flexDirection: 'row',
    overflow: 'hidden',
    marginVertical: 12,
  },
  fixedBarFill: {
    height: '100%',
    backgroundColor: '#9264ff',
  },
  variableBarFill: {
    height: '100%',
    backgroundColor: '#C4B5FD',
  },
  fixedVariableLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  fvLegendItem: {
    flex: 1,
  },
  fvAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
    marginTop: 2,
  },
  // Goal Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0D0E15',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '600',
    color: '#0D0E15',
    marginBottom: 12,
  },
  modalSaveBtn: {
    backgroundColor: '#9264ff',
    borderRadius: 27,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  modalSaveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  goalProgressSummaryBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  goalProgressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  goalProgressLabel: {
    fontSize: 12,
    color: '#666666',
    fontWeight: '500',
  },
  goalProgressValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D0E15',
  },
  goalAmountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 12,
  },
  goalCurrencyPrefix: {
    fontSize: 16,
    fontWeight: '700',
    color: '#9264ff',
    marginRight: 8,
  },
  goalAmountInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#0D0E15',
  },
  quickAmountsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  quickAmountPill: {
    flex: 1,
    backgroundColor: '#F4EDFF',
    borderRadius: 27,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAmountPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9264ff',
  },
  deleteGoalBtn: {
    backgroundColor: '#FEE2E2',
    borderRadius: 27,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  deleteGoalBtnText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '700',
  },
});
