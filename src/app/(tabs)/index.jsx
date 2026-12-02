import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AIReceiptScannerModal from '../../components/AIReceiptScannerModal';
import AppBackground from '../../components/AppBackground';
import AutoSpendingBanner from '../../components/AutoSpendingBanner';
import ImpulseCalculatorModal from '../../components/ImpulseCalculatorModal';
import InteractivePieChart from '../../components/InteractivePieChart';
import {
  defaultExpenseCategories,
  defaultIncomeCategories,
  formatDateParts,
  getCategoryColor,
  MONTH_NAMES_SHORT,
  moreExpenseCategories,
  parseItemDate,
  useApp,
} from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';

const PAYMENT_METHODS = ['eWallet', 'Card', 'Cash', 'Bank'];

export default function HomeScreen() {
  const { language, t } = useLanguage();
  const {
    isHydrated,
    selectedMonth,
    setSelectedMonth,
    incomes,
    recurringExpenses,
    expenses,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    totalIncome,
    totalRecurring,
    totalRegularExpenses,
    totalExpenses,
    leftThisMonth,
    spentToday,
    dailyBudgetLimit,
    othersOweTotal,
    youOweTotal,
    // Wow 1: Auto-Spending
    autoSpendingBanner,
    triggerAutoSpendingNotification,
    dismissAutoSpendingBanner,
    // Wow 3: Impulse 48h
    addImpulseItem,
  } = useApp();

  const isBM = language === 'BM';

  // Modals visibility
  const [isFabMenuOpen, setIsFabMenuOpen] = useState(false);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);
  const [isImpulseModalOpen, setIsImpulseModalOpen] = useState(false);
  const [isSimulatePickerOpen, setIsSimulatePickerOpen] = useState(false);
  const [scanFromLogModal, setScanFromLogModal] = useState(false);
  const [isBalanceSheetOpen, setIsBalanceSheetOpen] = useState(false);
  const [selectedBalanceMetric, setSelectedBalanceMetric] = useState('left');
  const [isBalanceHidden, setIsBalanceHidden] = useState(false);
  const [selectedPieCategory, setSelectedPieCategory] = useState(null);

  const scrollViewRef = useRef(null);
  const recurringSectionYRef = useRef(540);

  // Manual Log Transaction Form State
  const [transactionType, setTransactionType] = useState('expense'); // 'expense' | 'income'
  const [amount, setAmount] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(defaultExpenseCategories[0]);
  const [transactionName, setTransactionName] = useState('');
  const [transactionNotes, setTransactionNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('eWallet');
  const [isRecurring, setIsRecurring] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');

  // Expense Detail Modal State
  const [selectedExpenseDetail, setSelectedExpenseDetail] = useState(null);
  const [selectedItemTransaction, setSelectedItemTransaction] = useState(null);
  const [attachedPhotos, setAttachedPhotos] = useState([]);
  const [isEditingTx, setIsEditingTx] = useState(false);
  const [editTxAmount, setEditTxAmount] = useState('');
  const [editTxTitle, setEditTxTitle] = useState('');
  const [editTxNotes, setEditTxNotes] = useState('');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isEditLimitModalOpen, setIsEditLimitModalOpen] = useState(false);
  const [newLimitValue, setNewLimitValue] = useState('');

  const now = useMemo(() => new Date(), []);
  const currentMonthShort = MONTH_NAMES_SHORT[now.getMonth()];
  const currentYear = now.getFullYear();
  const currentDateParts = formatDateParts(now);

  // Daily Spending Limit calculations
  const dailyRemaining = dailyBudgetLimit - spentToday;
  const dailyProgressPercent = Math.min(
    100,
    Math.round((spentToday / Math.max(1, dailyBudgetLimit)) * 100)
  );
  const isOverDailyLimit = spentToday > dailyBudgetLimit;

  // Subscriptions Progress Calculation
  const subscriptionItem = recurringExpenses.find(
    (item) =>
      item.category === 'Subscriptions' ||
      item.title?.includes('Subscriptions') ||
      item.title?.includes('Spotify')
  );
  const subscriptionAmount = subscriptionItem ? subscriptionItem.amount : 0;
  const subscriptionLimit = subscriptionItem?.limit || 36;
  const subscriptionProgressPercent = Math.min(
    100,
    Math.round((subscriptionAmount / subscriptionLimit) * 100)
  );

  // Group Expenses for Statistics & Pie Chart
  const categoryStats = useMemo(() => {
    const map = {};
    const allExpenses = [
      ...recurringExpenses.map((r) => ({ ...r, isRecurring: true })),
      ...expenses.map((e) => ({ ...e, isRecurring: false })),
    ];

    allExpenses.forEach((item) => {
      const cat = item.category || item.title;
      if (!map[cat]) {
        map[cat] = {
          name: cat,
          amount: 0,
          count: 0,
          color: getCategoryColor(cat),
        };
      }
      map[cat].amount += item.amount;
      map[cat].count += 1;
    });

    const total = Object.values(map).reduce((sum, c) => sum + c.amount, 0);

    return Object.values(map)
      .map((c) => ({
        ...c,
        percentage: total > 0 ? Math.round((c.amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [recurringExpenses, expenses]);

  // Monthly Expenses History Data (Last 6 months ending on current month)
  const monthlyExpensesData = useMemo(() => {
    const allExpenses = [...recurringExpenses, ...expenses];
    const buckets = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const mIdx = d.getMonth();
      const y = d.getFullYear();
      const label = MONTH_NAMES_SHORT[mIdx];

      const sumForMonth = allExpenses
        .filter((item) => {
          const parsed = parseItemDate(item);
          return parsed.getMonth() === mIdx && parsed.getFullYear() === y;
        })
        .reduce((sum, item) => sum + item.amount, 0);

      buckets.push({
        month: label,
        amount: offset === 0 && sumForMonth === 0 ? totalExpenses : sumForMonth,
      });
    }
    return buckets;
  }, [now, recurringExpenses, expenses, totalExpenses]);

  const activeSelectedMonth = monthlyExpensesData.some((m) => m.month === selectedMonth)
    ? selectedMonth
    : currentMonthShort;

  const selectedMonthData =
    monthlyExpensesData.find((m) => m.month === activeSelectedMonth) ||
    monthlyExpensesData[monthlyExpensesData.length - 1];

  const selectedMonthIndex = Math.max(
    0,
    monthlyExpensesData.findIndex((m) => m.month === activeSelectedMonth)
  );

  const maxExpenseInMonths = useMemo(() => {
    const maxVal = Math.max(...monthlyExpensesData.map((d) => d.amount));
    return maxVal > 0 ? maxVal : 100;
  }, [monthlyExpensesData]);

  // Balance Metrics Breakdown Options
  const balanceMetrics = useMemo(() => {
    const daysInCurrentMonth = new Date(currentYear, now.getMonth() + 1, 0).getDate();
    const daysSoFar = Math.max(1, now.getDate());
    const daysRemaining = Math.max(1, daysInCurrentMonth - daysSoFar);
    const perDayAmount = (totalExpenses / daysSoFar).toFixed(2);
    const dailyRoomAmount = Math.max(0, leftThisMonth / daysRemaining).toFixed(2);

    return [
      {
        id: 'left',
        title: t('metric_left'),
        subtitle: t('metric_left_desc'),
        symbol: '±',
        valueText:
          leftThisMonth < 0
            ? `-RM${Math.abs(leftThisMonth).toFixed(2)}`
            : `RM${leftThisMonth.toFixed(2)}`,
      },
      {
        id: 'spent',
        title: t('metric_spent'),
        subtitle: t('metric_spent_desc'),
        iconName: 'card-outline',
        valueText: `RM${totalExpenses.toFixed(2)}`,
      },
      {
        id: 'income',
        title: t('metric_income'),
        subtitle: t('metric_income_desc'),
        iconName: 'arrow-down',
        valueText: `RM${totalIncome.toFixed(2)}`,
      },
      {
        id: 'bills',
        title: t('metric_bills'),
        subtitle: t('metric_bills_desc'),
        iconName: 'home-outline',
        valueText: `RM${totalRecurring.toFixed(2)}`,
      },
      {
        id: 'everyday',
        title: t('metric_everyday'),
        subtitle: t('metric_everyday_desc'),
        iconName: 'cart-outline',
        valueText: `RM${totalRegularExpenses.toFixed(2)}`,
      },
      {
        id: 'per_day',
        title: t('metric_per_day'),
        subtitle: t('metric_per_day_desc'),
        iconName: 'calendar-outline',
        valueText: `RM${perDayAmount}`,
      },
      {
        id: 'daily_room',
        title: t('metric_daily_room'),
        subtitle: t('metric_daily_room_desc'),
        iconName: 'hourglass-outline',
        valueText: `RM${dailyRoomAmount}`,
      },
    ];
  }, [
    currentYear,
    now,
    leftThisMonth,
    totalExpenses,
    totalIncome,
    totalRecurring,
    totalRegularExpenses,
    t,
  ]);

  const activeMetric = useMemo(() => {
    return (
      balanceMetrics.find((m) => m.id === selectedBalanceMetric) || balanceMetrics[0]
    );
  }, [balanceMetrics, selectedBalanceMetric]);

  // Alert Helper
  const alertMessage = (title, message) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  // Open Manual Log Modal
  const handleOpenManualLog = (presetType = 'expense') => {
    const wasMenuOpen = isFabMenuOpen;
    setIsFabMenuOpen(false);
    setTransactionType(presetType);
    setAmount('');
    setSelectedCategory(
      presetType === 'income' ? defaultIncomeCategories[0] : defaultExpenseCategories[0]
    );
    setTransactionName('');
    setTransactionNotes('');
    setPaymentMethod(presetType === 'income' ? 'Bank' : 'eWallet');
    setIsRecurring(false);
    setShowMore(false);
    setIsCustomCategory(false);
    setCustomCategoryName('');
    if (wasMenuOpen) {
      setTimeout(() => setIsLogModalOpen(true), 250);
    } else {
      setIsLogModalOpen(true);
    }
  };

  // Open AI Receipt Scanner
  const handleOpenReceiptScanner = () => {
    setIsFabMenuOpen(false);
    setTimeout(() => setIsReceiptScannerOpen(true), 250);
  };

  // Open Impulse Calculator
  const handleOpenImpulseCalculator = () => {
    setIsFabMenuOpen(false);
    setTimeout(() => setIsImpulseModalOpen(true), 250);
  };

  // Save Scanned Receipt -> Auto-fills the Log Transaction form
  const handleSaveScannedReceipt = (receiptData) => {
    setTransactionType('expense');
    setAmount(String(receiptData.amount));
    setTransactionName(receiptData.title);
    setTransactionNotes(isBM ? 'Diimbas melalui AI OCR' : 'Scanned via AI Receipt OCR');
    const allCats = [...defaultExpenseCategories, ...moreExpenseCategories];
    const matched =
      allCats.find(
        (c) => c.name.toLowerCase() === (receiptData.category || '').toLowerCase()
      ) || defaultExpenseCategories[0];
    setSelectedCategory(matched);
    setIsCustomCategory(false);
    setIsReceiptScannerOpen(false);
    setScanFromLogModal(false);
    setTimeout(() => setIsLogModalOpen(true), 300);
  };

  // Open scanner from inside Log Transaction modal
  const handleScanFromInsideLog = () => {
    setIsLogModalOpen(false);
    setScanFromLogModal(true);
    setTimeout(() => setIsReceiptScannerOpen(true), 300);
  };

  // Save Impulse Item Lock
  const handleStartImpulseLock = (impulseData) => {
    addImpulseItem(impulseData);
    alertMessage(
      isBM ? 'Kunci Chill 48-Jam Diaktifkan! ⏳' : '48-Hour Chill Lock Activated! ⏳',
      isBM
        ? `"${impulseData.title}" (RM${impulseData.price}) dikunci selama 48 jam. Pantau di skrin Transaksi.`
        : `"${impulseData.title}" (RM${impulseData.price}) is locked for 48 hours. Monitor it under Transactions.`
    );
  };

  // Save Manual Transaction
  const handleSaveTransaction = () => {
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alertMessage(
        isBM ? 'Jumlah Diperlukan' : 'Amount Required',
        isBM ? 'Sila masukkan jumlah yang sah.' : 'Please enter a valid amount.'
      );
      return;
    }

    let finalCategory = selectedCategory.name;
    let finalEmoji = selectedCategory.emoji;

    if (isCustomCategory && customCategoryName.trim()) {
      finalCategory = customCategoryName.trim();
      finalEmoji = transactionType === 'income' ? '💰' : '✨';
    }

    addTransaction({
      type: transactionType,
      title: transactionName.trim() || finalCategory,
      amount: parsedAmount,
      emoji: finalEmoji,
      category: finalCategory,
      isRecurring: transactionType === 'expense' && isRecurring,
      paymentMethod,
      notes: transactionNotes,
      dateObj: new Date(),
    });

    setIsLogModalOpen(false);
  };

  // Open Expense/Income Detail Modal
  const handleOpenExpenseDetail = (item, sourceType) => {
    setSelectedExpenseDetail({
      ...item,
      sourceType,
      type: sourceType === 'income' ? 'income' : 'expense',
      date: item.date || currentDateParts.date,
      time: item.time || currentDateParts.time,
      fullDate: item.fullDate || currentDateParts.fullDate,
    });
    setSelectedItemTransaction(null);
    setIsMenuOpen(false);
  };

  // Add Photo to Transaction
  const handleAddPhoto = () => {
    setAttachedPhotos((prev) => [
      ...prev,
      'https://images.unsplash.com/photo-1554415707-9e4c09d48d53?w=300&q=80',
    ]);
    alertMessage(
      isBM ? 'Foto Resit Dilampirkan 📸' : 'Receipt Photo Attached 📸',
      isBM ? 'Foto resit berjaya dipautkan ke transaksi ini.' : 'Receipt photo successfully linked to this expense.'
    );
  };

  // Save Edit Transaction from Detail Page
  const handleSaveEditTx = () => {
    const parsed = parseFloat(editTxAmount);
    if (isNaN(parsed) || parsed <= 0) {
      alertMessage(
        isBM ? 'Jumlah Tidak Sah' : 'Invalid Amount',
        isBM ? 'Sila masukkan jumlah yang sah.' : 'Please enter a valid amount.'
      );
      return;
    }
    const newTitle = editTxTitle.trim() || selectedItemTransaction?.title;
    const newNotes = editTxNotes.trim();
    const targetId = selectedItemTransaction?.id;
    const sourceType = selectedItemTransaction?.sourceType || 'expense';

    updateTransaction(targetId, sourceType, {
      amount: parsed,
      title: newTitle,
      notes: newNotes,
    });

    setSelectedItemTransaction((prev) =>
      prev ? { ...prev, amount: parsed, title: newTitle, notes: newNotes } : null
    );
    setSelectedExpenseDetail((prev) =>
      prev ? { ...prev, amount: parsed, title: newTitle, notes: newNotes } : null
    );
    setIsEditingTx(false);
    alertMessage(
      isBM ? 'Transaksi Dikemaskini' : 'Transaction Updated',
      isBM ? `Disimpan sebagai RM${parsed.toFixed(2)}.` : `Saved as RM${parsed.toFixed(2)}.`
    );
  };

  // Direct Delete from Transaction Detail View
  const handleDeleteTransactionDirectly = () => {
    if (!selectedItemTransaction) return;

    const doDelete = () => {
      deleteTransaction(
        selectedItemTransaction.id,
        selectedItemTransaction.sourceType || 'expense'
      );
      setSelectedItemTransaction(null);
      setSelectedExpenseDetail(null);
    };

    if (Platform.OS === 'web') {
      if (
        window.confirm(
          `Delete "${selectedItemTransaction.title}" (RM${selectedItemTransaction.amount})?`
        )
      ) {
        doDelete();
      }
    } else {
      Alert.alert(
        isBM ? 'Padam Transaksi' : 'Delete Transaction',
        isBM
          ? `Adakah anda pasti mahu memadam "${selectedItemTransaction.title}" (RM${selectedItemTransaction.amount})?`
          : `Are you sure you want to delete "${selectedItemTransaction.title}" (RM${selectedItemTransaction.amount})?`,
        [
          { text: t('cancel'), style: 'cancel' },
          { text: t('delete_action'), style: 'destructive', onPress: doDelete },
        ]
      );
    }
  };

  // Open Edit Limit Modal
  const handleOpenEditLimit = () => {
    setIsMenuOpen(false);
    setNewLimitValue(
      selectedExpenseDetail?.limit ? String(selectedExpenseDetail.limit) : ''
    );
    setIsEditLimitModalOpen(true);
  };

  // Save Limit
  const handleSaveLimit = () => {
    const parsedLimit = parseFloat(newLimitValue);
    if (isNaN(parsedLimit) || parsedLimit <= 0) {
      alertMessage('Invalid Limit', 'Please enter a valid limit amount greater than 0.');
      return;
    }

    updateTransaction(
      selectedExpenseDetail.id,
      selectedExpenseDetail.sourceType || 'expense',
      { limit: parsedLimit }
    );

    setSelectedExpenseDetail((prev) =>
      prev ? { ...prev, limit: parsedLimit } : null
    );
    setIsEditLimitModalOpen(false);
    alertMessage('Limit Updated', `Monthly limit set to RM${parsedLimit.toFixed(2)}.`);
  };

  // Remove Limit
  const handleRemoveLimit = () => {
    setIsMenuOpen(false);
    if (!selectedExpenseDetail) return;

    updateTransaction(
      selectedExpenseDetail.id,
      selectedExpenseDetail.sourceType || 'expense',
      { limit: undefined }
    );

    setSelectedExpenseDetail((prev) =>
      prev ? { ...prev, limit: undefined } : null
    );
    alertMessage('Limit Removed', `Limit for ${selectedExpenseDetail.title} has been removed.`);
  };

  // Delete from Detail Screen
  const handleDeleteFromDetail = () => {
    if (!selectedExpenseDetail) return;

    const doDelete = () => {
      deleteTransaction(
        selectedExpenseDetail.id,
        selectedExpenseDetail.sourceType || 'expense'
      );
      setSelectedExpenseDetail(null);
    };

    if (Platform.OS === 'web') {
      if (
        window.confirm(
          `Delete "${selectedExpenseDetail.title}" (RM${selectedExpenseDetail.amount})?`
        )
      ) {
        doDelete();
      }
    } else {
      Alert.alert(
        isBM ? 'Padam Rekod' : 'Delete Expense',
        isBM
          ? `Adakah anda pasti mahu memadam "${selectedExpenseDetail.title}" (RM${selectedExpenseDetail.amount})?`
          : `Are you sure you want to delete "${selectedExpenseDetail.title}" (RM${selectedExpenseDetail.amount})?`,
        [
          { text: t('cancel'), style: 'cancel' },
          { text: t('delete_action'), style: 'destructive', onPress: doDelete },
        ]
      );
    }
  };

  // Delete Item Confirmation (Long press)
  const confirmDeleteItem = (id, sourceType, title, itemAmount) => {
    const doDelete = () => {
      deleteTransaction(id, sourceType);
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Delete "${title}" (RM${itemAmount})?`)) {
        doDelete();
      }
    } else {
      Alert.alert(
        isBM ? 'Padam Item' : 'Delete Item',
        isBM
          ? `Adakah anda pasti mahu membuang "${title}" (RM${itemAmount})?`
          : `Are you sure you want to remove "${title}" (RM${itemAmount})?`,
        [
          { text: t('cancel'), style: 'cancel' },
          { text: t('delete_action'), style: 'destructive', onPress: doDelete },
        ]
      );
    }
  };

  const activeCategoryList =
    transactionType === 'income'
      ? defaultIncomeCategories
      : showMore
        ? [...defaultExpenseCategories, ...moreExpenseCategories]
        : defaultExpenseCategories;

  const nonSubscriptionRecurring = recurringExpenses.filter(
    (item) =>
      item.category !== 'Subscriptions' &&
      !item.title?.includes('Subscriptions') &&
      !item.title?.includes('Spotify')
  );

  const recentDailyExpenses = expenses.slice(0, 5);
  const paymentLabel = (method) => {
    if (method === 'Cash') return t('payment_cash');
    if (method === 'Card') return t('payment_card');
    if (method === 'Bank') return t('payment_bank');
    return t('payment_ewallet');
  };

  return (
    <AppBackground opacity={1.0} style={styles.gradientContainer}>
      <SafeAreaView style={styles.container}>
        {/* FAKTOR WOW I: Auto-Spending Notification Listener Banner */}
        <AutoSpendingBanner
          banner={autoSpendingBanner}
          onDismiss={dismissAutoSpendingBanner}
        />

        {!isHydrated ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color="#9264ff" />
            <Text style={styles.loadingText}>{t('loading_finances')}</Text>
          </View>
        ) : (
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Top Header Row Controls */}
            <View style={styles.headerRow}>
              <View style={styles.pillButton}>
                <Text style={styles.pillButtonText}>{t('personal_wallet')}</Text>
              </View>

              <View style={styles.headerRightActions}>
                <TouchableOpacity
                  style={styles.dateFilterButton}
                  activeOpacity={0.8}
                  onPress={() => router.push('/profile')}
                >
                  <Text style={styles.dateFilterText}>
                    {currentMonthShort} {currentYear}
                  </Text>
                  <Ionicons
                    name="settings-outline"
                    size={16}
                    color="#0D0E15"
                    style={{ marginLeft: 6 }}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Big Hero Card (Liquid Glass Gradient) */}
            <TouchableOpacity
              style={styles.heroCardContainer}
              activeOpacity={0.92}
              onPress={() => setIsBalanceSheetOpen(true)}
            >
              <BlurView intensity={30} tint="light" style={styles.heroGlassBlur}>
                <LinearGradient
                  colors={[
                    'rgba(255, 255, 255, 0.85)',
                    'rgba(255, 255, 255, 0.50)',
                    'rgba(244, 232, 248, 0.65)',
                  ]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.heroGlassGradient}
                >
                  {/* Card Top Row: Personal Account Header */}
                  <View style={styles.heroTopRow}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.heroBankName} numberOfLines={1}>
                        {t('personal_wallet')}
                      </Text>
                      <Text style={styles.heroAccountType} numberOfLines={1}>
                        {t('student_wallet')}
                      </Text>
                    </View>
                    <View style={styles.heroTagPill}>
                      <Ionicons name="swap-vertical" size={13} color="#9264ff" />
                      <Text style={styles.heroTagText}>{t('details')}</Text>
                    </View>
                  </View>

                  {/* Card Middle: Balance Label & Big Amount */}
                  <View style={styles.heroBalanceSection}>
                    <View style={styles.heroBalanceLabelRow}>
                      <Text style={styles.heroBalanceLabel}>
                        {activeMetric.title.toUpperCase()}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setIsBalanceHidden(!isBalanceHidden)}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        style={styles.heroEyeBtn}
                      >
                        <Ionicons
                          name={isBalanceHidden ? 'eye-off-outline' : 'eye-outline'}
                          size={16}
                          color="#666666"
                        />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.heroBalanceRow}>
                      <Text style={styles.heroCurrencyPrefix}>RM</Text>
                      <Text
                        style={styles.heroBalanceNumber}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {isBalanceHidden
                          ? '••••••'
                          : activeMetric.id === 'left'
                            ? leftThisMonth < 0
                              ? `-${Math.abs(leftThisMonth).toFixed(2)}`
                              : leftThisMonth.toFixed(2)
                            : activeMetric.valueText.replace('RM', '')}
                      </Text>
                    </View>
                  </View>

                  {/* Card Bottom: Income & Spending */}
                  <View style={styles.heroBottomRow}>
                    <View style={styles.heroStatCol}>
                      <Text style={styles.heroStatLabel}>{t('income_label')}</Text>
                      <Text style={[styles.heroStatValue, { color: '#10B981' }]} numberOfLines={1}>
                        {isBalanceHidden ? '••••' : `RM ${Number(totalIncome).toFixed(2)}`}
                      </Text>
                    </View>

                    <View style={styles.heroStatCol}>
                      <Text style={styles.heroStatLabel}>{t('spending_label')}</Text>
                      <Text style={[styles.heroStatValue, { color: '#EF4444' }]} numberOfLines={1}>
                        {isBalanceHidden ? '••••' : `RM ${Number(totalExpenses).toFixed(2)}`}
                      </Text>
                    </View>
                  </View>
                </LinearGradient>
              </BlurView>
            </TouchableOpacity>

            {/* Daily Spending Limit Progress Card */}
            <View style={styles.card}>
              <View style={styles.dailyLimitHeaderRow}>
                <View style={styles.dailyLimitTitleWrap}>
                  <Text style={styles.dailyLimitTitle} numberOfLines={1}>
                    {t('daily_limit_title')}
                  </Text>
                  <Text style={styles.dailyLimitSub} numberOfLines={1}>
                    {isOverDailyLimit
                      ? `RM${Math.abs(dailyRemaining).toFixed(2)} ${t('daily_limit_over')}`
                      : `RM${dailyRemaining.toFixed(2)} ${t('daily_limit_remaining')}`}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.dailyLimitRatioText,
                    { color: isOverDailyLimit ? '#EF4444' : '#0D0E15' },
                  ]}
                >
                  {isBalanceHidden
                    ? '••••'
                    : `RM${spentToday.toFixed(0)} / RM${dailyBudgetLimit.toFixed(0)}`}
                </Text>
              </View>

              <View style={styles.progressBarBackground}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${dailyProgressPercent}%`,
                      backgroundColor: isOverDailyLimit ? '#EF4444' : '#9264ff',
                    },
                  ]}
                />
              </View>

              {(othersOweTotal > 0 || youOweTotal > 0) && (
                <TouchableOpacity
                  style={styles.debtInlineRow}
                  activeOpacity={0.75}
                  onPress={() => router.push('/who-owes-who')}
                >
                  <Text style={styles.debtInlineLabel} numberOfLines={1}>
                    👥 {t('quick_who_owes_who')}
                  </Text>
                  <Text style={styles.debtInlineValue} numberOfLines={1}>
                    {othersOweTotal > 0 ? `+RM${othersOweTotal.toFixed(0)}` : ''}
                    {othersOweTotal > 0 && youOweTotal > 0 ? ' • ' : ''}
                    {youOweTotal > 0 ? `-RM${youOweTotal.toFixed(0)}` : ''} ›
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Action Row: Bills & Receipts (Clean Flat White Cards) */}
            <View style={styles.quickActionRow}>
              <TouchableOpacity
                style={styles.quickActionCard}
                activeOpacity={0.8}
                onPress={() =>
                  scrollViewRef.current?.scrollTo({
                    y: Math.max(0, recurringSectionYRef.current - 12),
                    animated: true,
                  })
                }
              >
                <Ionicons name="document-text-outline" size={18} color="#0D0E15" />
                <Text style={styles.quickActionTitle} numberOfLines={1}>
                  {t('quick_bills')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickActionCard}
                activeOpacity={0.8}
                onPress={handleOpenReceiptScanner}
              >
                <Ionicons name="images-outline" size={18} color="#0D0E15" />
                <Text style={styles.quickActionTitle} numberOfLines={1}>
                  {t('quick_receipts')}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Expenses / Recent Activity Section */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t('section_expenses')}</Text>
              <TouchableOpacity
                onPress={() => router.push('/transactions')}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.sectionActionLink}>{t('see_all')} ›</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              {recentDailyExpenses.length === 0 ? (
                <TouchableOpacity
                  style={styles.itemRow}
                  activeOpacity={0.7}
                  onPress={() => handleOpenManualLog('expense')}
                >
                  <View style={styles.itemLeft}>
                    <Text style={styles.emojiIcon}>🛒</Text>
                    <Text style={[styles.itemTitle, { color: '#666666' }]} numberOfLines={1}>
                      {t('no_daily_expenses')}
                    </Text>
                  </View>
                  <Text style={styles.inlineAddText}>{t('add_btn')}</Text>
                </TouchableOpacity>
              ) : (
                recentDailyExpenses.map((item, index) => (
                  <View key={item.id}>
                    {index > 0 && <View style={styles.divider} />}
                    <TouchableOpacity
                      style={styles.itemRow}
                      activeOpacity={0.7}
                      onPress={() => handleOpenExpenseDetail(item, 'expense')}
                      onLongPress={() =>
                        confirmDeleteItem(item.id, 'expense', item.title, item.amount)
                      }
                    >
                      <View style={styles.itemLeft}>
                        <Text style={styles.emojiIcon}>{item.emoji || '💸'}</Text>
                        <View style={styles.itemTextWrap}>
                          <Text style={styles.itemTitle} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={styles.itemMetaSub} numberOfLines={1}>
                            {item.category || t('section_expenses')}
                            {item.date ? ` • ${item.date}` : ''}
                            {item.paymentMethod ? ` • ${paymentLabel(item.paymentMethod)}` : ''}
                          </Text>
                          {item.isAutoLogged && (
                            <Text style={styles.autoLoggedBadge} numberOfLines={1}>
                              ⚡ Auto via {item.bankSource || 'Bank'}
                            </Text>
                          )}
                        </View>
                      </View>
                      <Text style={[styles.itemAmount, { color: '#EF4444' }]}>
                        RM{Number(item.amount).toFixed(item.amount % 1 === 0 ? 0 : 2)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>

            {/* Recurring Expenses Section (Commitments) */}
            <View
              onLayout={(e) => {
                recurringSectionYRef.current = e.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.sectionTitle}>{t('section_recurring')}</Text>

              {recurringExpenses.length === 0 ? (
                <View style={styles.card}>
                  <TouchableOpacity
                    style={styles.itemRow}
                    activeOpacity={0.7}
                    onPress={() => {
                      handleOpenManualLog('expense');
                      setIsRecurring(true);
                    }}
                  >
                    <View style={styles.itemLeft}>
                      <Text style={styles.emojiIcon}>🔄</Text>
                      <Text style={[styles.itemTitle, { color: '#666666' }]} numberOfLines={1}>
                        {t('no_recurring_yet')}
                      </Text>
                    </View>
                    <Text style={styles.inlineAddText}>{t('add_btn')}</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  {/* Card 1: Subscriptions with Progress Bar */}
                  {subscriptionItem && (
                    <View style={styles.card}>
                      <TouchableOpacity
                        style={styles.itemRow}
                        activeOpacity={0.7}
                        onPress={() => handleOpenExpenseDetail(subscriptionItem, 'recurring')}
                        onLongPress={() =>
                          confirmDeleteItem(
                            subscriptionItem.id,
                            'recurring',
                            subscriptionItem.title,
                            subscriptionItem.amount
                          )
                        }
                      >
                        <View style={styles.itemLeft}>
                          <Text style={styles.emojiIcon}>
                            {subscriptionItem.emoji || '📱'}
                          </Text>
                          <View style={styles.itemTextWrap}>
                            <Text style={styles.itemTitle} numberOfLines={1}>
                              {subscriptionItem.title}
                            </Text>
                            <Text style={styles.itemMetaSub} numberOfLines={1}>
                              {subscriptionItem.category || 'Subscriptions'} • RM
                              {subscriptionAmount}/RM{subscriptionLimit}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.itemAmount, { color: '#EF4444' }]}>
                          RM{subscriptionItem.amount}
                        </Text>
                      </TouchableOpacity>
                      <View style={styles.progressBarBackground}>
                        <View
                          style={[
                            styles.progressBarFill,
                            { width: `${subscriptionProgressPercent}%` },
                          ]}
                        />
                      </View>
                    </View>
                  )}

                  {/* Card 2: Other Recurring Expenses */}
                  {nonSubscriptionRecurring.length > 0 && (
                    <View style={styles.card}>
                      {nonSubscriptionRecurring.map((item, index) => (
                        <View key={item.id}>
                          {index > 0 && <View style={styles.divider} />}
                          <TouchableOpacity
                            style={styles.itemRow}
                            activeOpacity={0.7}
                            onPress={() => handleOpenExpenseDetail(item, 'recurring')}
                            onLongPress={() =>
                              confirmDeleteItem(
                                item.id,
                                'recurring',
                                item.title,
                                item.amount
                              )
                            }
                          >
                            <View style={styles.itemLeft}>
                              <Text style={styles.emojiIcon}>{item.emoji || '🏠'}</Text>
                              <View style={styles.itemTextWrap}>
                                <Text style={styles.itemTitle} numberOfLines={1}>
                                  {item.title}
                                </Text>
                                <Text style={styles.itemMetaSub} numberOfLines={1}>
                                  {item.category || t('bills_commitments')}
                                </Text>
                              </View>
                            </View>
                            <Text style={[styles.itemAmount, { color: '#EF4444' }]}>
                              RM{item.amount}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </>
              )}
            </View>

            {/* Income Section */}
            <Text style={styles.sectionTitle}>{t('section_income')}</Text>

            <View style={styles.card}>
              {incomes.length === 0 ? (
                <TouchableOpacity
                  style={styles.itemRow}
                  activeOpacity={0.7}
                  onPress={() => handleOpenManualLog('income')}
                >
                  <View style={styles.itemLeft}>
                    <Text style={styles.emojiIcon}>💰</Text>
                    <Text style={[styles.itemTitle, { color: '#666666' }]} numberOfLines={1}>
                      {t('no_income_logged')}
                    </Text>
                  </View>
                  <Text style={styles.inlineAddText}>{t('add_btn')}</Text>
                </TouchableOpacity>
              ) : (
                incomes.map((item, index) => (
                  <View key={item.id}>
                    {index > 0 && <View style={styles.divider} />}
                    <TouchableOpacity
                      style={styles.itemRow}
                      activeOpacity={0.7}
                      onPress={() => handleOpenExpenseDetail(item, 'income')}
                      onLongPress={() =>
                        confirmDeleteItem(item.id, 'income', item.title, item.amount)
                      }
                    >
                      <View style={styles.itemLeft}>
                        <Text style={styles.emojiIcon}>{item.emoji || '💰'}</Text>
                        <View style={styles.itemTextWrap}>
                          <Text style={styles.itemTitle} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={styles.itemMetaSub} numberOfLines={1}>
                            {item.category || t('section_income')}
                            {item.date ? ` • ${item.date}` : ''}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.itemAmount, { color: '#10B981' }]}>
                        +RM{Number(item.amount).toFixed(item.amount % 1 === 0 ? 0 : 2)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>

            {/* Interactive Pie Chart Summary Card */}
            <View style={styles.card}>
              <View style={styles.chartCardHeaderRow}>
                <Text style={styles.chartCardTitle}>{t('where_it_goes')}</Text>
                <TouchableOpacity
                  onPress={() => router.push('/insights')}
                  activeOpacity={0.7}
                >
                  <Text style={styles.sectionActionLink}>{t('see_insights')} ›</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.chartContainer}>
                <View style={{ marginRight: 16 }}>
                  <InteractivePieChart
                    data={categoryStats}
                    total={totalExpenses}
                    compact
                    selectedName={selectedPieCategory}
                    onSelectCategory={(item) =>
                      setSelectedPieCategory(item ? item.name : null)
                    }
                    centerLabel={t('total_label')}
                    accentColor="#EF4444"
                  />
                </View>

                <View style={styles.legendContainer}>
                  <Text style={styles.totalText}>
                    {t('total_label')}:{' '}
                    <Text style={{ color: '#EF4444' }}>RM{totalExpenses.toFixed(0)}</Text>
                  </Text>

                  {categoryStats.length === 0 ? (
                    <Text style={styles.legendEmptyText}>{t('no_daily_expenses')}</Text>
                  ) : (
                    categoryStats.slice(0, 5).map((cat) => {
                      const isSel = selectedPieCategory === cat.name;
                      return (
                        <TouchableOpacity
                          key={cat.name}
                          style={styles.legendRow}
                          activeOpacity={0.7}
                          onPress={() =>
                            setSelectedPieCategory(isSel ? null : cat.name)
                          }
                        >
                          <View style={[styles.dot, { backgroundColor: cat.color }]} />
                          <Text
                            style={[
                              styles.legendText,
                              isSel && { color: '#0D0E15', fontWeight: '700' },
                            ]}
                            numberOfLines={1}
                          >
                            {cat.name} ({cat.percentage}%)
                          </Text>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              </View>
            </View>

            {/* My Expenses Trend Chart Card */}
            <View style={styles.card}>
              <Text style={[styles.chartCardTitle, { marginBottom: 16 }]}>
                {t('my_expenses_trend')}
              </Text>

              <View style={styles.lineChartPlaceholder}>
                <View
                  style={[
                    styles.tooltip,
                    {
                      left: `${Math.min(72, Math.max(2, selectedMonthIndex * 16 + 2))}%`,
                    },
                  ]}
                >
                  <Text style={styles.tooltipText}>
                    RM{selectedMonthData?.amount?.toFixed(0) || 0}
                  </Text>
                </View>

                <View style={styles.chartBarsRow}>
                  {monthlyExpensesData.map((item) => {
                    const isSelected = item.month === activeSelectedMonth;
                    const calculatedHeight =
                      item.amount > 0
                        ? Math.max(
                            14,
                            Math.min(65, Math.round((item.amount / maxExpenseInMonths) * 65))
                          )
                        : 8;

                    return (
                      <TouchableOpacity
                        key={item.month}
                        style={styles.barColumn}
                        activeOpacity={0.7}
                        onPress={() => setSelectedMonth(item.month)}
                      >
                        <View
                          style={[
                            styles.barPill,
                            {
                              height: calculatedHeight,
                              backgroundColor: isSelected ? '#9264ff' : '#E2E8F0',
                            },
                          ]}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.chartBaseline} />
              </View>

              <View style={styles.monthsRow}>
                {monthlyExpensesData.map((item) => {
                  const isSelected = item.month === activeSelectedMonth;
                  return (
                    <TouchableOpacity
                      key={item.month}
                      style={styles.monthTapItem}
                      onPress={() => setSelectedMonth(item.month)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.monthText,
                          isSelected && { fontWeight: '700', color: '#0D0E15' },
                        ]}
                      >
                        {item.month}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        )}

        {/* Floating Action Button (FAB) -> Opens Action Sheet (Manual, OCR, Chill Lock) */}
        <TouchableOpacity
          style={styles.fab}
          activeOpacity={0.85}
          onPress={() => setIsFabMenuOpen(true)}
        >
          <Ionicons name="add" size={32} color="#FFFFFF" />
        </TouchableOpacity>

        {/* FAB Action Picker — Liquid Glass overlay */}
        {isFabMenuOpen && (
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setIsFabMenuOpen(false)}
          >
            <View style={styles.fabMenuSheet}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>{t('choose_action')}</Text>
              <Text style={styles.sheetSubtitle}>{t('choose_action_desc')}</Text>

              {/* Action 1: Manual Input */}
              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => handleOpenManualLog('expense')}
                activeOpacity={0.7}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#F1F5F9' }]}>
                  <Ionicons name="create-outline" size={24} color="#0D0E15" />
                </View>
                <View style={styles.actionTextBox}>
                  <Text style={styles.actionTitle}>{t('manual_input')}</Text>
                  <Text style={styles.actionDesc}>{t('manual_input_desc')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>

              {/* Action 2: AI Receipt Scanner (Camera OCR) */}
              <BlurView
                intensity={50}
                tint="light"
                style={styles.actionItemGlassWrapper}
              >
                <TouchableOpacity
                  style={styles.actionItemGlass}
                  onPress={handleOpenReceiptScanner}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.actionIconBox,
                      { backgroundColor: 'rgba(255, 240, 245, 0.7)' },
                    ]}
                  >
                    <Text style={{ fontSize: 22 }}>📸</Text>
                  </View>
                  <View style={styles.actionTextBox}>
                    <View style={styles.wowBadgeRow}>
                      <Text style={styles.actionTitle}>{t('scan_receipt_title')}</Text>
                      <View style={styles.wowBadge}>
                        <Text style={styles.wowBadgeText}>AI VISION</Text>
                      </View>
                    </View>
                    <Text style={styles.actionDesc}>{t('scan_receipt_desc')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>
              </BlurView>

              {/* Action 3: Impulse Buy 48-Hour Chill Calculator */}
              <BlurView
                intensity={50}
                tint="light"
                style={styles.actionItemGlassWrapper}
              >
                <TouchableOpacity
                  style={styles.actionItemGlass}
                  onPress={handleOpenImpulseCalculator}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.actionIconBox,
                      { backgroundColor: 'rgba(254, 243, 199, 0.7)' },
                    ]}
                  >
                    <Text style={{ fontSize: 22 }}>⏳</Text>
                  </View>
                  <View style={styles.actionTextBox}>
                    <View style={styles.wowBadgeRow}>
                      <Text style={styles.actionTitle}>{t('chill_calc_title')}</Text>
                      <View
                        style={[
                          styles.wowBadge,
                          { backgroundColor: 'rgba(254, 243, 199, 0.75)' },
                        ]}
                      >
                        <Text style={[styles.wowBadgeText, { color: '#D97706' }]}>
                          IMPULSE RULE
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.actionDesc}>{t('chill_calc_desc')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>
              </BlurView>

              <TouchableOpacity
                style={styles.cancelSheetBtn}
                onPress={() => setIsFabMenuOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelSheetText}>{t('cancel')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        )}

        {/* Bank Auto-Spending Simulator — inline View overlay */}
        {isSimulatePickerOpen && (
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setIsSimulatePickerOpen(false)}
          >
            <View style={styles.fabMenuSheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.simHeaderRow}>
                <Text style={{ fontSize: 22 }}>⚡</Text>
                <Text style={styles.sheetTitle}>Auto-Spending Simulator</Text>
              </View>
              <Text style={styles.sheetSubtitle}>
                Test real-time push notification detection from Malaysian banks & eWallets
              </Text>

              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => {
                  setIsSimulatePickerOpen(false);
                  triggerAutoSpendingNotification(
                    'Maybank MAE',
                    'Starbucks Coffee',
                    15.0,
                    '☕',
                    'Coffee'
                  );
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#FEF08A' }]}>
                  <Text style={{ fontSize: 14, fontWeight: '900', color: '#854D0E' }}>
                    MAE
                  </Text>
                </View>
                <View style={styles.actionTextBox}>
                  <Text style={styles.actionTitle}>Maybank MAE • Starbucks Coffee</Text>
                  <Text style={styles.actionDesc}>RM15.00 • Auto-insert into Coffee</Text>
                </View>
                <Text style={{ color: '#9264ff', fontWeight: '700' }}>Trigger ⚡</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => {
                  setIsSimulatePickerOpen(false);
                  triggerAutoSpendingNotification(
                    'TNG eWallet',
                    'FamilyMart Oden',
                    9.8,
                    '🍢',
                    'Food & Dining'
                  );
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#DBEAFE' }]}>
                  <Text style={{ fontSize: 13, fontWeight: '900', color: '#1D4ED8' }}>
                    TNG
                  </Text>
                </View>
                <View style={styles.actionTextBox}>
                  <Text style={styles.actionTitle}>{"Touch 'n Go • FamilyMart Oden"}</Text>
                  <Text style={styles.actionDesc}>RM9.80 • Auto-insert into Food</Text>
                </View>
                <Text style={{ color: '#9264ff', fontWeight: '700' }}>Trigger ⚡</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => {
                  setIsSimulatePickerOpen(false);
                  triggerAutoSpendingNotification(
                    'GrabPay',
                    'Subway Sandwich',
                    16.5,
                    '🥪',
                    'Food & Dining'
                  );
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#DCFCE7' }]}>
                  <Text style={{ fontSize: 13, fontWeight: '900', color: '#15803D' }}>
                    GRAB
                  </Text>
                </View>
                <View style={styles.actionTextBox}>
                  <Text style={styles.actionTitle}>GrabPay • Subway Lunch</Text>
                  <Text style={styles.actionDesc}>RM16.50 • Auto-insert into Food</Text>
                </View>
                <Text style={{ color: '#9264ff', fontWeight: '700' }}>Trigger ⚡</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelSheetBtn}
                onPress={() => setIsSimulatePickerOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelSheetText}>{t('cancel')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        )}

        {/* Metric Selector Bottom Sheet */}
        {isBalanceSheetOpen && (
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setIsBalanceSheetOpen(false)}
          >
            <View style={styles.metricSheetContainer}>
              <View style={styles.metricSheetHandle} />

              {balanceMetrics.map((item, index) => {
                const isSelected = selectedBalanceMetric === item.id;
                return (
                  <View key={item.id}>
                    {index > 0 && <View style={styles.metricDivider} />}
                    <TouchableOpacity
                      style={styles.metricItemRow}
                      activeOpacity={0.7}
                      onPress={() => {
                        setSelectedBalanceMetric(item.id);
                        setIsBalanceSheetOpen(false);
                      }}
                    >
                      <View style={styles.metricItemIconBox}>
                        {item.symbol ? (
                          <Text style={styles.metricSymbolText}>{item.symbol}</Text>
                        ) : (
                          <Ionicons name={item.iconName} size={20} color="#64748B" />
                        )}
                      </View>

                      <View style={styles.metricItemTextCol}>
                        <Text style={styles.metricItemTitle}>{item.title}</Text>
                        <Text style={styles.metricItemSubtitle}>{item.subtitle}</Text>
                      </View>

                      {isSelected && (
                        <Ionicons name="checkmark" size={20} color="#9264ff" />
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </TouchableOpacity>
        )}

        {/* AI Receipt Scanner Modal */}
        <AIReceiptScannerModal
          visible={isReceiptScannerOpen}
          onClose={() => {
            setIsReceiptScannerOpen(false);
            if (scanFromLogModal) {
              setScanFromLogModal(false);
              setTimeout(() => setIsLogModalOpen(true), 300);
            }
          }}
          onSaveReceipt={handleSaveScannedReceipt}
        />

        {/* Impulse Buy 48-Hour Chill Calculator Modal */}
        <ImpulseCalculatorModal
          visible={isImpulseModalOpen}
          onClose={() => setIsImpulseModalOpen(false)}
          onStartChillLock={handleStartImpulseLock}
        />

        {/* MANUAL LOG TRANSACTION MODAL */}
        <Modal
          visible={isLogModalOpen}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setIsLogModalOpen(false)}
        >
          <SafeAreaView style={styles.logModalSafeArea}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}
              style={{ flex: 1 }}
            >
              <ScrollView
                contentContainerStyle={[styles.logModalScroll, { flexGrow: 1 }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* Header */}
                <View style={styles.logHeaderRow}>
                  <TouchableOpacity
                    style={styles.logCancelBtn}
                    onPress={() => setIsLogModalOpen(false)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.logCancelText}>{t('cancel')}</Text>
                  </TouchableOpacity>

                  <Text style={styles.logHeaderTitle}>{t('log_transaction')}</Text>

                  <TouchableOpacity
                    style={styles.logScanHeaderBtn}
                    onPress={handleScanFromInsideLog}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="scan-outline" size={20} color="#9264ff" />
                  </TouchableOpacity>
                </View>

                {/* Expense / Income Segmented Switcher */}
                <View style={styles.logSegmentedBox}>
                  <TouchableOpacity
                    style={[
                      styles.logSegmentTab,
                      transactionType === 'expense' && styles.logSegmentTabActive,
                    ]}
                    onPress={() => {
                      setTransactionType('expense');
                      setSelectedCategory(defaultExpenseCategories[0]);
                      setIsCustomCategory(false);
                      setPaymentMethod('eWallet');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.logSegmentText,
                        transactionType === 'expense' && styles.logSegmentTextActive,
                      ]}
                    >
                      {t('expense_label')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.logSegmentTab,
                      transactionType === 'income' && styles.logSegmentTabActive,
                    ]}
                    onPress={() => {
                      setTransactionType('income');
                      setSelectedCategory(defaultIncomeCategories[0]);
                      setIsCustomCategory(false);
                      setPaymentMethod('Bank');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.logSegmentText,
                        transactionType === 'income' && styles.logSegmentTextActive,
                      ]}
                    >
                      {t('income_label_short')}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Amount Section */}
                <View style={styles.logAmountSection}>
                  <Text style={styles.logAmountCurrencyLabel}>RM</Text>
                  <TextInput
                    style={styles.logAmountInput}
                    placeholder="0.00"
                    placeholderTextColor="#CBD5E1"
                    keyboardType="decimal-pad"
                    value={amount}
                    onChangeText={setAmount}
                    autoFocus={Platform.OS !== 'web'}
                  />

                  <TouchableOpacity
                    style={styles.scanReceiptPillBtn}
                    onPress={handleScanFromInsideLog}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name="scan-outline"
                      size={16}
                      color="#9264ff"
                      style={{ marginRight: 6 }}
                    />
                    <Text style={styles.scanReceiptPillText}>{t('scan_receipt_btn')}</Text>
                  </TouchableOpacity>
                </View>

                {/* Category Header */}
                <Text style={styles.logCategoryHeader}>{t('category_label')}</Text>

                {/* Category Grid */}
                <View style={styles.logCategoryGrid}>
                  {activeCategoryList.map((cat) => {
                    const isSelected = !isCustomCategory && selectedCategory.id === cat.id;

                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          styles.logCategoryPill,
                          isSelected && styles.logCategoryPillActive,
                        ]}
                        onPress={() => {
                          setSelectedCategory(cat);
                          setIsCustomCategory(false);
                        }}
                        activeOpacity={0.7}
                      >
                        <Text style={{ fontSize: 16 }}>{cat.emoji}</Text>
                        <Text
                          style={[
                            styles.logCategoryText,
                            isSelected && styles.logCategoryTextActive,
                          ]}
                          numberOfLines={1}
                        >
                          {cat.name} {isSelected ? '✓' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  {transactionType === 'expense' && (
                    <TouchableOpacity
                      style={[
                        styles.logCategoryPill,
                        showMore && styles.logCategoryPillActive,
                      ]}
                      onPress={() => setShowMore((prev) => !prev)}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name="grid-outline"
                        size={16}
                        color={showMore ? '#FFFFFF' : '#0D0E15'}
                        style={{ marginRight: 6 }}
                      />
                      <Text
                        style={[
                          styles.logCategoryText,
                          showMore && styles.logCategoryTextActive,
                          { marginLeft: 0 },
                        ]}
                      >
                        {showMore ? t('less_btn') : t('more_btn')}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.logCategoryPill,
                      styles.logCategoryPillCustom,
                      isCustomCategory && styles.logCategoryPillActive,
                    ]}
                    onPress={() => setIsCustomCategory(true)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.logCategoryText,
                        isCustomCategory && styles.logCategoryTextActive,
                        { marginLeft: 0 },
                      ]}
                    >
                      {t('custom_btn')}
                    </Text>
                  </TouchableOpacity>
                </View>

                {isCustomCategory && (
                  <View style={styles.customCategoryRow}>
                    <TextInput
                      style={styles.customCategoryInput}
                      placeholder={t('custom_category_placeholder')}
                      placeholderTextColor="#94A3B8"
                      value={customCategoryName}
                      onChangeText={setCustomCategoryName}
                    />
                  </View>
                )}

                {/* Form List: Name, Notes, Payment Method, Date, Recurring */}
                <View style={styles.logFormContainer}>
                  <View style={styles.logFormRow}>
                    <Text style={styles.logFormLabel}>{t('name_label')}</Text>
                    <TextInput
                      style={styles.logNameInput}
                      placeholder={t('optional_placeholder')}
                      placeholderTextColor="#94A3B8"
                      value={transactionName}
                      onChangeText={setTransactionName}
                    />
                  </View>
                  <View style={styles.logFormDivider} />

                  <View style={styles.logFormRow}>
                    <Text style={styles.logFormLabel}>{t('notes_label')}</Text>
                    <TextInput
                      style={styles.logNameInput}
                      placeholder={t('notes_placeholder')}
                      placeholderTextColor="#94A3B8"
                      value={transactionNotes}
                      onChangeText={setTransactionNotes}
                    />
                  </View>
                  <View style={styles.logFormDivider} />

                  <View style={styles.logFormRow}>
                    <Text style={styles.logFormLabel}>{t('payment_method_label')}</Text>
                    <View style={styles.paymentPillsRow}>
                      {PAYMENT_METHODS.map((pm) => {
                        const active = paymentMethod === pm;
                        return (
                          <TouchableOpacity
                            key={pm}
                            style={[
                              styles.paymentPill,
                              active && styles.paymentPillActive,
                            ]}
                            onPress={() => setPaymentMethod(pm)}
                            activeOpacity={0.75}
                          >
                            <Text
                              style={[
                                styles.paymentPillText,
                                active && styles.paymentPillTextActive,
                              ]}
                            >
                              {paymentLabel(pm)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                  <View style={styles.logFormDivider} />

                  <View style={styles.logFormRow}>
                    <Text style={styles.logFormLabel}>{t('date_label')}</Text>
                    <View style={styles.logDatePillsRow}>
                      <View style={styles.logDateBadge}>
                        <Text style={styles.logDateBadgeText}>{currentDateParts.date}</Text>
                      </View>
                      <View style={styles.logDateBadge}>
                        <Text style={styles.logDateBadgeText}>{currentDateParts.time}</Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.logFormDivider} />

                  {transactionType === 'expense' && (
                    <View style={styles.logFormRow}>
                      <Text style={styles.logFormLabel}>{t('recurring_label')}</Text>
                      <Switch
                        value={isRecurring}
                        onValueChange={setIsRecurring}
                        trackColor={{ false: '#E2E8F0', true: '#9264ff' }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  )}
                </View>

                {/* Add Button */}
                <TouchableOpacity
                  style={[
                    styles.logAddButton,
                    parseFloat(amount) > 0
                      ? styles.logAddButtonActive
                      : styles.logAddButtonDisabled,
                  ]}
                  onPress={handleSaveTransaction}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.logAddButtonText,
                      parseFloat(amount) > 0
                        ? styles.logAddButtonTextActive
                        : styles.logAddButtonTextDisabled,
                    ]}
                  >
                    {t('add_action')}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>

        {/* EXPENSE / INCOME DETAIL MODAL */}
        <Modal
          visible={!!selectedExpenseDetail}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => {
            if (isEditingTx) {
              setIsEditingTx(false);
            } else if (selectedItemTransaction) {
              setSelectedItemTransaction(null);
            } else {
              setSelectedExpenseDetail(null);
            }
          }}
        >
          <SafeAreaView style={styles.detailSafeArea}>
            {selectedItemTransaction ? (
              <View style={{ flex: 1, width: '100%' }}>
                <View style={styles.txDetailHeader}>
                  <TouchableOpacity
                    style={styles.detailCircleBtn}
                    onPress={() => setSelectedItemTransaction(null)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="chevron-back" size={22} color="#0D0E15" />
                  </TouchableOpacity>

                  <Text style={styles.txDetailHeaderTitle}>
                    {selectedItemTransaction.type === 'income'
                      ? t('income_label_short')
                      : t('expense_label')}
                  </Text>

                  <TouchableOpacity
                    style={styles.txDetailEditPill}
                    onPress={() => {
                      setEditTxAmount(String(selectedItemTransaction.amount));
                      setEditTxTitle(selectedItemTransaction.title);
                      setEditTxNotes(selectedItemTransaction.notes || '');
                      setIsEditingTx(true);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.txDetailEditText}>{t('edit_action')}</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.txDetailScroll}
                  contentContainerStyle={styles.txDetailScrollContent}
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.txDetailAvatarBox}>
                    <Text style={styles.txDetailAvatarEmoji}>
                      {selectedItemTransaction.emoji || '☕'}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.txDetailHeroAmount,
                      {
                        color:
                          selectedItemTransaction.type === 'income'
                            ? '#10B981'
                            : '#EF4444',
                      },
                    ]}
                  >
                    {selectedItemTransaction.type === 'income' ? '+' : '-'}RM
                    {Number(selectedItemTransaction.amount).toFixed(2)}
                  </Text>

                  <Text style={styles.txDetailHeroCategory}>
                    {selectedItemTransaction.title}
                  </Text>

                  <Text style={styles.txDetailSectionHeading}>{t('details')}</Text>

                  <View style={styles.txDetailCard}>
                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('category_label')}</Text>
                      <View style={styles.txDetailRowRight}>
                        <Text style={{ fontSize: 16, marginRight: 6 }}>
                          {selectedItemTransaction.emoji || '☕'}
                        </Text>
                        <Text style={styles.txDetailRowValue}>
                          {selectedItemTransaction.category || selectedItemTransaction.title}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.txDetailRowDivider} />

                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('date_label')}</Text>
                      <Text style={styles.txDetailRowValue}>
                        {selectedItemTransaction.fullDate || selectedItemTransaction.date}
                      </Text>
                    </View>
                    <View style={styles.txDetailRowDivider} />

                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('time_label')}</Text>
                      <Text style={styles.txDetailRowValue}>
                        {selectedItemTransaction.time || currentDateParts.time}
                      </Text>
                    </View>
                    <View style={styles.txDetailRowDivider} />

                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('payment_method_label')}</Text>
                      <Text style={styles.txDetailRowValue}>
                        {paymentLabel(selectedItemTransaction.paymentMethod || 'eWallet')}
                      </Text>
                    </View>
                    <View style={styles.txDetailRowDivider} />

                    {!!selectedItemTransaction.notes && (
                      <>
                        <View style={styles.txDetailRow}>
                          <Text style={styles.txDetailRowLabel}>{t('notes_label')}</Text>
                          <Text
                            style={[styles.txDetailRowValue, { maxWidth: '62%', textAlign: 'right' }]}
                            numberOfLines={2}
                          >
                            {selectedItemTransaction.notes}
                          </Text>
                        </View>
                        <View style={styles.txDetailRowDivider} />
                      </>
                    )}

                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('logged_by_label')}</Text>
                      <Text style={styles.txDetailRowValue}>
                        {selectedItemTransaction.bankSource
                          ? `${selectedItemTransaction.bankSource} (Auto)`
                          : 'CashCompass'}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.txDetailSectionHeading}>{t('photos_label')}</Text>

                  <View style={styles.txDetailCard}>
                    <View style={styles.txPhotosGrid}>
                      {attachedPhotos.map((photoUri, pIdx) => (
                        <View key={pIdx} style={styles.txPhotoThumb}>
                          <Image
                            source={{ uri: photoUri }}
                            style={{ width: '100%', height: '100%', borderRadius: 16 }}
                          />
                        </View>
                      ))}
                      <TouchableOpacity
                        style={styles.txAddPhotoBtn}
                        activeOpacity={0.7}
                        onPress={handleAddPhoto}
                      >
                        <Ionicons name="add" size={24} color="#94A3B8" />
                        <Text style={styles.txAddPhotoText}>{t('add_action')}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.txDeleteBtn}
                    activeOpacity={0.8}
                    onPress={handleDeleteTransactionDirectly}
                  >
                    <Text style={styles.txDeleteBtnText}>{t('delete_action')}</Text>
                  </TouchableOpacity>
                </ScrollView>

                {isEditingTx && (
                  <View style={styles.editTxOverlay}>
                    <View style={styles.editTxCard}>
                      <View style={styles.editTxHeader}>
                        <Text style={styles.editTxTitle}>{t('edit_transaction')}</Text>
                        <TouchableOpacity
                          onPress={() => setIsEditingTx(false)}
                          activeOpacity={0.7}
                        >
                          <Ionicons name="close" size={22} color="#64748B" />
                        </TouchableOpacity>
                      </View>

                      <Text style={styles.editLimitDesc}>{t('update_tx_desc')}</Text>

                      <View style={[styles.editLimitInputBox, { marginBottom: 12 }]}>
                        <Ionicons
                          name="pricetag-outline"
                          size={18}
                          color="#94A3B8"
                          style={{ marginRight: 8 }}
                        />
                        <TextInput
                          style={styles.editLimitInput}
                          placeholder={t('name_label')}
                          placeholderTextColor="#94A3B8"
                          value={editTxTitle}
                          onChangeText={setEditTxTitle}
                        />
                      </View>

                      <View style={[styles.editLimitInputBox, { marginBottom: 12 }]}>
                        <Text style={styles.editLimitCurrency}>RM</Text>
                        <TextInput
                          style={styles.editLimitInput}
                          placeholder="0.00"
                          placeholderTextColor="#94A3B8"
                          keyboardType="decimal-pad"
                          value={editTxAmount}
                          onChangeText={setEditTxAmount}
                          autoFocus
                        />
                      </View>

                      <View style={styles.editLimitInputBox}>
                        <Ionicons
                          name="document-text-outline"
                          size={18}
                          color="#94A3B8"
                          style={{ marginRight: 8 }}
                        />
                        <TextInput
                          style={styles.editLimitInput}
                          placeholder={t('notes_placeholder')}
                          placeholderTextColor="#94A3B8"
                          value={editTxNotes}
                          onChangeText={setEditTxNotes}
                        />
                      </View>

                      <TouchableOpacity
                        style={styles.editLimitSaveBtn}
                        onPress={handleSaveEditTx}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.editLimitSaveText}>{t('save_changes')}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            ) : (
              <>
                <View style={styles.detailHeaderRow}>
                  <TouchableOpacity
                    style={styles.detailCircleBtn}
                    onPress={() => setSelectedExpenseDetail(null)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="close" size={22} color="#0D0E15" />
                  </TouchableOpacity>

                  <Text style={styles.detailHeaderTitle} numberOfLines={1}>
                    {selectedExpenseDetail?.title}
                  </Text>

                  <TouchableOpacity
                    style={styles.detailCircleBtn}
                    onPress={() => setIsMenuOpen((prev) => !prev)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="ellipsis-horizontal" size={22} color="#0D0E15" />
                  </TouchableOpacity>
                </View>

                {isMenuOpen && (
                  <View style={styles.floatingMenuCard}>
                    {selectedExpenseDetail?.type !== 'income' && (
                      <TouchableOpacity
                        style={styles.floatingMenuItem}
                        onPress={handleOpenEditLimit}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name="speedometer-outline"
                          size={20}
                          color="#0D0E15"
                          style={{ marginRight: 10 }}
                        />
                        <Text style={styles.floatingMenuText}>
                          {selectedExpenseDetail?.limit ? 'Edit Limit' : 'Set Limit'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {selectedExpenseDetail?.limit && (
                      <TouchableOpacity
                        style={styles.floatingMenuItem}
                        onPress={handleRemoveLimit}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name="close-circle-outline"
                          size={20}
                          color="#EF4444"
                          style={{ marginRight: 10 }}
                        />
                        <Text style={[styles.floatingMenuText, { color: '#EF4444' }]}>
                          Remove Limit
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={styles.floatingMenuItem}
                      onPress={() => {
                        setIsMenuOpen(false);
                        handleDeleteFromDetail();
                      }}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={20}
                        color="#EF4444"
                        style={{ marginRight: 10 }}
                      />
                      <Text style={[styles.floatingMenuText, { color: '#EF4444' }]}>
                        {t('delete_action')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <View style={styles.detailContentContainer}>
                  <Text style={styles.detailMyExpensesLabel}>
                    {selectedExpenseDetail?.type === 'income'
                      ? t('total_received_label')
                      : t('total_spent_label')}
                  </Text>
                  <Text
                    style={[
                      styles.detailBigAmount,
                      {
                        color:
                          selectedExpenseDetail?.type === 'income' ? '#10B981' : '#EF4444',
                      },
                    ]}
                  >
                    RM{selectedExpenseDetail?.amount}
                  </Text>

                  {selectedExpenseDetail?.limit && (
                    <View style={styles.limitBadgeRow}>
                      <Text style={styles.limitBadgeText}>
                        Monthly Limit: RM{selectedExpenseDetail.limit} (
                        {Math.round(
                          (selectedExpenseDetail.amount / selectedExpenseDetail.limit) * 100
                        )}
                        %)
                      </Text>
                    </View>
                  )}

                  <Text style={styles.detailDateHeader}>
                    {selectedExpenseDetail?.date}
                  </Text>

                  <TouchableOpacity
                    style={styles.detailTransactionCard}
                    activeOpacity={0.7}
                    onPress={() => setSelectedItemTransaction(selectedExpenseDetail)}
                  >
                    <View style={styles.detailTxLeft}>
                      <Text style={styles.detailTxEmoji}>
                        {selectedExpenseDetail?.emoji || '💸'}
                      </Text>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.detailTxTitle} numberOfLines={1}>
                          {selectedExpenseDetail?.title}
                        </Text>
                        <Text style={styles.detailTxSubtitle} numberOfLines={1}>
                          {selectedExpenseDetail?.time}
                          {selectedExpenseDetail?.paymentMethod
                            ? ` • ${paymentLabel(selectedExpenseDetail.paymentMethod)}`
                            : ''}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text
                        style={[
                          styles.detailTxAmount,
                          {
                            color:
                              selectedExpenseDetail?.type === 'income'
                                ? '#10B981'
                                : '#EF4444',
                          },
                        ]}
                      >
                        {selectedExpenseDetail?.type === 'income' ? '+' : '-'}RM
                        {selectedExpenseDetail?.amount}
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color="#94A3B8"
                        style={{ marginLeft: 6 }}
                      />
                    </View>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* EDIT LIMIT OVERLAY */}
            {isEditLimitModalOpen && (
              <View style={styles.editLimitBackdrop}>
                <View style={styles.editLimitCard}>
                  <View style={styles.editLimitHeader}>
                    <Text style={styles.editLimitTitle}>Set Monthly Limit</Text>
                    <TouchableOpacity
                      onPress={() => setIsEditLimitModalOpen(false)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="close" size={22} color="#64748B" />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.editLimitDesc}>
                    Set a budget limit for {selectedExpenseDetail?.title} to track your spending.
                  </Text>

                  <View style={styles.editLimitInputBox}>
                    <Text style={styles.editLimitCurrency}>RM</Text>
                    <TextInput
                      style={styles.editLimitInput}
                      placeholder="0.00"
                      placeholderTextColor="#94A3B8"
                      keyboardType="decimal-pad"
                      value={newLimitValue}
                      onChangeText={setNewLimitValue}
                      autoFocus
                    />
                  </View>

                  <TouchableOpacity
                    style={styles.editLimitSaveBtn}
                    onPress={handleSaveLimit}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.editLimitSaveText}>Save Limit</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </SafeAreaView>
        </Modal>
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
    paddingBottom: 110,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillButton: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 27,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  pillButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0D0E15',
  },
  dateFilterButton: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 27,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  dateFilterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0D0E15',
  },

  // Big Hero Card
  heroCardContainer: {
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 16,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  heroGlassBlur: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  heroGlassGradient: {
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 22,
    borderRadius: 18,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  heroBankName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
    letterSpacing: 0.2,
  },
  heroAccountType: {
    fontSize: 10,
    fontWeight: '600',
    color: '#666666',
    letterSpacing: 1.2,
    marginTop: 2,
  },
  heroTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4EDFF',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 27,
    borderWidth: 0,
    borderColor: 'rgba(146, 100, 255, 0.25)',
  },
  heroTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9264ff',
    marginLeft: 3,
  },
  heroBalanceSection: {
    marginBottom: 20,
  },
  heroBalanceLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  heroBalanceLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666666',
    letterSpacing: 1.2,
  },
  heroEyeBtn: {
    marginLeft: 8,
    padding: 2,
  },
  heroBalanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  heroCurrencyPrefix: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0D0E15',
    marginRight: 6,
  },
  heroBalanceNumber: {
    fontSize: 48,
    fontWeight: '700',
    color: '#0D0E15',
    letterSpacing: -1,
    flexShrink: 1,
  },
  heroBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    gap: 40,
  },
  heroStatCol: {
    minWidth: 90,
    flexShrink: 1,
  },
  heroStatLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#666666',
    letterSpacing: 1,
    marginBottom: 3,
  },
  heroStatValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
  },

  // Daily Limit Card
  dailyLimitHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  dailyLimitTitleWrap: {
    flex: 1,
  },
  dailyLimitTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
  },
  dailyLimitSub: {
    fontSize: 12,
    fontWeight: '500',
    color: '#666666',
    marginTop: 2,
  },
  dailyLimitRatioText: {
    fontSize: 14,
    fontWeight: '700',
  },
  debtInlineRow: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.04)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  debtInlineLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666666',
    flex: 1,
  },
  debtInlineValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9264ff',
  },

  // Quick Action Buttons (Bills & Receipts)
  quickActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  quickActionCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  quickActionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0D0E15',
    marginLeft: 8,
  },

  // Metric Selector Bottom Sheet
  metricSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 38 : 24,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.05)',
  },
  metricSheetHandle: {
    width: 44,
    height: 5,
    backgroundColor: '#CBD5E1',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
  },
  metricItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 4,
  },
  metricItemIconBox: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  metricSymbolText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#64748B',
  },
  metricItemTextCol: {
    flex: 1,
  },
  metricItemTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
  },
  metricItemSubtitle: {
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 2,
  },
  metricDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginLeft: 46,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#0D0E15',
    marginBottom: 16,
    marginTop: 6,
  },
  sectionActionLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9264ff',
  },
  inlineAddText: {
    color: '#9264ff',
    fontWeight: '700',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    padding: 16,
    marginBottom: 16,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  itemTextWrap: {
    flex: 1,
  },
  emojiIcon: {
    fontSize: 22,
    marginRight: 12,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0D0E15',
  },
  itemMetaSub: {
    fontSize: 12,
    color: '#666666',
    marginTop: 2,
  },
  autoLoggedBadge: {
    fontSize: 11,
    color: '#9264ff',
    fontWeight: '600',
    marginTop: 2,
  },
  itemAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
  },
  progressBarBackground: {
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#9264ff',
    borderRadius: 3,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.04)',
    marginVertical: 12,
  },
  chartCardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  chartContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendContainer: {
    flex: 1,
  },
  totalText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0D0E15',
    marginBottom: 8,
  },
  legendEmptyText: {
    fontSize: 13,
    color: '#94A3B8',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  legendText: {
    fontSize: 13,
    color: '#666666',
    fontWeight: '500',
    flex: 1,
  },
  chartCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
  },
  lineChartPlaceholder: {
    height: 95,
    justifyContent: 'flex-end',
    marginBottom: 10,
    position: 'relative',
  },
  chartBarsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 65,
    paddingHorizontal: 4,
    width: '100%',
  },
  barColumn: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    width: '16.6%',
    height: '100%',
  },
  barPill: {
    width: 14,
    borderRadius: 7,
  },
  tooltip: {
    position: 'absolute',
    top: 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 0,
    borderColor: 'rgba(0,0,0,0.06)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    zIndex: 10,
  },
  tooltipText: {
    fontWeight: '700',
    fontSize: 12,
    color: '#0D0E15',
  },
  chartBaseline: {
    height: 2,
    backgroundColor: '#9264ff',
    borderRadius: 1,
    marginTop: 2,
  },
  monthsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  monthTapItem: {
    width: '16.6%',
    alignItems: 'center',
  },
  monthText: {
    fontSize: 12,
    color: '#666666',
  },
  // FAB
  fab: {
    position: 'absolute',
    bottom: 95,
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#9264ff',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 101,
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
    zIndex: 999,
  },
  fabMenuSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
    marginBottom: 4,
  },
  sheetSubtitle: {
    fontSize: 13,
    color: '#666666',
    marginBottom: 18,
  },
  simHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  actionItemGlassWrapper: {
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 0,
    borderColor: 'rgba(255, 255, 255, 0.45)',
  },
  actionItemGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  actionIconBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  actionTextBox: {
    flex: 1,
    marginRight: 8,
  },
  wowBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  wowBadge: {
    backgroundColor: '#F4EDFF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  wowBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#9264ff',
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
  },
  actionDesc: {
    fontSize: 12,
    color: '#666666',
    marginTop: 2,
  },
  cancelSheetBtn: {
    backgroundColor: '#F1F5F9',
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  cancelSheetText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
  },

  // Log Transaction Modal Styles
  logModalSafeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    maxWidth: 430,
    width: '100%',
    alignSelf: 'center',
  },
  logModalScroll: {
    paddingBottom: 40,
  },
  logHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    paddingBottom: 10,
  },
  logCancelBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 0.5,
    borderColor: '#E2E8F0',
  },
  logCancelText: {
    color: '#9264ff',
    fontSize: 15,
    fontWeight: '600',
  },
  logHeaderTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0D0E15',
  },
  logScanHeaderBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logSegmentedBox: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 24,
    padding: 3,
    marginHorizontal: 20,
    marginTop: 14,
    marginBottom: 10,
  },
  logSegmentTab: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 21,
  },
  logSegmentTabActive: {
    backgroundColor: '#FFFFFF',
    borderWidth: 0.5,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  logSegmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666666',
  },
  logSegmentTextActive: {
    color: '#0D0E15',
    fontWeight: '700',
  },
  logAmountSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  logAmountCurrencyLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#94A3B8',
    marginBottom: 2,
  },
  logAmountInput: {
    fontSize: 40,
    fontWeight: '800',
    color: '#0D0E15',
    minWidth: 90,
    textAlign: 'center',
    height: 52,
  },
  scanReceiptPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4EDFF',
    borderWidth: 0,
    borderColor: 'rgba(146, 100, 255, 0.25)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 8,
  },
  scanReceiptPillText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9264ff',
  },
  logCategoryHeader: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  logCategoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  logCategoryPill: {
    width: '48.5%',
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F8FAFC',
    borderWidth: 0,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  logCategoryPillActive: {
    backgroundColor: '#9264ff',
    borderColor: '#9264ff',
  },
  logCategoryPillCustom: {
    backgroundColor: '#F8FAFC',
    borderWidth: 0,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
  },
  logCategoryText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0D0E15',
    marginLeft: 6,
    flexShrink: 1,
  },
  logCategoryTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  customCategoryRow: {
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  customCategoryInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 0,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 44,
    fontSize: 14,
    color: '#0D0E15',
  },
  logFormContainer: {
    paddingHorizontal: 20,
    marginTop: 6,
  },
  logFormRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  logFormLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0D0E15',
  },
  logNameInput: {
    fontSize: 15,
    color: '#0D0E15',
    textAlign: 'right',
    flex: 1,
    marginLeft: 20,
  },
  paymentPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
    flex: 1,
    marginLeft: 12,
  },
  paymentPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  paymentPillActive: {
    backgroundColor: '#F4EDFF',
  },
  paymentPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666666',
  },
  paymentPillTextActive: {
    color: '#9264ff',
    fontWeight: '700',
  },
  logDatePillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logDateBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginLeft: 8,
  },
  logDateBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0D0E15',
  },
  logFormDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  logAddButton: {
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: 24,
    marginBottom: 20,
  },
  logAddButtonActive: {
    backgroundColor: '#9264ff',
  },
  logAddButtonDisabled: {
    backgroundColor: '#EDE9FE',
  },
  logAddButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  logAddButtonTextActive: {
    color: '#FFFFFF',
  },
  logAddButtonTextDisabled: {
    color: '#A78BFA',
  },

  // Detail Modal Styles
  detailSafeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    maxWidth: 430,
    width: '100%',
    alignSelf: 'center',
  },
  detailHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    paddingBottom: 20,
    zIndex: 10,
  },
  detailCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: '#F1F5F9',
  },
  detailHeaderTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 8,
  },
  floatingMenuCard: {
    position: 'absolute',
    top: Platform.OS === 'android' ? 66 : 56,
    right: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.08)',
    minWidth: 180,
    zIndex: 999,
  },
  floatingMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  floatingMenuText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0D0E15',
  },
  detailContentContainer: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  detailMyExpensesLabel: {
    fontSize: 14,
    color: '#666666',
    fontWeight: '500',
    marginBottom: 4,
  },
  detailBigAmount: {
    fontSize: 32,
    fontWeight: '800',
    color: '#0D0E15',
    marginBottom: 24,
  },
  limitBadgeRow: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 20,
  },
  limitBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666666',
  },
  detailDateHeader: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
    marginBottom: 12,
  },
  detailTransactionCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 0.5,
    borderColor: 'rgba(0,0,0,0.04)',
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailTxLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  detailTxEmoji: {
    fontSize: 24,
    marginRight: 12,
  },
  detailTxTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
  },
  detailTxSubtitle: {
    fontSize: 12,
    color: '#666666',
    marginTop: 2,
  },
  detailTxAmount: {
    fontSize: 16,
    fontWeight: '700',
    color: '#EF4444',
  },
  editLimitBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  editLimitCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    borderWidth: 0.5,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  editLimitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  editLimitTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
  },
  editLimitDesc: {
    fontSize: 14,
    color: '#666666',
    marginBottom: 16,
  },
  editLimitInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 0.5,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
    marginBottom: 20,
  },
  editLimitCurrency: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
    marginRight: 8,
  },
  editLimitInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
  },
  editLimitSaveBtn: {
    backgroundColor: '#9264ff',
    height: 50,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editLimitSaveText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  txDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  txDetailHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0D0E15',
  },
  txDetailEditPill: {
    paddingVertical: 7,
    paddingHorizontal: 18,
    borderRadius: 27,
    borderWidth: 0,
    borderColor: 'rgba(146, 100, 255, 0.25)',
    backgroundColor: '#F4EDFF',
  },
  txDetailEditText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#9264ff',
  },
  txDetailScroll: {
    flex: 1,
    width: '100%',
  },
  txDetailScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
    alignItems: 'center',
  },
  txDetailAvatarBox: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  txDetailAvatarEmoji: {
    fontSize: 38,
  },
  txDetailHeroAmount: {
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: -1,
    marginBottom: 4,
  },
  txDetailHeroCategory: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0D0E15',
    marginBottom: 24,
  },
  txDetailSectionHeading: {
    alignSelf: 'flex-start',
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
    marginBottom: 10,
    marginTop: 10,
  },
  txDetailCard: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 22,
    borderWidth: 0.5,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginBottom: 16,
  },
  txDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
  },
  txDetailRowLabel: {
    fontSize: 15,
    color: '#8E8E93',
    fontWeight: '500',
  },
  txDetailRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  txDetailRowValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0D0E15',
  },
  txDetailRowDivider: {
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.04)',
  },
  txPhotosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: 10,
    gap: 12,
  },
  txAddPhotoBtn: {
    width: 80,
    height: 80,
    borderRadius: 18,
    borderWidth: 0.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  txAddPhotoText: {
    fontSize: 12,
    color: '#8E8E93',
    fontWeight: '600',
    marginTop: 2,
  },
  txPhotoThumb: {
    width: 80,
    height: 80,
    borderRadius: 18,
    overflow: 'hidden',
  },
  txDeleteBtn: {
    width: '100%',
    backgroundColor: '#FEE2E2',
    borderRadius: 27,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    marginBottom: 20,
  },
  txDeleteBtnText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: '700',
  },
  editTxOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    zIndex: 9999,
  },
  editTxCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  editTxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  editTxTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
  },
});
