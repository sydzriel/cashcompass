import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import ImpulseCalculatorModal from '../../components/ImpulseCalculatorModal';
import {
  defaultExpenseCategories,
  defaultIncomeCategories,
  formatDateParts,
  MONTH_NAMES_FULL,
  MONTH_NAMES_SHORT,
  moreExpenseCategories,
  parseItemDate,
  useApp,
} from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';

const PAYMENT_METHODS = ['eWallet', 'Card', 'Cash', 'Bank'];

export default function TransactionsScreen() {
  const { language, t } = useLanguage();
  const isBM = language === 'BM';
  const { mode } = useLocalSearchParams();
  const {
    isHydrated,
    allTransactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    totalIncome,
    totalExpenses,
    debts,
    othersOweTotal,
    youOweTotal,
    // Wow 3: Impulse items
    impulseItems,
    addImpulseItem,
    markImpulseResisted,
    convertImpulseToExpense,
    totalResistedSavings,
  } = useApp();

  const [activeTab, setActiveTab] = useState(
    mode === 'chill-lock' || mode === 'chill' ? 'chill' : 'list'
  );
  const [prevMode, setPrevMode] = useState(mode);

  if (mode !== prevMode) {
    setPrevMode(mode);
    if (mode === 'chill-lock' || mode === 'chill') {
      setActiveTab('chill');
    }
  }

  const now = useMemo(() => new Date(), []);
  const currentDateParts = formatDateParts(now);

  // Calendar State
  const [calendarYear, setCalendarYear] = useState(now.getFullYear());
  const [calendarMonthIndex, setCalendarMonthIndex] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState(now.getDate());

  // Search & Filter State (List View)
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'expense' | 'income' | 'recurring'
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Modals visibility
  const [isFabMenuOpen, setIsFabMenuOpen] = useState(false);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);
  const [isImpulseModalOpen, setIsImpulseModalOpen] = useState(false);
  const [scanFromLogModal, setScanFromLogModal] = useState(false);
  const [presetLogDateObj, setPresetLogDateObj] = useState(null);

  // Detail & Edit Modal State
  const [selectedTx, setSelectedTx] = useState(null);
  const [isEditingTx, setIsEditingTx] = useState(false);
  const [editTxTitle, setEditTxTitle] = useState('');
  const [editTxAmount, setEditTxAmount] = useState('');
  const [editTxNotes, setEditTxNotes] = useState('');
  const [editTxPaymentMethod, setEditTxPaymentMethod] = useState('eWallet');

  // Manual Log Form State
  const [transactionType, setTransactionType] = useState('expense');
  const [amount, setAmount] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(defaultExpenseCategories[0]);
  const [transactionName, setTransactionName] = useState('');
  const [transactionNotes, setTransactionNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('eWallet');
  const [isRecurring, setIsRecurring] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');

  const paymentLabel = (method) => {
    if (method === 'Cash') return t('payment_cash');
    if (method === 'Card') return t('payment_card');
    if (method === 'Bank') return t('payment_bank');
    return t('payment_ewallet');
  };

  // Distinct categories present in transactions
  const availableCategories = useMemo(() => {
    const set = new Set();
    allTransactions.forEach((tx) => {
      if (tx.category) set.add(tx.category);
    });
    return ['All', ...Array.from(set)];
  }, [allTransactions]);

  // Filtered Transactions for List View
  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTransactions.filter((tx) => {
      if (typeFilter === 'income' && tx.type !== 'income') return false;
      if (typeFilter === 'expense' && tx.type !== 'expense') return false;
      if (typeFilter === 'recurring' && !tx.isRecurring) return false;
      if (categoryFilter !== 'All' && tx.category !== categoryFilter) return false;

      if (q) {
        const hay = `${tx.title || ''} ${tx.category || ''} ${tx.notes || ''} ${tx.paymentMethod || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allTransactions, searchQuery, typeFilter, categoryFilter]);

  // Group transactions by date for List View
  const groupedTransactions = useMemo(() => {
    const map = {};
    const todayDateStr = currentDateParts.date;
    filteredTransactions.forEach((tx) => {
      const dateKey = tx.date === todayDateStr ? t('today_label') : tx.date || 'Earlier';
      if (!map[dateKey]) {
        map[dateKey] = [];
      }
      map[dateKey].push(tx);
    });
    return map;
  }, [filteredTransactions, currentDateParts.date, t]);

  // Calendar grid computation
  const daysInViewedMonth = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  const firstWeekdayOffset = new Date(calendarYear, calendarMonthIndex, 1).getDay();
  const paddingDays = Array.from({ length: firstWeekdayOffset }, () => null);
  const daysInMonthArray = Array.from({ length: daysInViewedMonth }, (_, i) => i + 1);

  const monthTransactions = useMemo(() => {
    return allTransactions.filter((tx) => {
      const d = parseItemDate(tx);
      return d.getFullYear() === calendarYear && d.getMonth() === calendarMonthIndex;
    });
  }, [allTransactions, calendarYear, calendarMonthIndex]);

  const daysWithTransactions = useMemo(() => {
    const set = new Set();
    monthTransactions.forEach((tx) => {
      const d = parseItemDate(tx);
      set.add(d.getDate());
    });
    return set;
  }, [monthTransactions]);

  const selectedDayTransactions = useMemo(() => {
    return monthTransactions.filter((tx) => parseItemDate(tx).getDate() === selectedDay);
  }, [monthTransactions, selectedDay]);

  const selectedDayIncome = useMemo(
    () =>
      selectedDayTransactions
        .filter((tx) => tx.type === 'income')
        .reduce((sum, item) => sum + item.amount, 0),
    [selectedDayTransactions]
  );

  const selectedDayExpense = useMemo(
    () =>
      selectedDayTransactions
        .filter((tx) => tx.type === 'expense')
        .reduce((sum, item) => sum + item.amount, 0),
    [selectedDayTransactions]
  );

  const handlePrevMonth = () => {
    setSelectedDay(1);
    if (calendarMonthIndex === 0) {
      setCalendarMonthIndex(11);
      setCalendarYear((y) => y - 1);
    } else {
      setCalendarMonthIndex((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    setSelectedDay(1);
    if (calendarMonthIndex === 11) {
      setCalendarMonthIndex(0);
      setCalendarYear((y) => y + 1);
    } else {
      setCalendarMonthIndex((m) => m + 1);
    }
  };

  const alertMessage = (title, message) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  // Open Log Modal
  const handleOpenManualLog = (presetDay = null) => {
    const wasMenuOpen = isFabMenuOpen;
    setIsFabMenuOpen(false);
    if (presetDay) {
      setSelectedDay(presetDay);
      setPresetLogDateObj(new Date(calendarYear, calendarMonthIndex, presetDay, now.getHours(), now.getMinutes()));
    } else if (activeTab === 'calendar') {
      setPresetLogDateObj(new Date(calendarYear, calendarMonthIndex, selectedDay, now.getHours(), now.getMinutes()));
    } else {
      setPresetLogDateObj(null);
    }

    setTransactionType('expense');
    setAmount('');
    setSelectedCategory(defaultExpenseCategories[0]);
    setTransactionName('');
    setTransactionNotes('');
    setPaymentMethod('eWallet');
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

  // Save Scanned Receipt -> Auto-fills Log form & reopens it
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

  const handleScanFromInsideLog = () => {
    setIsLogModalOpen(false);
    setScanFromLogModal(true);
    setTimeout(() => setIsReceiptScannerOpen(true), 300);
  };

  // Save Impulse Item
  const handleStartImpulseLock = (impulseData) => {
    addImpulseItem(impulseData);
    setActiveTab('chill');
    alertMessage(
      isBM ? 'Kunci Chill 48-Jam Diaktifkan! ⏳' : '48-Hour Chill Lock Activated! ⏳',
      isBM
        ? `"${impulseData.title}" (RM${impulseData.price}) sedang bertenang selama 48 jam.`
        : `"${impulseData.title}" (RM${impulseData.price}) is now chilling for 48 hours.`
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
      dateObj: presetLogDateObj || new Date(),
    });

    setIsLogModalOpen(false);
  };

  // Open Transaction Detail
  const handleOpenTxDetail = (tx) => {
    setSelectedTx(tx);
    setIsEditingTx(false);
  };

  const handleOpenEditTx = () => {
    if (!selectedTx) return;
    setEditTxTitle(selectedTx.title || '');
    setEditTxAmount(String(selectedTx.amount));
    setEditTxNotes(selectedTx.notes || '');
    setEditTxPaymentMethod(selectedTx.paymentMethod || 'eWallet');
    setIsEditingTx(true);
  };

  const handleSaveEditTx = () => {
    if (!selectedTx) return;
    const parsed = parseFloat(editTxAmount);
    if (isNaN(parsed) || parsed <= 0) {
      alertMessage(
        isBM ? 'Jumlah Tidak Sah' : 'Invalid Amount',
        isBM ? 'Sila masukkan jumlah yang sah.' : 'Please enter a valid amount.'
      );
      return;
    }

    const updatedTitle = editTxTitle.trim() || selectedTx.title;
    const updatedNotes = editTxNotes.trim();
    const sourceType =
      selectedTx.sourceType ||
      (selectedTx.type === 'income'
        ? 'income'
        : selectedTx.isRecurring
          ? 'recurring'
          : 'expense');

    updateTransaction(selectedTx.id, sourceType, {
      title: updatedTitle,
      amount: parsed,
      notes: updatedNotes,
      paymentMethod: editTxPaymentMethod,
    });

    setSelectedTx((prev) =>
      prev
        ? {
            ...prev,
            title: updatedTitle,
            amount: parsed,
            notes: updatedNotes,
            paymentMethod: editTxPaymentMethod,
          }
        : null
    );
    setIsEditingTx(false);
  };

  const handleDeleteSelectedTx = () => {
    if (!selectedTx) return;
    const sourceType =
      selectedTx.sourceType ||
      (selectedTx.type === 'income'
        ? 'income'
        : selectedTx.isRecurring
          ? 'recurring'
          : 'expense');

    const doDelete = () => {
      deleteTransaction(selectedTx.id, sourceType);
      setSelectedTx(null);
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Delete "${selectedTx.title}" (RM${selectedTx.amount})?`)) {
        doDelete();
      }
    } else {
      Alert.alert(
        isBM ? 'Padam Transaksi' : 'Delete Transaction',
        isBM
          ? `Adakah anda pasti mahu memadam "${selectedTx.title}" (RM${selectedTx.amount})?`
          : `Are you sure you want to remove "${selectedTx.title}" (RM${selectedTx.amount})?`,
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

  const activeChillCount = impulseItems.filter((it) => it.status === 'active').length;
  const activeDebtCount = debts.filter((d) => !d.isSettled).length;
  const logModalDateParts = formatDateParts(presetLogDateObj || now);

  const renderTransactionCard = (tx) => {
    const isIncome = tx.type === 'income';
    return (
      <TouchableOpacity
        key={tx.id}
        style={styles.card}
        activeOpacity={0.7}
        onPress={() => handleOpenTxDetail(tx)}
      >
        <View style={styles.itemLeft}>
          <Text style={styles.emojiIcon}>{tx.emoji || '💸'}</Text>
          <View style={styles.txTextCol}>
            <View style={styles.txTitleRow}>
              <Text style={styles.itemTitle} numberOfLines={1}>
                {tx.title}
              </Text>
              {tx.isRecurring && (
                <View style={styles.txTagBadge}>
                  <Text style={styles.txTagBadgeText}>🔄</Text>
                </View>
              )}
              {tx.isAutoLogged && (
                <View style={styles.txTagBadge}>
                  <Text style={styles.txTagBadgeText}>⚡</Text>
                </View>
              )}
            </View>
            <Text style={styles.itemSubtitle} numberOfLines={1}>
              {tx.subtitle ? `${tx.subtitle} • ` : ''}
              {tx.time || currentDateParts.time}
              {tx.paymentMethod ? ` • ${paymentLabel(tx.paymentMethod)}` : ''}
            </Text>
            {!!tx.notes && (
              <Text style={styles.txNoteText} numberOfLines={1}>
                {tx.notes}
              </Text>
            )}
          </View>
        </View>
        <View style={styles.txAmountCol}>
          <Text style={isIncome ? styles.positiveAmount : styles.negativeAmount}>
            {isIncome
              ? `+RM${Number(tx.amount).toFixed(2)}`
              : `-RM${Number(tx.amount).toFixed(2)}`}
          </Text>
          <Ionicons name="chevron-forward" size={14} color="#CBD5E1" style={{ marginTop: 2 }} />
        </View>
      </TouchableOpacity>
    );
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
            {/* Top Header Controls */}
            <View style={styles.headerRow}>
              <View style={styles.pillButton}>
                <Text style={styles.pillButtonText}>{t('personal_wallet')}</Text>
              </View>

              <TouchableOpacity
                style={styles.dateFilterButton}
                activeOpacity={0.8}
                onPress={() => router.push('/profile')}
              >
                <Text style={styles.dateFilterText}>
                  {MONTH_NAMES_SHORT[now.getMonth()]} {now.getFullYear()}
                </Text>
                <Ionicons
                  name="settings-outline"
                  size={16}
                  color="#0D0E15"
                  style={{ marginLeft: 6 }}
                />
              </TouchableOpacity>
            </View>

            {/* Segmented Switcher: List | Calendar | Chill Lock */}
            <View style={styles.segmentedContainer}>
              <TouchableOpacity
                style={[
                  styles.segmentButton,
                  activeTab === 'list' && styles.activeSegment,
                ]}
                onPress={() => setActiveTab('list')}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    activeTab === 'list' && styles.activeSegmentText,
                  ]}
                  numberOfLines={1}
                >
                  {t('tab_list')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.segmentButton,
                  activeTab === 'calendar' && styles.activeSegment,
                ]}
                onPress={() => setActiveTab('calendar')}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    activeTab === 'calendar' && styles.activeSegmentText,
                  ]}
                  numberOfLines={1}
                >
                  {t('tab_calendar')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.segmentButton,
                  activeTab === 'chill' && styles.activeSegment,
                ]}
                onPress={() => setActiveTab('chill')}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text
                    style={[
                      styles.segmentText,
                      activeTab === 'chill' && styles.activeSegmentText,
                    ]}
                    numberOfLines={1}
                  >
                    {t('tab_chill_lock')}
                  </Text>
                  {activeChillCount > 0 && (
                    <View style={styles.tabBadge}>
                      <Text style={styles.tabBadgeText}>{activeChillCount}</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            </View>

            {/* Income & Expenses Summary Cards */}
            <View style={styles.summaryRow}>
              <View style={styles.summaryBox}>
                <Text style={styles.summaryLabel}>{t('my_income')}</Text>
                <Text style={styles.incomeAmount} numberOfLines={1} adjustsFontSizeToFit>
                  RM{totalIncome.toFixed(2)}
                </Text>
              </View>
              <View style={styles.summaryBox}>
                <Text style={styles.summaryLabel}>{t('my_expenses')}</Text>
                <Text style={styles.expenseAmount} numberOfLines={1} adjustsFontSizeToFit>
                  -RM{totalExpenses.toFixed(2)}
                </Text>
              </View>
            </View>

            {/* ----------------- TAB 1: LIST VIEW ----------------- */}
            {activeTab === 'list' && (
              <View>
                {/* Search Bar */}
                <View style={styles.searchCard}>
                  <Ionicons name="search-outline" size={18} color="#94A3B8" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder={t('search_placeholder')}
                    placeholderTextColor="#94A3B8"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                  {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
                      <Ionicons name="close-circle" size={18} color="#94A3B8" />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Type & Category Filter Pills */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterPillsRow}
                >
                  {[
                    { id: 'all', label: t('filter_all') },
                    { id: 'expense', label: t('filter_expense') },
                    { id: 'income', label: t('filter_income') },
                    { id: 'recurring', label: t('filter_recurring') },
                  ].map((f) => {
                    const active = typeFilter === f.id;
                    return (
                      <TouchableOpacity
                        key={f.id}
                        style={[styles.filterChip, active && styles.filterChipActive]}
                        onPress={() => setTypeFilter(f.id)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            active && styles.filterChipTextActive,
                          ]}
                        >
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  {availableCategories
                    .filter((cat) => cat !== 'All')
                    .map((cat) => {
                      const active = categoryFilter === cat;
                      return (
                        <TouchableOpacity
                          key={`cat-${cat}`}
                          style={[styles.filterChip, active && styles.filterChipActive]}
                          onPress={() =>
                            setCategoryFilter(active ? 'All' : cat)
                          }
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              active && styles.filterChipTextActive,
                            ]}
                          >
                            {cat}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                </ScrollView>

                {/* Compact Who Owes Who Integration Bar */}
                <TouchableOpacity
                  style={styles.sharedBalanceCard}
                  activeOpacity={0.8}
                  onPress={() => router.push('/who-owes-who')}
                >
                  <View style={styles.sharedLeft}>
                    <View style={styles.sharedIconBox}>
                      <Text style={{ fontSize: 18 }}>👥</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sharedTitle} numberOfLines={1}>
                        {t('quick_who_owes_who')}
                      </Text>
                      <Text style={styles.sharedSub} numberOfLines={1}>
                        {activeDebtCount > 0
                          ? `${t('net_owed_to_you')}: RM${othersOweTotal.toFixed(0)} • ${t('net_you_owe')}: RM${youOweTotal.toFixed(0)}`
                          : t('who_owes_who_subtitle')}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.sharedActionPill}>
                    <Text style={styles.sharedActionText}>{t('open_who_owes_who')} ›</Text>
                  </View>
                </TouchableOpacity>

                {Object.keys(groupedTransactions).length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyCardText}>
                      {allTransactions.length === 0
                        ? t('no_transactions_recorded')
                        : t('no_matching_transactions')}
                    </Text>
                    {allTransactions.length === 0 ? (
                      <TouchableOpacity
                        style={styles.addEmptyBtn}
                        onPress={() => handleOpenManualLog()}
                      >
                        <Text style={styles.addEmptyBtnText}>{t('add_transaction_btn')}</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={styles.addEmptyBtn}
                        onPress={() => {
                          setSearchQuery('');
                          setTypeFilter('all');
                          setCategoryFilter('All');
                        }}
                      >
                        <Text style={styles.addEmptyBtnText}>{t('filter_all')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  Object.keys(groupedTransactions).map((dateKey) => (
                    <View key={dateKey}>
                      <Text style={styles.sectionTitle}>{dateKey}</Text>
                      {groupedTransactions[dateKey].map(renderTransactionCard)}
                    </View>
                  ))
                )}
              </View>
            )}

            {/* ----------------- TAB 2: CALENDAR VIEW ----------------- */}
            {activeTab === 'calendar' && (
              <View>
                <View style={styles.calendarCard}>
                  <View style={styles.calendarHeader}>
                    <TouchableOpacity
                      onPress={handlePrevMonth}
                      activeOpacity={0.7}
                      hitSlop={10}
                    >
                      <Ionicons name="chevron-back" size={20} color="#0D0E15" />
                    </TouchableOpacity>
                    <Text style={styles.calendarTitle}>
                      {MONTH_NAMES_FULL[calendarMonthIndex]} {calendarYear}
                    </Text>
                    <TouchableOpacity
                      onPress={handleNextMonth}
                      activeOpacity={0.7}
                      hitSlop={10}
                    >
                      <Ionicons name="chevron-forward" size={20} color="#0D0E15" />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.weekdaysRow}>
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, idx) => (
                      <Text key={idx} style={styles.weekdayText}>
                        {day}
                      </Text>
                    ))}
                  </View>

                  <View style={styles.daysGrid}>
                    {paddingDays.map((_, i) => (
                      <View key={`pad-${i}`} style={styles.dayCell} />
                    ))}

                    {daysInMonthArray.map((day) => {
                      const isSelected = day === selectedDay;
                      const hasTx = daysWithTransactions.has(day);

                      return (
                        <TouchableOpacity
                          key={`day-${day}`}
                          style={styles.dayCell}
                          onPress={() => setSelectedDay(day)}
                          activeOpacity={0.7}
                        >
                          <View
                            style={[
                              styles.dayPill,
                              isSelected && styles.dayPillSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayText,
                                isSelected && styles.dayTextSelected,
                              ]}
                            >
                              {day}
                            </Text>
                          </View>
                          {hasTx && (
                            <View
                              style={[
                                styles.txDot,
                                isSelected && { backgroundColor: '#9264ff' },
                              ]}
                            />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.dayHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    {selectedDay} {MONTH_NAMES_SHORT[calendarMonthIndex]} {calendarYear}
                  </Text>
                  <Text style={styles.dayTotalText}>
                    {selectedDayExpense > 0 && (
                      <Text style={{ color: '#EF4444' }}>
                        -RM{selectedDayExpense.toFixed(2)}{' '}
                      </Text>
                    )}
                    {selectedDayIncome > 0 && (
                      <Text style={{ color: '#10B981' }}>
                        +RM{selectedDayIncome.toFixed(2)}
                      </Text>
                    )}
                  </Text>
                </View>

                {selectedDayTransactions.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyCardText}>
                      {t('no_transactions_today')} ({selectedDay}{' '}
                      {MONTH_NAMES_SHORT[calendarMonthIndex]})
                    </Text>
                    <TouchableOpacity
                      style={styles.addEmptyBtn}
                      onPress={() => handleOpenManualLog(selectedDay)}
                    >
                      <Text style={styles.addEmptyBtnText}>{t('log_for_day')}</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  selectedDayTransactions.map(renderTransactionCard)
                )}
              </View>
            )}

            {/* ----------------- TAB 3: 48-HOUR CHILL LOCK ----------------- */}
            {activeTab === 'chill' && (
              <View>
                <View style={styles.shieldCard}>
                  <View style={styles.shieldIconBox}>
                    <Text style={{ fontSize: 26 }}>🛡️</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.shieldTitle}>{t('chill_shield_title')}</Text>
                    <Text style={styles.shieldBigAmount}>
                      +RM{totalResistedSavings.toFixed(2)} {t('chill_saved_suffix')}
                    </Text>
                    <Text style={styles.shieldDesc}>{t('chill_shield_desc')}</Text>
                  </View>
                </View>

                <View style={styles.chillHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    {t('chilling_items')} ({impulseItems.length})
                  </Text>
                  <TouchableOpacity
                    style={styles.addChillSmallBtn}
                    onPress={() => setIsImpulseModalOpen(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.addChillSmallText}>{t('new_chill_lock')}</Text>
                  </TouchableOpacity>
                </View>

                {impulseItems.map((item) => {
                  const isChilling = item.status === 'active';
                  const isResisted = item.status === 'resisted';
                  const isBought = item.status === 'bought';

                  const progressPercent = Math.min(
                    100,
                    Math.round(((item.totalHours - item.hoursRemaining) / item.totalHours) * 100)
                  );

                  return (
                    <View key={item.id} style={styles.chillCard}>
                      <View style={styles.chillCardTop}>
                        <View style={styles.chillLeftRow}>
                          <Text style={styles.chillEmoji}>{item.emoji || '🛍️'}</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.chillTitle}>{item.title}</Text>
                            <Text style={styles.chillReason}>&ldquo;{item.reason}&rdquo;</Text>
                          </View>
                        </View>
                        <Text style={styles.chillPrice}>RM{item.price.toFixed(2)}</Text>
                      </View>

                      <View style={styles.ratioRow}>
                        <View style={styles.budgetRatioBadge}>
                          <Text style={styles.budgetRatioText}>
                            = {item.dailyBudgetRatio} {t('days_of_daily_budget')}
                          </Text>
                        </View>

                        {isChilling && (
                          <View style={styles.statusBadgeChilling}>
                            <Text style={styles.statusBadgeTextChilling}>
                              ⏳ {item.hoursRemaining}{t('hours_remaining')}
                            </Text>
                          </View>
                        )}

                        {isResisted && (
                          <View style={styles.statusBadgeResisted}>
                            <Text style={styles.statusBadgeTextResisted}>
                              🛡️ {t('resisted_saved')}
                            </Text>
                          </View>
                        )}

                        {isBought && (
                          <View style={styles.statusBadgeBought}>
                            <Text style={styles.statusBadgeTextBought}>
                              🛍️ {t('bought_label')}
                            </Text>
                          </View>
                        )}
                      </View>

                      {isChilling && (
                        <View style={styles.chillProgressContainer}>
                          <View style={styles.chillProgressBg}>
                            <View
                              style={[
                                styles.chillProgressFill,
                                { width: `${progressPercent}%` },
                              ]}
                            />
                          </View>
                          <Text style={styles.chillProgressLabel}>
                            {progressPercent}% {t('cooldown_elapsed')} ({item.hoursRemaining}{' '}
                            {t('hours_left')})
                          </Text>
                        </View>
                      )}

                      {isChilling && (
                        <View style={styles.chillActionsRow}>
                          <TouchableOpacity
                            style={styles.resistActionBtn}
                            onPress={() => markImpulseResisted(item.id)}
                            activeOpacity={0.8}
                          >
                            <Ionicons
                              name="shield-checkmark"
                              size={16}
                              color="#16A34A"
                              style={{ marginRight: 6 }}
                            />
                            <Text style={styles.resistActionText}>
                              {t('i_resisted')} (+RM{item.price})
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.buyActionBtn}
                            onPress={() => convertImpulseToExpense(item.id)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.buyActionText}>{t('still_want_it')}</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )}

        {/* Floating Action Button (FAB) */}
        <TouchableOpacity
          style={styles.fab}
          activeOpacity={0.85}
          onPress={() => setIsFabMenuOpen(true)}
        >
          <Ionicons name="add" size={32} color="#FFFFFF" />
        </TouchableOpacity>

        {/* FAB Action Picker */}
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

              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => handleOpenManualLog()}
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

              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => {
                  setIsFabMenuOpen(false);
                  setTimeout(() => setIsReceiptScannerOpen(true), 250);
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#F4EDFF' }]}>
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

              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => {
                  setIsFabMenuOpen(false);
                  setTimeout(() => setIsImpulseModalOpen(true), 250);
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#FEF3C7' }]}>
                  <Text style={{ fontSize: 22 }}>⏳</Text>
                </View>
                <View style={styles.actionTextBox}>
                  <View style={styles.wowBadgeRow}>
                    <Text style={styles.actionTitle}>{t('chill_calc_title')}</Text>
                    <View style={[styles.wowBadge, { backgroundColor: '#FEF3C7' }]}>
                      <Text style={[styles.wowBadgeText, { color: '#D97706' }]}>
                        IMPULSE RULE
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.actionDesc}>{t('chill_calc_desc')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>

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

        {/* TRANSACTION DETAIL & EDIT MODAL */}
        <Modal
          visible={!!selectedTx}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => {
            if (isEditingTx) {
              setIsEditingTx(false);
            } else {
              setSelectedTx(null);
            }
          }}
        >
          <SafeAreaView style={styles.detailSafeArea}>
            {selectedTx && (
              <View style={{ flex: 1, width: '100%' }}>
                <View style={styles.txDetailHeader}>
                  <TouchableOpacity
                    style={styles.detailCircleBtn}
                    onPress={() => setSelectedTx(null)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="chevron-back" size={22} color="#0D0E15" />
                  </TouchableOpacity>

                  <Text style={styles.txDetailHeaderTitle}>
                    {selectedTx.type === 'income'
                      ? t('income_label_short')
                      : t('expense_label')}
                  </Text>

                  <TouchableOpacity
                    style={styles.txDetailEditPill}
                    onPress={handleOpenEditTx}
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
                      {selectedTx.emoji || '💸'}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.txDetailHeroAmount,
                      {
                        color:
                          selectedTx.type === 'income' ? '#10B981' : '#EF4444',
                      },
                    ]}
                  >
                    {selectedTx.type === 'income' ? '+' : '-'}RM
                    {Number(selectedTx.amount).toFixed(2)}
                  </Text>

                  <Text style={styles.txDetailHeroCategory}>
                    {selectedTx.title}
                  </Text>

                  <Text style={styles.txDetailSectionHeading}>{t('details')}</Text>

                  <View style={styles.txDetailCard}>
                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('category_label')}</Text>
                      <View style={styles.txDetailRowRight}>
                        <Text style={{ fontSize: 16, marginRight: 6 }}>
                          {selectedTx.emoji || '💸'}
                        </Text>
                        <Text style={styles.txDetailRowValue}>
                          {selectedTx.category || selectedTx.title}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.txDetailRowDivider} />

                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('date_label')}</Text>
                      <Text style={styles.txDetailRowValue}>
                        {selectedTx.fullDate || selectedTx.date}
                      </Text>
                    </View>
                    <View style={styles.txDetailRowDivider} />

                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('time_label')}</Text>
                      <Text style={styles.txDetailRowValue}>
                        {selectedTx.time || currentDateParts.time}
                      </Text>
                    </View>
                    <View style={styles.txDetailRowDivider} />

                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('payment_method_label')}</Text>
                      <Text style={styles.txDetailRowValue}>
                        {paymentLabel(selectedTx.paymentMethod || 'eWallet')}
                      </Text>
                    </View>
                    <View style={styles.txDetailRowDivider} />

                    {!!selectedTx.notes && (
                      <>
                        <View style={styles.txDetailRow}>
                          <Text style={styles.txDetailRowLabel}>{t('notes_label')}</Text>
                          <Text
                            style={[styles.txDetailRowValue, { maxWidth: '62%', textAlign: 'right' }]}
                            numberOfLines={2}
                          >
                            {selectedTx.notes}
                          </Text>
                        </View>
                        <View style={styles.txDetailRowDivider} />
                      </>
                    )}

                    <View style={styles.txDetailRow}>
                      <Text style={styles.txDetailRowLabel}>{t('logged_by_label')}</Text>
                      <Text style={styles.txDetailRowValue}>
                        {selectedTx.bankSource
                          ? `${selectedTx.bankSource} (Auto)`
                          : 'CashCompass'}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.txDeleteBtn}
                    activeOpacity={0.8}
                    onPress={handleDeleteSelectedTx}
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

                      <View style={styles.editLimitInputBox}>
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

                      <View style={styles.editLimitInputBox}>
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

                      <View style={[styles.paymentPillsRow, { justifyContent: 'flex-start', marginBottom: 18 }]}>
                        {PAYMENT_METHODS.map((pm) => {
                          const active = editTxPaymentMethod === pm;
                          return (
                            <TouchableOpacity
                              key={pm}
                              style={[styles.paymentPill, active && styles.paymentPillActive]}
                              onPress={() => setEditTxPaymentMethod(pm)}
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
            )}
          </SafeAreaView>
        </Modal>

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

                <Text style={styles.logCategoryHeader}>{t('category_label')}</Text>

                <View style={styles.logCategoryGrid}>
                  {activeCategoryList.map((cat) => {
                    const isSelected = !isCustomCategory && selectedCategory?.name === cat.name;

                    return (
                      <TouchableOpacity
                        key={cat.id || cat.name}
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
                            style={[styles.paymentPill, active && styles.paymentPillActive]}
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
                        trackColor={{ false: '#E2E8F0', true: '#9264ff' }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  )}
                </View>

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
    marginBottom: 16,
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
  segmentedContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 24,
    padding: 3,
    marginBottom: 16,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
  },
  activeSegment: {
    backgroundColor: '#FFFFFF',
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666666',
  },
  activeSegmentText: {
    color: '#0D0E15',
    fontWeight: '700',
  },
  tabBadge: {
    backgroundColor: '#9264ff',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
    marginLeft: 4,
  },
  tabBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#666666',
    marginBottom: 4,
  },
  incomeAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: '#10B981',
  },
  expenseAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: '#EF4444',
  },
  searchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    height: 44,
    marginBottom: 12,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0D0E15',
    marginLeft: 8,
  },
  filterPillsRow: {
    gap: 8,
    paddingBottom: 12,
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 27,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  filterChipActive: {
    backgroundColor: '#9264ff',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666666',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  sharedBalanceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  sharedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  sharedIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F4EDFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  sharedTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0D0E15',
  },
  sharedSub: {
    fontSize: 12,
    color: '#666666',
    marginTop: 1,
  },
  sharedActionPill: {
    backgroundColor: '#F4EDFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 27,
  },
  sharedActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9264ff',
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#0D0E15',
    marginBottom: 16,
    marginTop: 6,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  txTextCol: {
    flex: 1,
  },
  txTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txTagBadge: {
    backgroundColor: '#F4EDFF',
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  txTagBadgeText: {
    fontSize: 10,
  },
  emojiIcon: {
    fontSize: 22,
    marginRight: 12,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0D0E15',
    flexShrink: 1,
  },
  itemSubtitle: {
    fontSize: 13,
    fontWeight: '400',
    color: '#666666',
    marginTop: 2,
  },
  txNoteText: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  txAmountCol: {
    alignItems: 'flex-end',
  },
  positiveAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#10B981',
  },
  negativeAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#EF4444',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 0,
    borderColor: 'rgba(0,0,0,0.04)',
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyCardText: {
    fontSize: 14,
    color: '#666666',
    marginBottom: 12,
    textAlign: 'center',
  },
  addEmptyBtn: {
    backgroundColor: '#F4EDFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 27,
  },
  addEmptyBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9264ff',
  },

  // Calendar Card
  calendarCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    padding: 18,
    marginBottom: 16,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  calendarTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0D0E15',
  },
  weekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 10,
  },
  weekdayText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
    width: 32,
    textAlign: 'center',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    alignItems: 'center',
    paddingVertical: 4,
    minHeight: 40,
    justifyContent: 'center',
  },
  dayPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPillSelected: {
    backgroundColor: '#9264ff',
  },
  dayText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0D0E15',
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  txDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#9264ff',
    marginTop: 2,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  dayTotalText: {
    fontSize: 13,
    fontWeight: '700',
  },

  // 48-Hour Chill Tab Styles
  shieldCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    padding: 18,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  shieldIconBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  shieldTitle: {
    fontSize: 13,
    color: '#666666',
    fontWeight: '500',
  },
  shieldBigAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: '#10B981',
    marginVertical: 2,
  },
  shieldDesc: {
    fontSize: 11,
    color: '#94A3B8',
    lineHeight: 15,
  },
  chillHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  addChillSmallBtn: {
    backgroundColor: '#F4EDFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 27,
  },
  addChillSmallText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9264ff',
  },
  chillCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 0,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    padding: 16,
    marginBottom: 14,
  },
  chillCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  chillLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  chillEmoji: {
    fontSize: 26,
    marginRight: 12,
  },
  chillTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D0E15',
  },
  chillReason: {
    fontSize: 12,
    color: '#666666',
    fontStyle: 'italic',
    marginTop: 2,
  },
  chillPrice: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
  },
  ratioRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    flexWrap: 'wrap',
    gap: 6,
  },
  budgetRatioBadge: {
    backgroundColor: '#F8FAFC',
    borderWidth: 0,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  budgetRatioText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0D0E15',
  },
  statusBadgeChilling: {
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusBadgeTextChilling: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  statusBadgeResisted: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusBadgeTextResisted: {
    fontSize: 11,
    fontWeight: '700',
    color: '#16A34A',
  },
  statusBadgeBought: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusBadgeTextBought: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  chillProgressContainer: {
    marginVertical: 6,
  },
  chillProgressBg: {
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
  },
  chillProgressFill: {
    height: '100%',
    backgroundColor: '#D97706',
    borderRadius: 3,
  },
  chillProgressLabel: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
  },
  chillActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  resistActionBtn: {
    flex: 1.3,
    backgroundColor: '#DCFCE7',
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resistActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#16A34A',
  },
  buyActionBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0D0E15',
  },

  // FAB button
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

  // Detail & Edit Modal Styles
  detailSafeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    maxWidth: 430,
    width: '100%',
    alignSelf: 'center',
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
    marginBottom: 12,
  },
  editTxTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
  },
  editLimitDesc: {
    fontSize: 14,
    color: '#666666',
    marginBottom: 14,
  },
  editLimitInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 0.5,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 50,
    marginBottom: 12,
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
});
