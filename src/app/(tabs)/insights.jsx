import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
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
import NumericKeyboardAccessory, {
  getNumericAccessoryId,
} from '../../components/NumericKeyboardAccessory';
import SmoothTransitionView from '../../components/SmoothTransitionView';
import {
  getCategoryColor,
  MONTH_NAMES_FULL,
  MONTH_NAMES_SHORT,
  parseItemDate,
  useApp,
} from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatRM } from '../../utils/formatCurrency';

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
    spentToday,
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
          ? `${topExpenseCategory.emoji} ${topExpenseCategory.name} ialah kategori belanja terbesar anda (${topExpenseCategory.percentage}%, ${formatRM(topExpenseCategory.amount)}).`
          : `${topExpenseCategory.emoji} ${topExpenseCategory.name} is your largest spending driver at ${topExpenseCategory.percentage}% (${formatRM(topExpenseCategory.amount)}).`
      );
    }

    if (periodRegularTotal > 0) {
      if (isWithinDailyLimit) {
        notes.push(
          isBM
            ? `Purata belanja harian anda (${formatRM(variableAvgDaily)}/hari) berada dalam had harian ${formatRM(dailyBudgetLimit)}.`
            : `Daily discretionary pace (${formatRM(variableAvgDaily)}/day) is within your ${formatRM(dailyBudgetLimit)} daily limit.`
        );
      } else {
        notes.push(
          isBM
            ? `Purata belanja harian (${formatRM(variableAvgDaily)}/hari) melebihi had harian ${formatRM(dailyBudgetLimit)}. Pertimbang kunci Chill 48j.`
            : `Daily discretionary pace (${formatRM(variableAvgDaily)}/day) exceeds your ${formatRM(dailyBudgetLimit)} limit. Consider 48h Chill Lock.`
        );
      }
    }

    if (periodIncomeTotal > 0 && fixedPercent > 50) {
      notes.push(
        isBM
          ? `Komitmen tetap merangkumi ${fixedPercent}% daripada perbelanjaan — semak langganan untuk ruang tunai tambahan.`
          : `Fixed commitments account for ${fixedPercent}% of spending — reviewing subscriptions could free up extra monthly room.`
      );
    } else if (resistedCount > 0) {
      notes.push(
        isBM
          ? `Anda berjaya menahan ${resistedCount} pembelian impuls dan menjimatkan ${formatRM(totalResistedSavings)}.`
          : `You resisted ${resistedCount} impulse urge${resistedCount > 1 ? 's' : ''}, saving ${formatRM(totalResistedSavings)} with Chill Lock.`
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
    <AppBackground style={styles.gradientContainer}>
      <SafeAreaView style={styles.container}>
        {!isHydrated ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color="#8552FF" />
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
                <Text
                  style={styles.coachButtonText}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {t('talk_to_coach')}
                </Text>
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

            <SmoothTransitionView transitionKey={`${timeTab}-${periodOffset}`}>
              {/* Money Kept Card */}
              <View style={styles.card}>
              <Text style={styles.cardSubLabel}>{t('money_kept')}</Text>
              <Text
                style={[
                  styles.mainAmount,
                  periodNetBalance < 0 && { color: '#DC2626' },
                ]}
              >
                {formatRM(periodNetBalance, { sign: 'auto' })}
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
                      accentColor={categoryTab === 'income' ? '#047857' : '#DC2626'}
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
                          <View style={[styles.itemLeft, { flex: 1, minWidth: 0, marginRight: 8 }]}>
                            <View style={[styles.dot, { backgroundColor: cat.color }]} />
                            <Text style={styles.catEmoji}>{cat.emoji}</Text>
                            <Text
                              style={[
                                styles.catTitle,
                                isSelected && { color: '#8552FF', fontWeight: '700' },
                              ]}
                              numberOfLines={1}
                            >
                              {cat.name}
                            </Text>
                            {isSelected && (
                              <Ionicons
                                name="checkmark-circle"
                                size={15}
                                color="#8552FF"
                                style={{ marginLeft: 5 }}
                              />
                            )}
                          </View>
                          <View style={styles.catRightRow}>
                            <Text style={styles.catPercent}>
                              {cat.percentage}% ({cat.count})
                            </Text>
                            <Text style={styles.catAmount}>
                              {formatRM(cat.amount)}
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

            {/* Spending Summary Metrics (Unified Card) */}
            <View style={styles.card}>
              <Text style={[styles.cardTitle, { marginBottom: 14 }]}>
                {t('highlights_title')}
              </Text>

              <View style={styles.highlightsRow}>
                <View style={styles.highlightCell}>
                  <Text style={styles.hlBoxLabel}>{t('spent_per_day')}</Text>
                  <Text style={styles.hlBoxValue}>{formatRM(avgDailySpend)}</Text>
                  <Text style={styles.hlBoxSub}>
                    {t('daily_limit_label')}: {formatRM(dailyBudgetLimit)}
                  </Text>
                </View>

                <View style={styles.hlVerticalDivider} />

                <View style={styles.highlightCell}>
                  <Text style={styles.hlBoxLabel}>
                    {isBM ? 'Purata had harian' : 'Period daily pace'}
                  </Text>
                  <Text
                    style={[
                      styles.hlBoxValue,
                      {
                        fontSize: 15,
                        color:
                          periodRegularTotal === 0 || isWithinDailyLimit
                            ? '#047857'
                            : '#DC2626',
                      },
                    ]}
                    numberOfLines={2}
                  >
                    {periodRegularTotal === 0 || isWithinDailyLimit
                      ? isBM
                        ? 'Purata dalam had'
                        : 'Avg within limit'
                      : isBM
                        ? 'Purata melebihi had'
                        : 'Avg over limit'}
                  </Text>
                  <Text style={styles.hlBoxSub} numberOfLines={1}>
                    {formatRM(variableAvgDaily)} / {isBM ? 'hari' : 'day'}
                  </Text>
                  {periodOffset === 0 && (
                    <Text
                      style={[
                        styles.hlBoxSub,
                        spentToday > dailyBudgetLimit && {
                          color: '#DC2626',
                          fontWeight: '700',
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {isBM ? 'Hari ini' : 'Today'}: {formatRM(spentToday)}/
                      {formatRM(dailyBudgetLimit)}
                      {spentToday > dailyBudgetLimit
                        ? isBM
                          ? ' (lebih)'
                          : ' (over)'
                        : ''}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.hlHorizontalDivider} />

              <View style={styles.highlightsRow}>
                <View style={styles.highlightCell}>
                  <Text style={styles.hlBoxLabel}>{t('top_category')}</Text>
                  <Text style={styles.hlBoxTitle} numberOfLines={1}>
                    {topExpenseCategory
                      ? `${topExpenseCategory.emoji} ${topExpenseCategory.name}`
                      : '—'}
                  </Text>
                  <Text style={styles.hlBoxSub}>
                    {topExpenseCategory
                      ? `${topExpenseCategory.percentage}% (${formatRM(topExpenseCategory.amount)})`
                      : t('no_daily_expenses')}
                  </Text>
                </View>

                <View style={styles.hlVerticalDivider} />

                <View style={styles.highlightCell}>
                  <Text style={styles.hlBoxLabel}>{t('biggest_expense')}</Text>
                  <Text style={styles.hlBoxValue}>
                    {biggestExpenseItem ? formatRM(biggestExpenseItem.amount) : formatRM(0)}
                  </Text>
                  <Text style={styles.hlBoxSub} numberOfLines={1}>
                    {biggestExpenseItem ? biggestExpenseItem.title : '—'}
                  </Text>
                </View>
              </View>

              <View style={styles.hlHorizontalDivider} />

              <View style={styles.highlightsRow}>
                <View style={styles.highlightCell}>
                  <Text style={styles.hlBoxLabel}>{t('chill_resisted_title')}</Text>
                  <Text style={[styles.hlBoxValue, { color: '#8552FF' }]}>
                    {resistedCount} {t('items_saved')}
                  </Text>
                  <Text style={styles.hlBoxSub}>
                    +{formatRM(totalResistedSavings)}
                  </Text>
                </View>

                <View style={styles.hlVerticalDivider} />

                <View style={styles.highlightCell}>
                  <Text style={styles.hlBoxLabel}>{t('total_spent_label')}</Text>
                  <Text style={[styles.hlBoxValue, { color: '#DC2626' }]}>
                    {formatRM(periodExpenseTotal)}
                  </Text>
                  <Text style={styles.hlBoxSub}>
                    {periodRegularExpenses.length + periodRecurringExpenses.length}{' '}
                    {t('transactions_count_suffix')}
                  </Text>
                </View>
              </View>
            </View>

            {/* Smart Practical Financial Observations Card */}
            <View style={styles.card}>
              <View style={styles.chartHeaderRow}>
                <Text style={styles.cardTitle}>{t('smart_insights_title')}</Text>
                <Ionicons name="sparkles" size={18} color="#8552FF" />
              </View>
              {smartObservations.map((obs, idx) => (
                <View key={idx}>
                  {idx > 0 && <View style={styles.obsDivider} />}
                  <View style={styles.observationRow}>
                    <View style={styles.obsDot} />
                    <Text style={styles.observationText}>{obs}</Text>
                  </View>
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
                    <View style={[styles.dot, { backgroundColor: '#8552FF' }]} />
                    <Text style={styles.legendLabel}>
                      {t('fixed_commitments')} {fixedPercent}%
                    </Text>
                  </View>
                  <Text style={styles.fvAmount}>{formatRM(periodRecurringTotal)}</Text>
                </View>
                <View style={styles.fvLegendItem}>
                  <View style={styles.legendRow}>
                    <View style={[styles.dot, { backgroundColor: '#C4B5FD' }]} />
                    <Text style={styles.legendLabel}>
                      {t('variable_spending')} {variablePercent}%
                    </Text>
                  </View>
                  <Text style={styles.fvAmount}>{formatRM(periodRegularTotal)}</Text>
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
                  <Text style={[styles.summaryValue, { color: '#047857' }]}>
                    {formatRM(periodIncomeTotal)}
                  </Text>
                </View>
                <View>
                  <View style={styles.legendRow}>
                    <View style={[styles.dot, { backgroundColor: '#EF4444' }]} />
                    <Text style={styles.legendLabel}>{t('filter_expense')}</Text>
                  </View>
                  <Text style={[styles.summaryValue, { color: '#DC2626' }]}>
                    {formatRM(periodExpenseTotal)}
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
            </SmoothTransitionView>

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
                        <View style={[styles.itemLeft, { flex: 1, minWidth: 0, marginRight: 8 }]}>
                          <View style={styles.goalEmojiBadge}>
                            <Text style={styles.goalEmojiIcon}>{goal.emoji || '🎯'}</Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.itemTitle} numberOfLines={1}>
                              {goal.title}
                            </Text>
                            <Text style={styles.itemSubtitle}>
                              {formatRM(goal.savedAmount)} {t('of_target')}{' '}
                              {formatRM(goal.targetAmount)} ({pct}%)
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
                            color="#666666"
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
            keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}
            style={styles.modalOverlay}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />
            <View style={[styles.modalSheet, { maxHeight: '88%' }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalHeaderTitle}>{t('add_goal_title')}</Text>
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setIsGoalModalOpen(false);
                  }}
                  style={styles.modalCloseBtn}
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 16 }}
              >
                <TextInput
                  style={styles.modalInput}
                  placeholder={t('goal_name_placeholder')}
                  placeholderTextColor="#94A3B8"
                  value={goalTitle}
                  onChangeText={setGoalTitle}
                  returnKeyType="done"
                />
                <TextInput
                  style={styles.modalInput}
                  placeholder={t('goal_target_placeholder')}
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                  inputAccessoryViewID={getNumericAccessoryId('cc-insights-add-goal-num')}
                  value={goalTarget}
                  onChangeText={setGoalTarget}
                />
                <TextInput
                  style={styles.modalInput}
                  placeholder={t('goal_saved_placeholder')}
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                  inputAccessoryViewID={getNumericAccessoryId('cc-insights-add-goal-num')}
                  value={goalSaved}
                  onChangeText={setGoalSaved}
                />

                <TouchableOpacity
                  style={styles.modalSaveBtn}
                  onPress={() => {
                    Keyboard.dismiss();
                    handleSaveGoal();
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.modalSaveBtnText}>{t('save_goal')}</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
          <NumericKeyboardAccessory nativeID="cc-insights-add-goal-num" />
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
            keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}
            style={styles.modalOverlay}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />
            <View style={[styles.modalSheet, { maxHeight: '90%' }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                  {selectedGoal?.emoji || '🎯'} {selectedGoal?.title || t('update_goal_savings')}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setSelectedGoalId(null);
                  }}
                  style={styles.modalCloseBtn}
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              {selectedGoal && (
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 16 }}
                >
                  <View style={styles.goalProgressSummaryBox}>
                    <View style={styles.goalProgressTextRow}>
                      <Text style={styles.goalProgressLabel}>{t('current_saved')}</Text>
                      <Text style={styles.goalProgressValue}>
                        {formatRM(selectedGoal.savedAmount)} {t('of_target')}{' '}
                        {formatRM(selectedGoal.targetAmount)}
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
                      inputAccessoryViewID={getNumericAccessoryId('cc-insights-manage-goal-num')}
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
                          {goalDeltaMode === 'withdraw' ? '-' : '+'}
                          {formatRM(preset)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <TouchableOpacity
                    style={styles.modalSaveBtn}
                    onPress={() => {
                      Keyboard.dismiss();
                      handleApplyGoalSavings();
                    }}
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
                </ScrollView>
              )}
            </View>
          </KeyboardAvoidingView>
          <NumericKeyboardAccessory nativeID="cc-insights-manage-goal-num" />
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
    paddingTop: 16,
    paddingBottom: 120,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 10,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#0D0E15',
  },
  coachButton: {
    borderRadius: 27,
    backgroundColor: '#F4EDFF',
    borderWidth: 0,
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexShrink: 1,
  },
  coachButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#8552FF',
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
    fontVariant: ['tabular-nums'],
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
    flexWrap: 'wrap',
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
    color: '#8552FF',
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
    fontWeight: '700',
    color: '#15803D',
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
  goalEmojiBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  goalEmojiIcon: {
    fontSize: 19,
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
    color: '#666666',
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
    fontSize: 19,
    fontWeight: '800',
    color: '#0D0E15',
    fontVariant: ['tabular-nums'],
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
    color: '#666666',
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
    fontSize: 12,
    color: '#666666',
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
    backgroundColor: '#F4EDFF',
  },
  catInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  catEmoji: {
    width: 24,
    fontSize: 15,
    textAlign: 'center',
    marginRight: 6,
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
    color: '#666666',
    marginRight: 8,
  },
  catAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0D0E15',
    fontVariant: ['tabular-nums'],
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
  highlightsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  highlightCell: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  hlVerticalDivider: {
    width: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    marginVertical: 6,
  },
  hlHorizontalDivider: {
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    marginVertical: 4,
  },
  hlBoxLabel: {
    fontSize: 12,
    color: '#666666',
    marginBottom: 4,
  },
  hlBoxValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
    fontVariant: ['tabular-nums'],
  },
  hlBoxTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0D0E15',
    marginBottom: 2,
  },
  hlBoxSub: {
    fontSize: 11,
    color: '#666666',
    marginTop: 3,
  },
  observationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  obsDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#8552FF',
    marginTop: 6,
    marginRight: 10,
  },
  obsDivider: {
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
  observationText: {
    flex: 1,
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
    backgroundColor: '#8552FF',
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
    backgroundColor: '#8552FF',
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
    color: '#8552FF',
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
    color: '#8552FF',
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
    color: '#DC2626',
    fontSize: 14,
    fontWeight: '700',
  },
});
