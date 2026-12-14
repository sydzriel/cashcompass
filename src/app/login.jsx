import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import NumericKeyboardAccessory, {
  getNumericAccessoryId,
} from '../components/NumericKeyboardAccessory';
import { useLanguage } from '../context/LanguageContext';

const LOGIN_ACCESSORY_ID = 'cashcompass-login-done';

function GoogleColorIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <Path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </Svg>
  );
}

export default function LoginScreen() {
  const router = useRouter();
  const { language, setLanguage } = useLanguage();
  const isBM = language === 'BM';

  const [authMode, setAuthMode] = useState('signup'); // 'signup' | 'login'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const isSignUp = authMode === 'signup';

  const handleNavigateHome = () => {
    Keyboard.dismiss();
    if (isSignUp) {
      router.push('/income-setup');
    } else {
      router.replace('/');
    }
  };

  const handleLegalPress = (topic) => {
    const title = topic === 'terms'
      ? (isBM ? 'Terma & Syarat' : 'Terms & Conditions')
      : (isBM ? 'Dasar Privasi' : 'Privacy Policy');
    const body = isBM
      ? 'Data kewangan anda disimpan dengan selamat pada peranti anda untuk kegunaan pengurusan bajet peribadi CashCompass.'
      : 'Your financial data is stored securely on your device for your personal CashCompass budgeting experience.';
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${body}`);
    } else {
      Alert.alert(title, body);
    }
  };

  return (
    <LinearGradient
      colors={['#CDBBFF', '#E9E0FF', '#F5F4F8', '#F6F6F8']}
      locations={[0, 0.24, 0.5, 1]}
      style={styles.gradientContainer}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flexOne}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={styles.scrollContent}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
              <View style={styles.innerWrap}>
                {/* Subtle Top-Right Language Switcher */}
                <View style={styles.topBar}>
                  <View style={styles.langToggleContainer}>
                    <TouchableOpacity
                      style={[styles.langTab, language === 'EN' && styles.langTabActive]}
                      onPress={() => setLanguage('EN')}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Switch language to English"
                    >
                      <Text
                        style={[
                          styles.langTabText,
                          language === 'EN' && styles.langTabTextActive,
                        ]}
                      >
                        EN
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.langTab, language === 'BM' && styles.langTabActive]}
                      onPress={() => setLanguage('BM')}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Tukar bahasa ke Bahasa Melayu"
                    >
                      <Text
                        style={[
                          styles.langTabText,
                          language === 'BM' && styles.langTabTextActive,
                        ]}
                      >
                        BM
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.mainContent}>
                  {/* Centered Brand Logo, Title & Subtitle */}
                  <View style={styles.headerContainer}>
                    <Image
                      source={require('../../assets/images/logo.png')}
                      resizeMode="contain"
                      style={styles.logoImage}
                      accessibilityLabel="CashCompass Logo"
                    />

                    <Text style={styles.headlineTitle}>
                      {isSignUp
                        ? isBM
                          ? 'Mulakan dengan CashCompass'
                          : 'Get Started with CashCompass'
                        : isBM
                          ? 'Log Masuk ke CashCompass'
                          : 'Log In to CashCompass'}
                    </Text>

                    <Text style={styles.subtitleTag}>
                      {isSignUp
                        ? isBM
                          ? 'Cipta dompet pelajar anda dalam beberapa langkah sahaja.'
                          : 'Create your secure wallet in just a few steps.'
                        : isBM
                          ? 'Akses bajet harian dan matlamat simpanan anda.'
                          : 'Access your daily budget and savings goals.'}
                    </Text>
                  </View>

                  {/* Form Fields with Top Labels */}
                  <View style={styles.form}>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>{isBM ? 'Emel' : 'Email'}</Text>
                      <View style={styles.inputContainer}>
                        <TextInput
                          style={styles.input}
                          placeholder={isBM ? 'Masukkan emel' : 'Enter email'}
                          placeholderTextColor="#94A3B8"
                          value={email}
                          onChangeText={setEmail}
                          keyboardType="email-address"
                          autoCapitalize="none"
                          autoCorrect={false}
                          inputAccessoryViewID={getNumericAccessoryId(LOGIN_ACCESSORY_ID)}
                          returnKeyType="done"
                          onSubmitEditing={Keyboard.dismiss}
                        />
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.fieldLabel}>
                        {isBM ? 'Kata Laluan' : 'Password'}
                      </Text>
                      <View style={styles.inputContainer}>
                        <TextInput
                          style={styles.input}
                          placeholder={isBM ? 'Kata laluan' : 'Password'}
                          placeholderTextColor="#94A3B8"
                          value={password}
                          onChangeText={setPassword}
                          secureTextEntry={!showPassword}
                          inputAccessoryViewID={getNumericAccessoryId(LOGIN_ACCESSORY_ID)}
                          returnKeyType="done"
                          onSubmitEditing={handleNavigateHome}
                        />
                        <TouchableOpacity
                          onPress={() => setShowPassword((prev) => !prev)}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          accessibilityRole="button"
                          accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                        >
                          <Ionicons
                            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                            size={20}
                            color="#0D0E15"
                          />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Primary Pill CTA Button (#8552FF) */}
                    <TouchableOpacity
                      style={styles.primaryButton}
                      onPress={handleNavigateHome}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.primaryButtonText}>
                        {isSignUp
                          ? isBM
                            ? 'Daftar'
                            : 'Sign Up'
                          : isBM
                            ? 'Log Masuk'
                            : 'Log In'}
                      </Text>
                    </TouchableOpacity>

                    {/* Account Mode Switch Prompt */}
                    <View style={styles.switchPromptRow}>
                      <Text style={styles.switchPromptText}>
                        {isSignUp
                          ? isBM
                            ? 'Sudah mempunyai akaun? '
                            : 'Already have an account? '
                          : isBM
                            ? 'Belum mempunyai akaun? '
                            : "Don't have an account? "}
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          Keyboard.dismiss();
                          setAuthMode(isSignUp ? 'login' : 'signup');
                        }}
                        activeOpacity={0.7}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <Text style={styles.switchPromptLink}>
                          {isSignUp
                            ? isBM
                              ? 'Log Masuk'
                              : 'Log In'
                            : isBM
                              ? 'Daftar'
                              : 'Sign Up'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Horizontal Divider with "Or" */}
                  <View style={styles.dividerRow}>
                    <View style={styles.line} />
                    <Text style={styles.dividerText}>{isBM ? 'Atau' : 'Or'}</Text>
                    <View style={styles.line} />
                  </View>

                  {/* Side-by-Side Apple & Google Pill Buttons */}
                  <View style={styles.socialRow}>
                    <TouchableOpacity
                      style={styles.socialButton}
                      onPress={handleNavigateHome}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name="logo-apple"
                        size={19}
                        color="#0D0E15"
                        style={styles.socialIcon}
                      />
                      <Text style={styles.socialButtonText}>Apple</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.socialButton}
                      onPress={handleNavigateHome}
                      activeOpacity={0.8}
                    >
                      <View style={styles.socialIcon}>
                        <GoogleColorIcon />
                      </View>
                      <Text style={styles.socialButtonText}>Google</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Bottom Legal Agreement Footer */}
                <View style={styles.footerContainer}>
                  <Text style={styles.footerText}>
                    {isBM
                      ? 'Dengan mencipta akaun, anda bersetuju dengan '
                      : 'By creating an account, you agree to our '}
                    <Text
                      style={styles.footerLink}
                      onPress={() => handleLegalPress('terms')}
                    >
                      {isBM ? 'Terma & Syarat' : 'Terms & Conditions'}
                    </Text>
                    {isBM ? ' dan ' : ' and '}
                    <Text
                      style={styles.footerLink}
                      onPress={() => handleLegalPress('privacy')}
                    >
                      {isBM ? 'Dasar Privasi' : 'Privacy Policy'}
                    </Text>
                    .
                  </Text>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </ScrollView>
        </KeyboardAvoidingView>
        <NumericKeyboardAccessory
          nativeID={LOGIN_ACCESSORY_ID}
          accentColor="#8552FF"
        />
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradientContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  innerWrap: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: Platform.OS === 'android' ? 12 : 6,
    marginBottom: 8,
  },
  langToggleContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderRadius: 18,
    padding: 3,
  },
  langTab: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 15,
  },
  langTabActive: {
    backgroundColor: '#FFFFFF',
  },
  langTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666666',
  },
  langTabTextActive: {
    color: '#8552FF',
    fontWeight: '700',
  },
  mainContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 12,
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 28,
  },
  logoImage: {
    width: 76,
    height: 76,
    marginBottom: 16,
  },
  headlineTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0D0E15',
    letterSpacing: -0.3,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitleTag: {
    fontSize: 14,
    color: '#666666',
    fontWeight: '400',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  form: {
    width: '100%',
  },
  fieldGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: '#666666',
    marginBottom: 8,
    marginLeft: 2,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: '#0D0E15',
  },
  primaryButton: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#8552FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  switchPromptRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  switchPromptText: {
    fontSize: 14,
    color: '#666666',
    fontWeight: '400',
  },
  switchPromptLink: {
    fontSize: 14,
    color: '#8552FF',
    fontWeight: '600',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 22,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.08)',
  },
  dividerText: {
    fontSize: 13,
    color: '#666666',
    marginHorizontal: 14,
    fontWeight: '400',
  },
  socialRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  socialButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    height: 50,
    borderRadius: 25,
  },
  socialIcon: {
    marginRight: 8,
  },
  socialButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0D0E15',
  },
  footerContainer: {
    paddingTop: 24,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: '#666666',
    textAlign: 'center',
    lineHeight: 18,
  },
  footerLink: {
    color: '#8552FF',
    fontWeight: '500',
  },
});
