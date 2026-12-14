import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import AppBackground from '../components/AppBackground';
import NumericKeyboardAccessory, {
  getNumericAccessoryId,
} from '../components/NumericKeyboardAccessory';
import { useApp } from '../context/AppContext';
import { useLanguage } from '../context/LanguageContext';
import { formatRM } from '../utils/formatCurrency';

export default function DailyLimitSetupScreen() {
  const router = useRouter();
  const { totalIncome, totalRecurring, setupInitialDailyLimit } = useApp();
  const { language, t } = useLanguage();
  const isBM = language === 'BM';

  const suggestedDaily = useMemo(() => {
    const remainingForMonth = totalIncome - totalRecurring;
    if (totalIncome > 0 && remainingForMonth > 0) {
      return Math.max(10, Math.round(remainingForMonth / 30));
    }
    return 25;
  }, [totalIncome, totalRecurring]);

  const [rawAmount, setRawAmount] = useState(() => String(suggestedDaily));
  const inputRef = useRef(null);

  const presetValues = useMemo(() => {
    const base = [15, 20, 25, 30];
    if (!base.includes(suggestedDaily)) {
      base.push(suggestedDaily);
    }
    return base.sort((a, b) => a - b);
  }, [suggestedDaily]);

  const handleAmountChange = (text) => {
    const clean = text.replace(/[^0-9.]/g, '');
    const parts = clean.split('.');
    if (parts.length > 2) return;
    if (parts[1] && parts[1].length > 2) return;
    setRawAmount(clean);
  };

  const parsedAmount = parseFloat(rawAmount) || 0;
  const isContinueEnabled = parsedAmount > 0;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/subscription-setup');
    }
  };

  const handleSkip = () => {
    Keyboard.dismiss();
    router.replace('/');
  };

  const handleFinish = () => {
    if (!isContinueEnabled) return;
    Keyboard.dismiss();
    setupInitialDailyLimit(rawAmount);
    router.replace('/');
  };

  return (
    <AppBackground opacity={1} style={styles.gradientContainer}>
      <SafeAreaView style={styles.container}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.keyboardAvoid}
          >
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={[styles.innerContent, { flexGrow: 1 }]}
            >
              {/* Top Navigation Bar: Back, Progress (4 of 4 = 100%), Skip */}
              <View style={styles.navBar}>
                <TouchableOpacity
                  style={styles.backCircleBtn}
                  onPress={handleBack}
                  activeOpacity={0.7}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="chevron-back" size={22} color="#0D0E15" />
                </TouchableOpacity>

                <View style={styles.progressTrack}>
                  <View style={styles.progressFill} />
                </View>

                <TouchableOpacity
                  style={styles.skipBtn}
                  onPress={handleSkip}
                  activeOpacity={0.7}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Text style={styles.skipText}>{t('skip_btn')}</Text>
                </TouchableOpacity>
              </View>

              {/* Title & Subtitle */}
              <View style={styles.headerSection}>
                <Text style={styles.title}>
                  {isBM
                    ? 'Tetapkan had belanja harian anda'
                    : 'Set your daily spending limit'}
                </Text>
                <Text style={styles.subtitle}>
                  {isBM
                    ? 'Kami akan maklumkan jika perbelanjaan hari ini menghampiri had, serta gunakannya untuk Kunci Chill 48-Jam.'
                    : "We'll track your remaining daily room on Home and use this for your 48-Hour Chill Lock."}
                </Text>
              </View>

              {/* Daily Limit Input Card */}
              <TouchableOpacity
                style={styles.limitCard}
                activeOpacity={0.9}
                onPress={() => inputRef.current?.focus()}
              >
                <View style={styles.amountRow}>
                  <Text style={styles.currencyLabel}>RM</Text>
                  <TextInput
                    ref={inputRef}
                    style={styles.amountInput}
                    placeholder="0"
                    placeholderTextColor="#CBD5E1"
                    keyboardType="numeric"
                    inputAccessoryViewID={getNumericAccessoryId('cc-daily-limit-setup-num')}
                    value={rawAmount}
                    onChangeText={handleAmountChange}
                    maxLength={7}
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                  />
                </View>
                <Text style={styles.perDayCaption}>
                  {isBM ? 'Had belanja sehari' : 'Target budget per day'}
                </Text>
              </TouchableOpacity>

              {/* Smart Recommendation & Quick Presets */}
              <View style={styles.presetsSection}>
                <Text style={styles.presetsTitle}>
                  {totalIncome > 0
                    ? isBM
                      ? `Disyorkan (${formatRM(suggestedDaily)}/hari berdasarkan baki komitmen)`
                      : `Recommended (${formatRM(suggestedDaily)}/day after commitments)`
                    : isBM
                      ? 'Pilihan pantas pelajar'
                      : 'Quick student presets'}
                </Text>

                <View style={styles.presetsRow}>
                  {presetValues.map((val) => {
                    const isSelected = Math.abs(parsedAmount - val) < 0.01;
                    const isRec = val === suggestedDaily && totalIncome > 0;
                    return (
                      <TouchableOpacity
                        key={val}
                        style={[
                          styles.presetChip,
                          isSelected && styles.presetChipActive,
                        ]}
                        onPress={() => {
                          setRawAmount(String(val));
                          Keyboard.dismiss();
                        }}
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            isSelected && styles.presetChipTextActive,
                          ]}
                        >
                          {formatRM(val)}
                          {isRec ? (isBM ? ' ★' : ' ★') : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.spacer} />

              {/* Bottom Action Button */}
              <View style={styles.bottomBar}>
                {isContinueEnabled ? (
                  <TouchableOpacity
                    style={styles.continueButton}
                    onPress={handleFinish}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.continueButtonText}>
                      {isBM ? 'Selesai & Masuk' : 'Finish Setup'}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View style={[styles.continueButton, styles.continueButtonDisabled]}>
                    <Text style={styles.continueButtonTextDisabled}>
                      {isBM ? 'Selesai & Masuk' : 'Finish Setup'}
                    </Text>
                  </View>
                )}
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
        <NumericKeyboardAccessory nativeID="cc-daily-limit-setup-num" />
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
  keyboardAvoid: {
    flex: 1,
  },
  innerContent: {
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'android' ? 24 : 12,
    paddingBottom: 20,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressTrack: {
    width: 120,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(0, 0, 0, 0.06)',
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#8552FF',
  },
  skipBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  skipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666666',
  },
  headerSection: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0D0E15',
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: '#666666',
    lineHeight: 22,
  },
  limitCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  currencyLabel: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0D0E15',
    marginRight: 8,
  },
  amountInput: {
    fontSize: 48,
    fontWeight: '800',
    color: '#0D0E15',
    minWidth: 70,
    textAlign: 'center',
    padding: 0,
  },
  perDayCaption: {
    fontSize: 13,
    color: '#666666',
    fontWeight: '500',
    marginTop: 6,
  },
  presetsSection: {
    marginBottom: 20,
  },
  presetsTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666666',
    marginBottom: 12,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  presetChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  presetChipActive: {
    backgroundColor: '#8552FF',
  },
  presetChipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0D0E15',
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  spacer: {
    flex: 1,
    minHeight: 20,
  },
  bottomBar: {
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 12 : 4,
  },
  continueButton: {
    height: 54,
    borderRadius: 27,
    backgroundColor: '#8552FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  continueButtonDisabled: {
    backgroundColor: '#F1F5F9',
  },
  continueButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  continueButtonTextDisabled: {
    fontSize: 16,
    fontWeight: '700',
    color: '#666666',
  },
});
