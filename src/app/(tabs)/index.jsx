import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import AIReceiptScannerModal from '../../components/AIReceiptScannerModal';
import AppBackground from '../../components/AppBackground';
import AutoSpendingBanner from '../../components/AutoSpendingBanner';
import InteractivePieChart from '../../components/InteractivePieChart';
import NumericKeyboardAccessory, {
  getNumericAccessoryId,
} from '../../components/NumericKeyboardAccessory';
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
import { mapReceiptToFormValues } from '../../services/receiptOcr';
import { formatRM } from '../../utils/formatCurrency';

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
  } = useApp();

  const isBM = language === 'BM';

  // Modals visibility
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);
  const [isSimulatePickerOpen, setIsSimulatePickerOpen] = useState(false);
  const [scanFromLogModal, setScanFromLogModal] = useState(false);
  const [isBalanceSheetOpen, setIsBalanceSheetOpen] = useState(false);
  const [selectedBalanceMetric, setSelectedBalanceMetric] = useState('left');
  const [isBalanceHidden, setIsBalanceHidden] = useState(false);
  const [selectedPieCategory, setSelectedPieCategory] = useState(null);

  const scrollViewRef = useRef(null);
  const logAmountInputRef = useRef(null);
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
  const [presetLogDateObj, setPresetLogDateObj] = useState(null);
  const [scannedReceiptUri, setScannedReceiptUri] = useState(null);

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
          emoji: item.emoji || '💸',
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
    const perDayAmount = totalExpenses / daysSoFar;
    const dailyRoomAmount = Math.max(0, leftThisMonth / daysRemaining);

    return [
      {
        id: 'left',
        title: t('metric_left'),
        subtitle: t('metric_left_desc'),
        symbol: '±',
        valueText: formatRM(leftThisMonth, { sign: 'auto' }),
      },
      {
        id: 'spent',
        title: t('metric_spent'),
        subtitle: t('metric_spent_desc'),
        iconName: 'card-outline',
        valueText: formatRM(totalExpenses),
      },
      {
        id: 'income',
        title: t('metric_income'),
        subtitle: t('metric_income_desc'),
        iconName: 'arrow-down',
        valueText: formatRM(totalIncome),
      },
      {
        id: 'bills',
        title: t('metric_bills'),
        subtitle: t('metric_bills_desc'),
        iconName: 'home-outline',
        valueText: formatRM(totalRecurring),
      },
      {
        id: 'everyday',
        title: t('metric_everyday'),
        subtitle: t('metric_everyday_desc'),
        iconName: 'cart-outline',
        valueText: formatRM(totalRegularExpenses),
      },
      {
        id: 'per_day',
        title: t('metric_per_day'),
        subtitle: t('metric_per_day_desc'),
        iconName: 'calendar-outline',
        valueText: formatRM(perDayAmount),
      },
      {
        id: 'daily_room',
        title: t('metric_daily_room'),
        subtitle: t('metric_daily_room_desc'),
        iconName: 'hourglass-outline',
        valueText: formatRM(dailyRoomAmount),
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
    setPresetLogDateObj(null);
    setScannedReceiptUri(null);
    setIsLogModalOpen(true);
  };

  // Open AI Receipt Scanner
  const handleOpenReceiptScanner = () => {
    setIsReceiptScannerOpen(true);
  };

  // Save Scanned Receipt -> Auto-fills the Log Transaction form
  const handleSaveScannedReceipt = (receiptData) => {
    const mapped = mapReceiptToFormValues(
      receiptData,
      defaultExpenseCategories,
      moreExpenseCategories,
      isBM ? 'Diimbas melalui AI OCR' : 'Scanned via AI Receipt OCR'
    );
    if (!mapped) {
      setIsReceiptScannerOpen(false);
      if (scanFromLogModal) {
        setScanFromLogModal(false);
        setTimeout(() => setIsLogModalOpen(true), 300);
      }
      return;
    }

    setTransactionType('expense');
    setAmount(mapped.amount);
    setTransactionName(mapped.title);
    setTransactionNotes(mapped.notes);
    setSelectedCategory(mapped.matchedCategory);
    setShowMore(mapped.showMore);
    setIsCustomCategory(mapped.isCustomCategory);
    setCustomCategoryName(mapped.customCategoryName);
    setPresetLogDateObj(mapped.dateObj);
    setScannedReceiptUri(mapped.receiptUri);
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
      dateObj: presetLogDateObj || new Date(),
      receiptUri: scannedReceiptUri,
    });

    setPresetLogDateObj(null);
    setScannedReceiptUri(null);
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

  const selectedPieCategoryObj = useMemo(
    () => categoryStats.find((c) => c.name === selectedPieCategory) || null,
    [categoryStats, selectedPieCategory]
  );

  const recentDailyExpenses = expenses.slice(0, 5);
  const logModalDateParts = formatDateParts(presetLogDateObj || now);
  const paymentLabel = (method) => {
    if (method === 'Cash') return t('payment_cash');
    if (method === 'Card') return t('payment_card');
    if (method === 'Bank') return t('payment_bank');
    return t('payment_ewallet');
  };

  return (
    <AppBackground style={styles.gradientContainer}>
      <SafeAreaView style={styles.container}>
        {/* FAKTOR WOW I: Auto-Spending Notification Listener Banner */}
        <AutoSpendingBanner
          banner={autoSpendingBanner}
          onDismiss={dismissAutoSpendingBanner}
        />

        {!isHydrated ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color="#8552FF" />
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

            {/* Big Hero Card */}
            <TouchableOpacity
              style={styles.heroCardContainer}
              activeOpacity={0.92}
              onPress={() => setIsBalanceSheetOpen(true)}
            >
              <LinearGradient
                colors={['#FFFFFF', '#FBF8FF', '#F4EDFF']}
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
                    <Ionicons name="swap-vertical" size={13} color="#8552FF" />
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
                    <Text style={styles.heroCurrencyPrefix}>
                      {!isBalanceHidden && activeMetric.id === 'left' && leftThisMonth < 0
                        ? '-RM'
                        : 'RM'}
                    </Text>
                    <Text
                      style={styles.heroBalanceNumber}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {isBalanceHidden
                        ? '••••••'
                        : activeMetric.id === 'left'
                          ? formatRM(Math.abs(leftThisMonth)).replace('RM', '')
                          : activeMetric.valueText.replace('RM', '')}
                    </Text>
                  </View>
                </View>

                {/* Card Bottom: Income & Spending */}
                <View style={styles.heroBottomRow}>
                  <View style={styles.heroStatCol}>
                    <Text style={styles.heroStatLabel}>{t('income_label')}</Text>
                    <Text style={[styles.heroStatValue, { color: '#047857' }]} numberOfLines={1}>
                      {isBalanceHidden ? '••••' : `+${formatRM(totalIncome)}`}
                    </Text>
                  </View>

                  <View style={styles.heroStatCol}>
                    <Text style={styles.heroStatLabel}>{t('spending_label')}</Text>
                    <Text style={[styles.heroStatValue, { color: '#DC2626' }]} numberOfLines={1}>
                      {isBalanceHidden ? '••••' : `-${formatRM(totalExpenses)}`}
                    </Text>
                  </View>
                </View>
              </LinearGradient>
            </TouchableOpacity>

            {/* Daily Spending Limit Progress Card */}
            <View style={styles.card}>
              <View style={styles.dailyLimitHeaderRow}>
                <View style={styles.dailyLimitTitleWrap}>
                  <Text style={styles.dailyLimitTitle}>{t('daily_limit_title')}</Text>
                  <View style={styles.dailyLimitHeroRow}>
                    <Text
                      style={[
                        styles.dailyLimitAmount,
                        { color: isOverDailyLimit ? '#DC2626' : '#0D0E15' },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {isBalanceHidden ? '••••' : formatRM(Math.abs(dailyRemaining))}
                    </Text>
                    <Text
                      style={[
                        styles.dailyLimitSub,
                        isOverDailyLimit && { color: '#DC2626', fontWeight: '700' },
                      ]}
                    >
                      {isOverDailyLimit ? t('daily_limit_over') : t('daily_limit_remaining')}
                    </Text>
                  </View>
                </View>

                <View style={styles.dailyLimitRatioPill}>
                  <Text
                    style={[
                      styles.dailyLimitRatioText,
                      { color: isOverDailyLimit ? '#DC2626' : '#0D0E15' },
                    ]}
                    numberOfLines={1}
                  >
                    {isBalanceHidden
                      ? '••••'
                      : `${formatRM(spentToday)} / ${formatRM(dailyBudgetLimit)}`}
                  </Text>
                  <Text style={styles.dailyLimitRatioCaption} numberOfLines={1}>
                    {t('daily_limit_spent_today')}
                  </Text>
                </View>
              </View>

              <View style={styles.progressBarBackground}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${dailyProgressPercent}%`,
                      backgroundColor: isOverDailyLimit ? '#DC2626' : '#8552FF',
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
                    {othersOweTotal > 0 ? `+${formatRM(othersOweTotal)}` : ''}
                    {othersOweTotal > 0 && youOweTotal > 0 ? ' • ' : ''}
                    {youOweTotal > 0 ? `-${formatRM(youOweTotal)}` : ''} ›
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
              <Text style={styles.sectionHeaderText}>{t('section_expenses')}</Text>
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
                    <View style={styles.emojiBadge}>
                      <Text style={styles.emojiIcon}>🛒</Text>
                    </View>
                    <View style={styles.itemTextWrap}>
                      <Text
                        style={[styles.itemTitle, { color: '#666666' }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {t('no_daily_expenses')}
                      </Text>
                    </View>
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
                        <View style={styles.emojiBadge}>
                          <Text style={styles.emojiIcon}>{item.emoji || '💸'}</Text>
                        </View>
                        <View style={styles.itemTextWrap}>
                          <Text style={styles.itemTitle} numberOfLines={1} ellipsizeMode="tail">
                            {item.title}
                          </Text>
                          <Text style={styles.itemMetaSub} numberOfLines={1} ellipsizeMode="tail">
                            {item.category || t('section_expenses')}
                            {item.date ? ` • ${item.date}` : ''}
                            {item.paymentMethod ? ` • ${paymentLabel(item.paymentMethod)}` : ''}
                          </Text>
                          {item.isAutoLogged && (
                            <Text style={styles.autoLoggedBadge} numberOfLines={1} ellipsizeMode="tail">
                              ⚡ Auto via {item.bankSource || 'Bank'}
                            </Text>
                          )}
                        </View>
                      </View>
                      <Text style={[styles.itemAmount, { color: '#DC2626' }]} numberOfLines={1}>
                        -{formatRM(item.amount)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>

            {/* Recurring Expenses Section (Unified Card) */}
            <View
              onLayout={(e) => {
                recurringSectionYRef.current = e.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.sectionTitle}>{t('section_recurring')}</Text>

              <View style={styles.card}>
                {recurringExpenses.length === 0 ? (
                  <TouchableOpacity
                    style={styles.itemRow}
                    activeOpacity={0.7}
                    onPress={() => {
                      handleOpenManualLog('expense');
                      setIsRecurring(true);
                    }}
                  >
                    <View style={styles.itemLeft}>
                      <View style={styles.emojiBadge}>
                        <Text style={styles.emojiIcon}>🔄</Text>
                      </View>
                      <View style={styles.itemTextWrap}>
                        <Text
                          style={[styles.itemTitle, { color: '#666666' }]}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          {t('no_recurring_yet')}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.inlineAddText}>{t('add_btn')}</Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    {subscriptionItem && (
                      <View>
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
                            <View style={styles.emojiBadge}>
                              <Text style={styles.emojiIcon}>
                                {subscriptionItem.emoji || '📱'}
                              </Text>
                            </View>
                            <View style={styles.itemTextWrap}>
                              <Text style={styles.itemTitle} numberOfLines={1} ellipsizeMode="tail">
                                {subscriptionItem.title}
                              </Text>
                              <Text style={styles.itemMetaSub} numberOfLines={1} ellipsizeMode="tail">
                                {subscriptionItem.category || 'Subscriptions'} •{' '}
                                {formatRM(subscriptionAmount)}/{formatRM(subscriptionLimit)}
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.itemAmount, { color: '#DC2626' }]} numberOfLines={1}>
                            -{formatRM(subscriptionItem.amount)}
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

                    {nonSubscriptionRecurring.map((item, index) => (
                      <View key={item.id}>
                        {(subscriptionItem || index > 0) && <View style={styles.divider} />}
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
                            <View style={styles.emojiBadge}>
                              <Text style={styles.emojiIcon}>{item.emoji || '🏠'}</Text>
                            </View>
                            <View style={styles.itemTextWrap}>
                              <Text style={styles.itemTitle} numberOfLines={1} ellipsizeMode="tail">
                                {item.title}
                              </Text>
                              <Text style={styles.itemMetaSub} numberOfLines={1} ellipsizeMode="tail">
                                {item.category || t('bills_commitments')}
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.itemAmount, { color: '#DC2626' }]} numberOfLines={1}>
                            -{formatRM(item.amount)}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </>
                )}
              </View>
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
                    <View style={styles.emojiBadge}>
                      <Text style={styles.emojiIcon}>💰</Text>
                    </View>
                    <View style={styles.itemTextWrap}>
                      <Text
                        style={[styles.itemTitle, { color: '#666666' }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {t('no_income_logged')}
                      </Text>
                    </View>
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
                        <View style={styles.emojiBadge}>
                          <Text style={styles.emojiIcon}>{item.emoji || '💰'}</Text>
                        </View>
                        <View style={styles.itemTextWrap}>
                          <Text style={styles.itemTitle} numberOfLines={1} ellipsizeMode="tail">
                            {item.title}
                          </Text>
                          <Text style={styles.itemMetaSub} numberOfLines={1} ellipsizeMode="tail">
                            {item.category || t('section_income')}
                            {item.date ? ` • ${item.date}` : ''}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.itemAmount, { color: '#047857' }]} numberOfLines={1}>
                        +{formatRM(item.amount)}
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
                    centerSubLabel={categoryStats.length > 0 ? t('commitments_daily') : ''}
                    accentColor="#DC2626"
                  />
                </View>

                <View style={styles.legendContainer}>
                  <Text style={styles.totalText}>
                    {t('total_label')}:{' '}
                    <Text style={{ color: '#DC2626' }}>{formatRM(totalExpenses)}</Text>
                  </Text>

                  {categoryStats.length === 0 ? (
                    <Text style={styles.legendEmptyText}>{t('no_daily_expenses')}</Text>
                  ) : (
                    categoryStats.slice(0, 5).map((cat) => {
                      const isSel = selectedPieCategory === cat.name;
                      return (
                        <TouchableOpacity
                          key={cat.name}
                          style={[styles.legendRow, isSel && styles.legendRowSelected]}
                          activeOpacity={0.7}
                          onPress={() =>
                            setSelectedPieCategory(isSel ? null : cat.name)
                          }
                        >
                          <View style={[styles.dot, { backgroundColor: cat.color }]} />
                          <Text
                            style={[
                              styles.legendText,
                              isSel && styles.legendTextSelected,
                            ]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                          >
                            {cat.name} ({cat.percentage}%)
                          </Text>
                          {isSel && (
                            <Ionicons
                              name="checkmark-circle"
                              size={14}
                              color="#8552FF"
                              style={{ marginLeft: 4 }}
                            />
                          )}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              </View>

              {categoryStats.length > 0 && (
                selectedPieCategoryObj ? (
                  <TouchableOpacity
                    style={styles.selectedSlicePill}
                    activeOpacity={0.75}
                    onPress={() => setSelectedPieCategory(null)}
                  >
                    <Text style={styles.selectedSliceText} numberOfLines={1}>
                      {selectedPieCategoryObj.emoji} {selectedPieCategoryObj.name}:{' '}
                      {formatRM(selectedPieCategoryObj.amount)} ({selectedPieCategoryObj.percentage}%)
                    </Text>
                    <Ionicons name="close-circle" size={16} color="#8552FF" />
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.chartHintText}>{t('tap_slice_hint')}</Text>
                )
              )}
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
                      left: `${Math.min(68, Math.max(2, selectedMonthIndex * 16 + 2))}%`,
                    },
                  ]}
                >
                  <Text style={styles.tooltipText}>
                    {formatRM(selectedMonthData?.amount || 0)}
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
                              backgroundColor: isSelected ? '#8552FF' : '#E2E8F0',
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

        {/* Floating Action Button (FAB) -> Opens Log Transaction directly */}
        <TouchableOpacity
          style={styles.fab}
          activeOpacity={0.85}
          onPress={() => handleOpenManualLog('expense')}
        >
          <Ionicons name="add" size={32} color="#FFFFFF" />
        </TouchableOpacity>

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
                <Text style={{ color: '#8552FF', fontWeight: '700' }}>Trigger ⚡</Text>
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
                <Text style={{ color: '#8552FF', fontWeight: '700' }}>Trigger ⚡</Text>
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
                <Text style={{ color: '#8552FF', fontWeight: '700' }}>Trigger ⚡</Text>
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
                        <Ionicons name="checkmark" size={20} color="#8552FF" />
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

        {/* MANUAL LOG TRANSACTION MODAL */}
        <Modal
          visible={isLogModalOpen}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setIsLogModalOpen(false)}
          onShow={() => {
            if (Platform.OS !== 'web') {
              setTimeout(() => logAmountInputRef.current?.focus(), 100);
            }
          }}
        >
          <SafeAreaView style={styles.logModalSafeArea}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}
              style={{ flex: 1 }}
            >
              <ScrollView
                contentContainerStyle={[styles.logModalScroll, { flexGrow: 1, paddingBottom: 60 }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
              >
                <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                  <View>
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
                        <Ionicons name="scan-outline" size={20} color="#8552FF" />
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
                            styles.logSegmentTextExpense,
                            transactionType === 'expense'
                              ? styles.logSegmentTextActive
                              : styles.logSegmentTextInactive,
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
                            styles.logSegmentTextIncome,
                            transactionType === 'income'
                              ? styles.logSegmentTextActive
                              : styles.logSegmentTextInactive,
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
                        ref={logAmountInputRef}
                        style={styles.logAmountInput}
                        placeholder="0.00"
                        placeholderTextColor="#CBD5E1"
                        keyboardType="decimal-pad"
                        inputAccessoryViewID={getNumericAccessoryId('cc-home-log-num')}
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
                          color="#8552FF"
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
                              {cat.name}
                            </Text>
                            {isSelected && (
                              <Ionicons
                                name="checkmark"
                                size={15}
                                color="#FFFFFF"
                                style={{ marginLeft: 4 }}
                              />
                            )}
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
                          returnKeyType="done"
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
                          returnKeyType="done"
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
                          returnKeyType="done"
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
                                  {active ? `✓ ${paymentLabel(pm)}` : paymentLabel(pm)}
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
                            <Text style={styles.logDateBadgeText}>{logModalDateParts.date}</Text>
                          </View>
                          <View style={styles.logDateBadge}>
                            <Text style={styles.logDateBadgeText}>{logModalDateParts.time}</Text>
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
                            trackColor={{ false: '#E2E8F0', true: '#8552FF' }}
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
                  </View>
                </TouchableWithoutFeedback>
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
          <NumericKeyboardAccessory nativeID="cc-home-log-num" />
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
                            ? '#047857'
                            : '#DC2626',
                      },
                    ]}
                  >
                    {selectedItemTransaction.type === 'income' ? '+' : '-'}
                    {formatRM(selectedItemTransaction.amount)}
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
                        <Ionicons name="add" size={24} color="#666666" />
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
                  <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}
                    style={styles.editTxOverlay}
                  >
                    <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />
                    <View style={[styles.editTxCard, { maxHeight: '85%' }]}>
                      <View style={styles.editTxHeader}>
                        <Text style={styles.editTxTitle}>{t('edit_transaction')}</Text>
                        <TouchableOpacity
                          onPress={() => {
                            Keyboard.dismiss();
                            setIsEditingTx(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <Ionicons name="close" size={22} color="#64748B" />
                        </TouchableOpacity>
                      </View>

                      <ScrollView
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="on-drag"
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ paddingBottom: 8 }}
                      >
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
                            returnKeyType="done"
                          />
                        </View>

                        <View style={[styles.editLimitInputBox, { marginBottom: 12 }]}>
                          <Text style={styles.editLimitCurrency}>RM</Text>
                          <TextInput
                            style={styles.editLimitInput}
                            placeholder="0.00"
                            placeholderTextColor="#94A3B8"
                            keyboardType="decimal-pad"
                            inputAccessoryViewID={getNumericAccessoryId('cc-home-detail-num')}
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
                            returnKeyType="done"
                          />
                        </View>

                        <TouchableOpacity
                          style={styles.editLimitSaveBtn}
                          onPress={() => {
                            Keyboard.dismiss();
                            handleSaveEditTx();
                          }}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.editLimitSaveText}>{t('save_changes')}</Text>
                        </TouchableOpacity>
                      </ScrollView>
                    </View>
                  </KeyboardAvoidingView>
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
                          color="#DC2626"
                          style={{ marginRight: 10 }}
                        />
                        <Text style={[styles.floatingMenuText, { color: '#DC2626' }]}>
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
                        color="#DC2626"
                        style={{ marginRight: 10 }}
                      />
                      <Text style={[styles.floatingMenuText, { color: '#DC2626' }]}>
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
                    {formatRM(selectedExpenseDetail?.amount)}
                  </Text>

                  {selectedExpenseDetail?.limit && (
                    <View style={styles.limitBadgeRow}>
                      <Text style={styles.limitBadgeText}>
                        Monthly Limit: {formatRM(selectedExpenseDetail.limit)} (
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
                        {selectedExpenseDetail?.type === 'income' ? '+' : '-'}
                        {formatRM(selectedExpenseDetail?.amount)}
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
              <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}
                style={styles.editLimitBackdrop}
              >
                <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />
                <View style={[styles.editLimitCard, { maxHeight: '85%' }]}>
                  <View style={styles.editLimitHeader}>
                    <Text style={styles.editLimitTitle}>Set Monthly Limit</Text>
                    <TouchableOpacity
                      onPress={() => {
                        Keyboard.dismiss();
                        setIsEditLimitModalOpen(false);
                      }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="close" size={22} color="#64748B" />
                    </TouchableOpacity>
                  </View>

                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                    showsVerticalScrollIndicator={false}
                  >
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
                        inputAccessoryViewID={getNumericAccessoryId('cc-home-detail-num')}
                        value={newLimitValue}
                        onChangeText={setNewLimitValue}
                        autoFocus
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.editLimitSaveBtn}
                      onPress={() => {
                        Keyboard.dismiss();
                        handleSaveLimit();
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.editLimitSaveText}>Save Limit</Text>
                    </TouchableOpacity>
                  </ScrollView>
                </View>
              </KeyboardAvoidingView>
            )}
          </SafeAreaView>
          <NumericKeyboardAccessory nativeID="cc-home-detail-num" />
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
    paddingBottom: 156,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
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
    marginBottom: 12,
    borderWidth: 0,
  },
  heroGlassGradient: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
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
    fontWeight: '700',
    color: '#8552FF',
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
    fontSize: 44,
    fontWeight: '700',
    color: '#0D0E15',
    letterSpacing: -1,
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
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
    fontVariant: ['tabular-nums'],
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
    minWidth: 0,
  },
  dailyLimitTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666666',
    marginBottom: 3,
  },
  dailyLimitHeroRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
  },
  dailyLimitAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0D0E15',
    fontVariant: ['tabular-nums'],
  },
  dailyLimitSub: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666666',
  },
  dailyLimitRatioPill: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  dailyLimitRatioText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dailyLimitRatioCaption: {
    fontSize: 10,
    fontWeight: '600',
    color: '#666666',
    marginTop: 2,
  },
  debtInlineRow: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.05)',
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
    color: '#8552FF',
    fontVariant: ['tabular-nums'],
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
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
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
    color: '#666666',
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
    marginTop: 4,
    marginBottom: 10,
  },
  sectionHeaderText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0D0E15',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0D0E15',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionActionLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#8552FF',
  },
  inlineAddText: {
    color: '#8552FF',
    fontWeight: '700',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 0,
    padding: 16,
    marginBottom: 16,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    marginRight: 12,
  },
  itemTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  emojiBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  emojiIcon: {
    fontSize: 19,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0D0E15',
    flexShrink: 1,
  },
  itemMetaSub: {
    fontSize: 12,
    color: '#666666',
    marginTop: 2,
    flexShrink: 1,
  },
  autoLoggedBadge: {
    fontSize: 11,
    color: '#8552FF',
    fontWeight: '600',
    marginTop: 2,
  },
  itemAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    flexShrink: 0,
    marginLeft: 8,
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
    backgroundColor: '#8552FF',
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
    minWidth: 0,
  },
  totalText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0D0E15',
    marginBottom: 8,
  },
  legendEmptyText: {
    fontSize: 13,
    color: '#666666',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 10,
    marginBottom: 2,
  },
  legendRowSelected: {
    backgroundColor: '#F4EDFF',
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
    minWidth: 0,
  },
  legendTextSelected: {
    color: '#8552FF',
    fontWeight: '700',
  },
  chartHintText: {
    fontSize: 12,
    color: '#666666',
    fontWeight: '500',
    marginTop: 10,
    textAlign: 'center',
  },
  selectedSlicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F4EDFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 10,
    gap: 8,
  },
  selectedSliceText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#8552FF',
    fontVariant: ['tabular-nums'],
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
    backgroundColor: '#8552FF',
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
    bottom: Platform.OS === 'ios' ? 98 : 90,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#8552FF',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 101,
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
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 0,
  },
  actionIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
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
    color: '#8552FF',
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
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 0,
  },
  logCancelText: {
    color: '#8552FF',
    fontSize: 15,
    fontWeight: '700',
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
    backgroundColor: '#F4EDFF',
    borderWidth: 0,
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
    borderWidth: 0,
  },
  logSegmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666666',
  },
  logSegmentTextExpense: {
    color: '#DC2626',
  },
  logSegmentTextIncome: {
    color: '#047857',
  },
  logSegmentTextInactive: {
    opacity: 0.72,
  },
  logSegmentTextActive: {
    fontWeight: '700',
    opacity: 1,
  },
  logAmountSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  logAmountCurrencyLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#666666',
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
    fontWeight: '700',
    color: '#8552FF',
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
    backgroundColor: '#8552FF',
    borderColor: '#8552FF',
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
    color: '#8552FF',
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
    backgroundColor: '#8552FF',
  },
  logAddButtonDisabled: {
    backgroundColor: '#F1F5F9',
  },
  logAddButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  logAddButtonTextActive: {
    color: '#FFFFFF',
  },
  logAddButtonTextDisabled: {
    color: '#666666',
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
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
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
    borderWidth: 0,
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
    color: '#DC2626',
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
    borderWidth: 0,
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
    borderWidth: 0,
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
    backgroundColor: '#8552FF',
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
    color: '#8552FF',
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
    borderWidth: 0,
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
    color: '#666666',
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
    borderWidth: 0,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  txAddPhotoText: {
    fontSize: 12,
    color: '#666666',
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
    color: '#DC2626',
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
