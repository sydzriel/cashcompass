import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const AppContext = createContext(null);

const STORAGE_KEY = '@cashcompass_financial_data_v1';

export const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const MONTH_NAMES_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

export const defaultExpenseCategories = [
  { id: 'coffee', name: 'Coffee', emoji: '☕' },
  { id: 'transport', name: 'Transport', emoji: '🚗' },
  { id: 'rent', name: 'Rent', emoji: '🏠' },
  { id: 'subscriptions', name: 'Subscriptions', emoji: '📱' },
  { id: 'utilities', name: 'Utilities', emoji: '💡' },
  { id: 'groceries', name: 'Groceries', emoji: '🛒' },
];

export const moreExpenseCategories = [
  { id: 'food', name: 'Food & Dining', emoji: '🍔' },
  { id: 'shopping', name: 'Shopping', emoji: '🛍️' },
  { id: 'health', name: 'Healthcare', emoji: '💊' },
  { id: 'entertainment', name: 'Entertainment', emoji: '🎬' },
];

export const defaultIncomeCategories = [
  { id: 'salary', name: 'Salary', emoji: '💰' },
  { id: 'allowance', name: 'Allowance', emoji: '💵' },
  { id: 'freelance', name: 'Freelance', emoji: '💼' },
  { id: 'investment', name: 'Investment', emoji: '📈' },
  { id: 'bonus', name: 'Bonus', emoji: '🎁' },
  { id: 'other', name: 'Other', emoji: '🪙' },
];

export function getCategoryColor(category = '') {
  const lower = String(category).toLowerCase();
  if (lower.includes('rent') || lower.includes('sewa') || lower.includes('hous')) {
    return '#60A5FA';
  }
  if (lower.includes('utilit') || lower.includes('bil') || lower.includes('wifi')) {
    return '#A855F7';
  }
  if (
    lower.includes('subscrip') ||
    lower.includes('stream') ||
    lower.includes('cloud') ||
    lower.includes('spotify')
  ) {
    return '#F97316';
  }
  if (lower.includes('coffee') || lower.includes('kopi')) {
    return '#8552FF';
  }
  if (lower.includes('food') || lower.includes('dining') || lower.includes('makan')) {
    return '#EC4899';
  }
  if (lower.includes('transp') || lower.includes('lrt') || lower.includes('car')) {
    return '#10B981';
  }
  if (lower.includes('grocer') || lower.includes('market')) {
    return '#06B6D4';
  }
  if (lower.includes('salary') || lower.includes('allowance') || lower.includes('income')) {
    return '#10B981';
  }
  if (lower.includes('freelance') || lower.includes('invest') || lower.includes('bonus')) {
    return '#60A5FA';
  }
  return '#F59E0B';
}

export function formatDateParts(dateInput = new Date()) {
  const d = dateInput instanceof Date && !isNaN(dateInput.getTime()) ? dateInput : new Date();
  const year = d.getFullYear();
  const monthIndex = d.getMonth();
  const day = d.getDate();
  const shortYear = String(year).slice(-2);
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;

  return {
    isoDate: `${year}-${mm}-${dd}`,
    date: `${dd}/${mm}/${shortYear}`,
    day,
    monthIndex,
    year,
    time: `${hours}:${minutes} ${ampm}`,
    fullDate: `${WEEKDAY_NAMES[d.getDay()]}, ${MONTH_NAMES_FULL[monthIndex]} ${day}, ${year}`,
  };
}

export function parseItemDate(item) {
  if (item?.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(item.isoDate)) {
    const [y, m, d] = item.isoDate.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  if (item?.date && /^\d{2}\/\d{2}\/\d{2}$/.test(item.date)) {
    const [dd, mm, yy] = item.date.split('/').map(Number);
    return new Date(2000 + yy, mm - 1, dd);
  }
  return new Date();
}

let idCounter = 500;
export function generateUniqueId(prefix = 'item') {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

function buildInitialSeedData() {
  const now = new Date();
  const todayParts = formatDateParts(now);

  const oneDayAgoDate = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 1));
  const oneDayAgo = formatDateParts(oneDayAgoDate);

  const twoDaysAgoDate = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 2));
  const twoDaysAgo = formatDateParts(twoDaysAgoDate);

  const firstOfMonth = formatDateParts(new Date(now.getFullYear(), now.getMonth(), 1));

  return {
    selectedMonth: MONTH_NAMES_SHORT[now.getMonth()],
    userProfile: {
      name: 'Syed Zariel',
      email: 'syedzariel@gmail.com',
      avatar: 'SZ',
      dailyBudget: '30.00',
    },
    incomes: [
      {
        id: 'inc-1',
        title: 'Monthly Allowance',
        amount: 800,
        emoji: '💰',
        category: 'Allowance',
        paymentMethod: 'Bank',
        notes: 'Monthly student allowance',
        ...firstOfMonth,
      },
    ],
    recurringExpenses: [
      {
        id: 'rec-1',
        title: 'iCloud+ & Spotify',
        amount: 9,
        emoji: '📱',
        category: 'Subscriptions',
        limit: 36,
        paymentMethod: 'Card',
        notes: 'Student bundle',
        ...firstOfMonth,
      },
      {
        id: 'rec-2',
        title: 'Room Rental',
        amount: 150,
        emoji: '🏠',
        category: 'Rent',
        paymentMethod: 'Bank',
        notes: 'Monthly hostel room',
        ...firstOfMonth,
      },
      {
        id: 'rec-3',
        title: 'Mobile Data & WiFi',
        amount: 30,
        emoji: '💡',
        category: 'Utilities',
        paymentMethod: 'eWallet',
        notes: 'Prepaid unlimited plan',
        ...firstOfMonth,
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        title: 'Coffee & Snacks',
        amount: 12,
        emoji: '☕',
        category: 'Coffee',
        paymentMethod: 'eWallet',
        notes: 'Afternoon iced latte',
        ...todayParts,
      },
      {
        id: 'exp-2',
        title: 'RapidKL LRT Card',
        amount: 100,
        emoji: '🚗',
        category: 'Transport',
        paymentMethod: 'Card',
        notes: 'Monthly My50 & top-up',
        ...oneDayAgo,
      },
      {
        id: 'exp-3',
        title: 'Campus Groceries',
        amount: 24,
        emoji: '🛒',
        category: 'Groceries',
        paymentMethod: 'Cash',
        notes: 'Fruits, bread & oats',
        ...twoDaysAgo,
      },
    ],
    impulseItems: [
      {
        id: 'imp-1',
        title: 'Wireless ANC Headphones',
        price: 249,
        emoji: '🎧',
        reason: 'Wanted for studying in cafe',
        dailyBudgetRatio: 8.3,
        hoursRemaining: 34,
        totalHours: 48,
        status: 'active',
        dateAdded: oneDayAgo.date,
      },
      {
        id: 'imp-2',
        title: 'Limited Edition Sneakers',
        price: 320,
        emoji: '👟',
        reason: 'Seen on TikTok trending',
        dailyBudgetRatio: 10.7,
        hoursRemaining: 18,
        totalHours: 48,
        status: 'active',
        dateAdded: twoDaysAgo.date,
      },
    ],
    debts: [],
    goals: [
      {
        id: 'goal-1',
        title: 'Travel fund',
        emoji: '✈️',
        targetAmount: 1200,
        savedAmount: 450,
        monthlyTarget: 100,
      },
    ],
  };
}

export function AppProvider({ children }) {
  const [seed] = useState(() => buildInitialSeedData());

  const [isHydrated, setIsHydrated] = useState(false);

  // User Profile & Language State
  const [language, setLanguage] = useState('EN'); // 'EN' | 'BM'
  const [userProfile, setUserProfile] = useState(seed.userProfile);

  // Account & Filter States
  const [accountType, setAccountType] = useState('Personal');
  const [selectedMonth, setSelectedMonth] = useState(seed.selectedMonth);

  // Core Financial Records
  const [incomes, setIncomes] = useState(seed.incomes);
  const [recurringExpenses, setRecurringExpenses] = useState(seed.recurringExpenses);
  const [expenses, setExpenses] = useState(seed.expenses);
  const [impulseItems, setImpulseItems] = useState(seed.impulseItems);
  const [debts, setDebts] = useState(seed.debts);
  const [goals, setGoals] = useState(seed.goals);

  // Hydrate persisted state from AsyncStorage on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && mounted) {
          const parsed = JSON.parse(raw);
          if (parsed.userProfile) setUserProfile(parsed.userProfile);
          if (Array.isArray(parsed.incomes)) setIncomes(parsed.incomes);
          if (Array.isArray(parsed.recurringExpenses)) setRecurringExpenses(parsed.recurringExpenses);
          if (Array.isArray(parsed.expenses)) setExpenses(parsed.expenses);
          if (Array.isArray(parsed.impulseItems)) setImpulseItems(parsed.impulseItems);
          if (Array.isArray(parsed.debts)) setDebts(parsed.debts);
          if (Array.isArray(parsed.goals)) setGoals(parsed.goals);
          if (parsed.selectedMonth) setSelectedMonth(parsed.selectedMonth);
        }
      } catch (err) {
        console.warn('Failed to hydrate CashCompass state:', err);
      } finally {
        if (mounted) {
          setIsHydrated(true);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Persist state changes after hydration
  useEffect(() => {
    if (!isHydrated) return;
    const payload = {
      userProfile,
      incomes,
      recurringExpenses,
      expenses,
      impulseItems,
      debts,
      goals,
      selectedMonth,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch((err) => {
      console.warn('Failed to persist CashCompass state:', err);
    });
  }, [
    isHydrated,
    userProfile,
    incomes,
    recurringExpenses,
    expenses,
    impulseItems,
    debts,
    goals,
    selectedMonth,
  ]);

  const dailyBudgetLimit = useMemo(() => {
    const parsed = parseFloat(userProfile?.dailyBudget);
    return !isNaN(parsed) && parsed > 0 ? parsed : 30;
  }, [userProfile?.dailyBudget]);

  // Onboarding setup helpers
  const setupInitialIncome = (amount, frequency = 'Monthly') => {
    const parsed = parseFloat(amount);
    if (isNaN(parsed) || parsed <= 0) return;

    let title = 'Monthly Salary';
    if (frequency === 'Weekly') title = 'Weekly Allowance';
    if (frequency === 'Yearly') title = 'Yearly Income';

    const dateParts = formatDateParts(new Date());
    const newIncome = {
      id: generateUniqueId('inc'),
      title,
      amount: parsed,
      emoji: '💰',
      category: 'Salary',
      frequency,
      paymentMethod: 'Bank',
      ...dateParts,
    };

    setIncomes([newIncome]);
  };

  const setupInitialRent = (hasRent, amount = 0) => {
    const parsed = parseFloat(amount) || 0;
    if (!hasRent || parsed <= 0) {
      setRecurringExpenses((prev) =>
        prev.filter((item) => item.category !== 'Rent & Mortgage' && item.category !== 'Rent')
      );
    } else {
      const dateParts = formatDateParts(new Date());
      setRecurringExpenses((prev) => {
        const filtered = prev.filter(
          (item) => item.category !== 'Rent & Mortgage' && item.category !== 'Rent'
        );
        const rentCommitment = {
          id: generateUniqueId('rec'),
          title: 'Room Rental',
          amount: parsed,
          emoji: '🏠',
          category: 'Rent',
          paymentMethod: 'Bank',
          ...dateParts,
        };
        return [...filtered, rentCommitment];
      });
    }
  };

  const setupInitialSubscriptions = (hasSubs, subscriptionsList = []) => {
    if (!hasSubs || !subscriptionsList.length) {
      setRecurringExpenses((prev) =>
        prev.filter((item) => item.category !== 'Subscriptions' && !item.id?.startsWith('rec-sub'))
      );
    } else {
      const dateParts = formatDateParts(new Date());
      setRecurringExpenses((prev) => {
        const filtered = prev.filter(
          (item) => item.category !== 'Subscriptions' && !item.id?.startsWith('rec-sub')
        );
        const newSubs = subscriptionsList
          .filter((sub) => parseFloat(sub.amount) > 0)
          .map((sub) => ({
            id: generateUniqueId('rec-sub'),
            title: sub.name,
            amount: parseFloat(sub.amount),
            emoji: sub.emoji || '📱',
            category: sub.category || 'Subscriptions',
            limit: Math.max(36, parseFloat(sub.amount) * 1.5),
            paymentMethod: 'Card',
            ...dateParts,
          }));
        return [...filtered, ...newSubs];
      });
    }
  };

  const setupInitialDailyLimit = (amount) => {
    const parsed = parseFloat(amount);
    if (isNaN(parsed) || parsed <= 0) return;
    setUserProfile((prev) => ({
      ...prev,
      dailyBudget: parsed.toFixed(2),
    }));
  };

  // Unified Transaction CRUD
  const addTransaction = ({
    type = 'expense',
    title,
    amount,
    emoji,
    category,
    isRecurring = false,
    paymentMethod = 'eWallet',
    notes = '',
    dateObj = new Date(),
    isAutoLogged = false,
    bankSource = '',
    receiptUri = null,
  }) => {
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) return null;

    const dateParts = formatDateParts(dateObj);
    const cleanCategory = category || (type === 'income' ? 'Other' : 'Shopping');
    const cleanTitle = (title || '').trim() || cleanCategory;

    if (type === 'income') {
      const newIncome = {
        id: generateUniqueId('inc'),
        title: cleanTitle,
        amount: parsedAmount,
        emoji: emoji || '💰',
        category: cleanCategory,
        paymentMethod,
        notes: notes.trim(),
        ...dateParts,
      };
      setIncomes((prev) => [newIncome, ...prev]);
      return newIncome;
    }

    if (isRecurring) {
      const newRecurring = {
        id: generateUniqueId('rec'),
        title: cleanTitle,
        amount: parsedAmount,
        emoji: emoji || '📱',
        category: cleanCategory,
        paymentMethod,
        notes: notes.trim(),
        ...dateParts,
      };
      setRecurringExpenses((prev) => [newRecurring, ...prev]);
      return newRecurring;
    }

    const newExpense = {
      id: generateUniqueId('exp'),
      title: cleanTitle,
      amount: parsedAmount,
      emoji: emoji || '💸',
      category: cleanCategory,
      paymentMethod,
      notes: notes.trim(),
      isAutoLogged,
      bankSource,
      receiptUri,
      ...dateParts,
    };
    setExpenses((prev) => [newExpense, ...prev]);
    return newExpense;
  };

  const updateTransaction = (id, sourceType, updates) => {
    const applyUpdate = (list) =>
      list.map((item) => (item.id === id ? { ...item, ...updates } : item));

    if (sourceType === 'income') {
      setIncomes(applyUpdate);
    } else if (sourceType === 'recurring') {
      setRecurringExpenses(applyUpdate);
    } else {
      setExpenses(applyUpdate);
    }
  };

  const deleteTransaction = (id, sourceType) => {
    if (sourceType === 'income') {
      setIncomes((prev) => prev.filter((item) => item.id !== id));
    } else if (sourceType === 'recurring') {
      setRecurringExpenses((prev) => prev.filter((item) => item.id !== id));
    } else {
      setExpenses((prev) => prev.filter((item) => item.id !== id));
    }
  };

  // ----------------------------------------------------
  // FAKTOR WOW 1: Auto-Spending Tracker Notification
  // ----------------------------------------------------
  const [autoSpendingBanner, setAutoSpendingBanner] = useState(null);

  const triggerAutoSpendingNotification = (
    bankName = 'Maybank MAE',
    title = 'Starbucks Coffee',
    amount = 15.0,
    emoji = '☕',
    category = 'Coffee'
  ) => {
    const dateParts = formatDateParts(new Date());
    const newTx = {
      id: generateUniqueId('auto'),
      title,
      amount,
      emoji,
      category,
      paymentMethod: bankName.includes('TNG') || bankName.includes('Grab') ? 'eWallet' : 'Bank',
      notes: `Auto-logged from ${bankName}`,
      isAutoLogged: true,
      bankSource: bankName,
      ...dateParts,
      time: 'Just now',
    };

    setExpenses((prev) => [newTx, ...prev]);

    setAutoSpendingBanner({
      id: Date.now(),
      bankName,
      title,
      amount,
      category,
      time: 'Just now',
    });
  };

  const dismissAutoSpendingBanner = () => {
    setAutoSpendingBanner(null);
  };

  // ----------------------------------------------------
  // FAKTOR WOW 3: Impulse 48-Hour Chill Items
  // ----------------------------------------------------
  const addImpulseItem = (item) => {
    const ratio =
      item.dailyBudgetRatio ||
      Math.round(((parseFloat(item.price) || 0) / dailyBudgetLimit) * 10) / 10;
    const newItem = {
      id: generateUniqueId('imp'),
      hoursRemaining: 48,
      totalHours: 48,
      status: 'active',
      dateAdded: formatDateParts(new Date()).date,
      ...item,
      dailyBudgetRatio: ratio,
    };
    setImpulseItems((prev) => [newItem, ...prev]);
  };

  const markImpulseResisted = (id) => {
    setImpulseItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, status: 'resisted', hoursRemaining: 0 } : it))
    );
  };

  const convertImpulseToExpense = (id) => {
    const target = impulseItems.find((it) => it.id === id);
    if (target) {
      addTransaction({
        type: 'expense',
        title: target.title,
        amount: target.price,
        emoji: target.emoji || '🛍️',
        category: 'Shopping',
        paymentMethod: 'Card',
        notes: 'Converted from 48-Hour Chill Lock',
      });
      setImpulseItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, status: 'bought', hoursRemaining: 0 } : it))
      );
    }
  };

  // ----------------------------------------------------
  // Who Owes Who (Shared Peer Debts)
  // ----------------------------------------------------
  const addDebt = ({ name, amount, note, type = 'owed_to_you' }) => {
    const parsed = parseFloat(amount);
    if (!name?.trim() || isNaN(parsed) || parsed <= 0) return null;
    const dateParts = formatDateParts(new Date());
    const newRecord = {
      id: generateUniqueId('debt'),
      name: name.trim(),
      amount: parsed,
      note: (note || '').trim() || 'Shared expense',
      type,
      isSettled: false,
      ...dateParts,
    };
    setDebts((prev) => [newRecord, ...prev]);
    return newRecord;
  };

  const toggleSettleDebt = (id) => {
    setDebts((prev) =>
      prev.map((it) => (it.id === id ? { ...it, isSettled: !it.isSettled } : it))
    );
  };

  const deleteDebt = (id) => {
    setDebts((prev) => prev.filter((it) => it.id !== id));
  };

  const othersOweTotal = useMemo(
    () =>
      debts
        .filter((d) => d.type === 'owed_to_you' && !d.isSettled)
        .reduce((sum, d) => sum + d.amount, 0),
    [debts]
  );

  const youOweTotal = useMemo(
    () =>
      debts
        .filter((d) => d.type === 'you_owe' && !d.isSettled)
        .reduce((sum, d) => sum + d.amount, 0),
    [debts]
  );

  // ----------------------------------------------------
  // Savings Goals
  // ----------------------------------------------------
  const addGoal = ({ title, emoji = '🎯', targetAmount, savedAmount = 0, monthlyTarget = 100 }) => {
    const parsedTarget = parseFloat(targetAmount);
    const parsedSaved = parseFloat(savedAmount) || 0;
    if (!title?.trim() || isNaN(parsedTarget) || parsedTarget <= 0) return null;

    const newGoal = {
      id: generateUniqueId('goal'),
      title: title.trim(),
      emoji,
      targetAmount: parsedTarget,
      savedAmount: Math.max(0, parsedSaved),
      monthlyTarget: parseFloat(monthlyTarget) || 100,
    };
    setGoals((prev) => [...prev, newGoal]);
    return newGoal;
  };

  const addGoalContribution = (id, delta) => {
    const parsedDelta = parseFloat(delta);
    if (isNaN(parsedDelta)) return;
    setGoals((prev) =>
      prev.map((g) =>
        g.id === id ? { ...g, savedAmount: Math.max(0, g.savedAmount + parsedDelta) } : g
      )
    );
  };

  const deleteGoal = (id) => {
    setGoals((prev) => prev.filter((g) => g.id !== id));
  };

  // ----------------------------------------------------
  // Reset All Financial Data
  // ----------------------------------------------------
  const resetAllFinancialData = () => {
    setIncomes([]);
    setExpenses([]);
    setRecurringExpenses([]);
    setImpulseItems([]);
    setDebts([]);
    setGoals([]);
    setAutoSpendingBanner(null);
    AsyncStorage.removeItem(STORAGE_KEY).catch((err) => {
      console.warn('Failed to clear CashCompass storage:', err);
    });
  };

  // ----------------------------------------------------
  // Calculations
  // ----------------------------------------------------
  const totalIncome = useMemo(
    () => incomes.reduce((sum, item) => sum + item.amount, 0),
    [incomes]
  );

  const totalRecurring = useMemo(
    () => recurringExpenses.reduce((sum, item) => sum + item.amount, 0),
    [recurringExpenses]
  );

  const totalRegularExpenses = useMemo(
    () => expenses.reduce((sum, item) => sum + item.amount, 0),
    [expenses]
  );

  const totalExpenses = totalRecurring + totalRegularExpenses;
  const leftThisMonth = totalIncome - totalExpenses;

  const spentToday = useMemo(() => {
    const todayIso = formatDateParts(new Date()).isoDate;
    return expenses
      .filter((item) => {
        const itemIso = item.isoDate || formatDateParts(parseItemDate(item)).isoDate;
        return itemIso === todayIso;
      })
      .reduce((sum, item) => sum + item.amount, 0);
  }, [expenses]);

  // Unified Transactions List for TransactionsScreen
  const allTransactions = useMemo(() => {
    const incomeItems = incomes.map((it) => ({
      ...it,
      type: 'income',
      sourceType: 'income',
      isRecurring: false,
      subtitle: it.category || 'Income',
    }));

    const recurringItems = recurringExpenses.map((it) => ({
      ...it,
      type: 'expense',
      sourceType: 'recurring',
      isRecurring: true,
      subtitle: it.category || 'Recurring Commitment',
    }));

    const regularItems = expenses.map((it) => ({
      ...it,
      type: 'expense',
      sourceType: 'expense',
      isRecurring: false,
      subtitle: it.category || 'Daily Expense',
    }));

    return [...regularItems, ...incomeItems, ...recurringItems].sort((a, b) => {
      const da = parseItemDate(a).getTime();
      const db = parseItemDate(b).getTime();
      return db - da;
    });
  }, [incomes, recurringExpenses, expenses]);

  // Total Resisted Savings from Impulse 48h
  const totalResistedSavings = useMemo(() => {
    return impulseItems
      .filter((it) => it.status === 'resisted')
      .reduce((sum, it) => sum + it.price, 0);
  }, [impulseItems]);

  return (
    <AppContext.Provider
      value={{
        isHydrated,
        accountType,
        setAccountType,
        selectedMonth,
        setSelectedMonth,
        incomes,
        setIncomes,
        setupInitialIncome,
        setupInitialRent,
        setupInitialSubscriptions,
        setupInitialDailyLimit,
        recurringExpenses,
        setRecurringExpenses,
        expenses,
        setExpenses,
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
        allTransactions,
        // WOW 1: Auto-Spending
        autoSpendingBanner,
        triggerAutoSpendingNotification,
        dismissAutoSpendingBanner,
        // WOW 3: Impulse 48h Chill
        impulseItems,
        addImpulseItem,
        markImpulseResisted,
        convertImpulseToExpense,
        totalResistedSavings,
        // Who Owes Who
        debts,
        setDebts,
        addDebt,
        toggleSettleDebt,
        deleteDebt,
        othersOweTotal,
        youOweTotal,
        // Goals
        goals,
        addGoal,
        addGoalContribution,
        deleteGoal,
        resetAllFinancialData,
        // Language & Profile
        language,
        setLanguage,
        userProfile,
        setUserProfile,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
