import { Ionicons } from '@expo/vector-icons';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import {
  getCategoryEmoji,
  ReceiptOcrError,
  scanReceiptWithGemini,
} from '../services/receiptOcr';

export default function AIReceiptScannerModal({ visible, onClose, onSaveReceipt }) {
  const { language, setLanguage, t } = useLanguage();
  const [scanState, setScanState] = useState('viewfinder'); // 'viewfinder' | 'scanning'
  const [previewUri, setPreviewUri] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusText, setStatusText] = useState('');
  const [prevVisible, setPrevVisible] = useState(visible);

  // Laser scanning animation
  const [laserAnim] = useState(() => new Animated.Value(0));
  const scanSessionRef = useRef(0);

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (!visible) {
      setScanState('viewfinder');
      setPreviewUri(null);
      setErrorMsg('');
      setStatusText('');
    }
  }

  useEffect(() => {
    if (!visible) {
      scanSessionRef.current += 1;
    }
  }, [visible]);

  useEffect(() => {
    if (visible && scanState === 'viewfinder') {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(laserAnim, {
            toValue: 1,
            duration: 1800,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(laserAnim, {
            toValue: 0,
            duration: 1800,
            useNativeDriver: Platform.OS !== 'web',
          }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }
  }, [visible, scanState, laserAnim]);

  const showAlert = (title, message) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const getLocalizedError = (err) => {
    if (err instanceof ReceiptOcrError) {
      if (err.code === 'MISSING_API_KEY') {
        return `${t('ocr_err_missing_key')}\n(${err.message})`;
      }
      if (err.code === 'UNREADABLE_RECEIPT') {
        return err.message ? `${t('ocr_err_unreadable')} (${err.message})` : t('ocr_err_unreadable');
      }
      if (err.code === 'INVALID_IMAGE') return t('ocr_err_invalid_image');
      if (err.code === 'SERVERS_BUSY') return t('ocr_err_busy');
      const statusPrefix = err.status ? `HTTP ${err.status}: ` : '';
      return `${statusPrefix}${err.message || t('ocr_err_api')}`;
    }
    if (err instanceof Error && err.message) {
      return err.message;
    }
    return t('ocr_err_api');
  };

  const processSelectedAsset = async (asset) => {
    if (!asset?.uri && !asset?.base64) {
      setErrorMsg(t('ocr_err_invalid_image'));
      setStatusText('');
      setScanState('viewfinder');
      return;
    }

    const sessionId = ++scanSessionRef.current;
    setErrorMsg('');
    setStatusText('1/4 Image selected');
    setPreviewUri(asset.uri || null);
    setScanState('scanning');

    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (scanSessionRef.current !== sessionId) return;

      let uploadBase64 = asset.base64 || '';
      if (asset.uri) {
        try {
          const manipulated = await manipulateAsync(
            asset.uri,
            [{ resize: { width: 800 } }],
            {
              compress: 0.6,
              format: SaveFormat.JPEG,
              base64: true,
            }
          );
          if (scanSessionRef.current !== sessionId) return;
          if (manipulated?.base64) {
            uploadBase64 = manipulated.base64;
          }
        } catch (manipulateErr) {
          console.warn('[ReceiptOCR] Image resize fallback to original asset:', manipulateErr);
        }
      }

      if (!uploadBase64) {
        throw new ReceiptOcrError('INVALID_IMAGE', 'Could not encode receipt image.');
      }

      setStatusText('2/4 Sending to Gemini...');
      const extracted = await scanReceiptWithGemini(uploadBase64, 'image/jpeg');

      // Ignore result if modal was closed or another scan started
      if (scanSessionRef.current !== sessionId) return;

      setStatusText('3/4 Response received');
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (scanSessionRef.current !== sessionId) return;

      setStatusText('4/4 Navigating...');
      setScanState('viewfinder');
      setPreviewUri(null);
      setStatusText('');
      onSaveReceipt({
        title: extracted.merchant,
        merchant: extracted.merchant,
        amount: extracted.amount,
        emoji: getCategoryEmoji(extracted.category),
        category: extracted.category,
        date: extracted.date,
        notes: extracted.notes,
        receiptUri: asset.uri || null,
        isReceiptScanned: true,
      });
    } catch (err) {
      if (scanSessionRef.current !== sessionId) return;
      const detailedError = getLocalizedError(err);
      setScanState('viewfinder');
      setStatusText('');
      setErrorMsg(detailedError);
      showAlert(t('ocr_modal_title'), detailedError);
    }
  };

  const handleTakePhoto = async () => {
    setErrorMsg('');
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          showAlert(
            t('ocr_permission_camera_title'),
            t('ocr_permission_camera_msg')
          );
          return;
        }
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        base64: true,
        quality: 0.4,
      });

      if (result.canceled || !result.assets?.length) return;
      await processSelectedAsset(result.assets[0]);
    } catch (err) {
      const detailedError = getLocalizedError(err);
      setScanState('viewfinder');
      setStatusText('');
      setErrorMsg(detailedError);
      showAlert(t('ocr_modal_title'), detailedError);
    }
  };

  const handleChooseFromGallery = async () => {
    setErrorMsg('');
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          showAlert(
            t('ocr_permission_gallery_title'),
            t('ocr_permission_gallery_msg')
          );
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        base64: true,
        quality: 0.4,
      });

      if (result.canceled || !result.assets?.length) return;
      await processSelectedAsset(result.assets[0]);
    } catch (err) {
      const detailedError = getLocalizedError(err);
      setScanState('viewfinder');
      setStatusText('');
      setErrorMsg(detailedError);
      showAlert(t('ocr_modal_title'), detailedError);
    }
  };

  const handleClose = () => {
    scanSessionRef.current += 1;
    setScanState('viewfinder');
    setPreviewUri(null);
    setErrorMsg('');
    setStatusText('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleClose}
    >
      <LinearGradient
        colors={['#FFFFFF', '#F7F0FC', '#EFE3FA']}
        locations={[0, 0.5, 1]}
        style={styles.modalGradient}
      >
        <SafeAreaView style={styles.safeArea}>
          {/* Top Header */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.circleButton}
              onPress={handleClose}
              activeOpacity={0.8}
            >
              <Ionicons name="close" size={22} color="#0D0E15" />
            </TouchableOpacity>

            <View style={styles.headerTitleBox}>
              <Text style={styles.headerTitle}>{t('ocr_modal_title')}</Text>
              <Text style={styles.headerSubtitle}>{t('ocr_modal_subtitle')}</Text>
            </View>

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

          {scanState === 'viewfinder' && (
            <ScrollView
              contentContainerStyle={styles.viewfinderContainer}
              showsVerticalScrollIndicator={false}
            >
              {/* Viewfinder Frame */}
              <View style={styles.viewfinderFrame}>
                {/* Corner Targets */}
                <View style={[styles.corner, styles.topLeft]} />
                <View style={[styles.corner, styles.topRight]} />
                <View style={[styles.corner, styles.bottomLeft]} />
                <View style={[styles.corner, styles.bottomRight]} />

                {/* Animated Laser Line */}
                <Animated.View
                  style={[
                    styles.laserLine,
                    {
                      transform: [
                        {
                          translateY: laserAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [12, 268],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <LinearGradient
                    colors={['rgba(133, 82, 255, 0)', '#8552FF', 'rgba(133, 82, 255, 0)']}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.laserGradient}
                  />
                </Animated.View>

                <View style={styles.viewfinderCenter}>
                  <View style={styles.hudBadge}>
                    <Text style={styles.hudBadgeText}>{t('ocr_hud_label')}</Text>
                  </View>

                  {previewUri ? (
                    <Image
                      source={{ uri: previewUri }}
                      style={styles.previewImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.receiptSilhouette}>
                      <Ionicons name="receipt-outline" size={38} color="#8552FF" />
                      <View style={styles.barcodeLines}>
                        <View style={styles.barcodeLine} />
                        <View style={[styles.barcodeLine, { width: 42 }]} />
                        <View style={[styles.barcodeLine, { width: 68 }]} />
                      </View>
                    </View>
                  )}
                </View>
              </View>

              {/* Instruction or Error Banner */}
              {errorMsg ? (
                <View style={styles.errorCard}>
                  <Ionicons name="alert-circle" size={18} color="#DC2626" style={{ marginRight: 8 }} />
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : (
                <View style={styles.instructionCard}>
                  <Ionicons name="sparkles" size={18} color="#8552FF" style={{ marginRight: 8 }} />
                  <Text style={styles.instructionText}>{t('ocr_instruction')}</Text>
                </View>
              )}

              {/* Camera & Gallery Actions */}
              <View style={styles.actionsSection}>
                <TouchableOpacity
                  style={styles.primaryActionBtn}
                  onPress={handleTakePhoto}
                  activeOpacity={0.85}
                >
                  <Ionicons name="camera" size={20} color="#FFFFFF" style={{ marginRight: 10 }} />
                  <Text style={styles.primaryActionText}>{t('ocr_take_photo')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryActionBtn}
                  onPress={handleChooseFromGallery}
                  activeOpacity={0.85}
                >
                  <Ionicons name="images-outline" size={20} color="#8552FF" style={{ marginRight: 10 }} />
                  <Text style={styles.secondaryActionText}>{t('ocr_choose_gallery')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}

          {scanState === 'scanning' && (
            <View style={styles.scanningContainer}>
              <View style={styles.scanAnimationCard}>
                {previewUri && (
                  <Image
                    source={{ uri: previewUri }}
                    style={styles.scanningThumb}
                    resizeMode="cover"
                  />
                )}
                <ActivityIndicator size="large" color="#8552FF" style={{ marginBottom: 16 }} />
                <Text style={styles.scanStatusTitle}>{t('ocr_scanning_title')}</Text>
                {statusText ? (
                  <Text style={styles.scanStepText}>{statusText}</Text>
                ) : null}
                <Text style={styles.scanStatusDesc}>{t('ocr_scanning_desc')}</Text>
                <View style={styles.scanningPills}>
                  <View style={styles.scanPillItem}>
                    <Ionicons name="storefront-outline" size={15} color="#8552FF" />
                    <Text style={styles.scanPillText}>{t('ocr_step_merchant')}</Text>
                  </View>
                  <View style={styles.scanPillItem}>
                    <Ionicons name="calculator-outline" size={15} color="#8552FF" />
                    <Text style={styles.scanPillText}>{t('ocr_step_amount')}</Text>
                  </View>
                  <View style={styles.scanPillItem}>
                    <Ionicons name="pricetag-outline" size={15} color="#8552FF" />
                    <Text style={styles.scanPillText}>{t('ocr_step_category')}</Text>
                  </View>
                </View>
              </View>
            </View>
          )}
        </SafeAreaView>
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalGradient: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    paddingBottom: 12,
  },
  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langToggleContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    borderRadius: 18,
    padding: 3,
  },
  langTab: {
    paddingHorizontal: 10,
    paddingVertical: 5,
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
  headerTitleBox: {
    alignItems: 'center',
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#8552FF',
    fontWeight: '600',
    marginTop: 2,
  },
  viewfinderContainer: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  viewfinderFrame: {
    height: 296,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 20,
    marginTop: 8,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderColor: '#8552FF',
  },
  topLeft: {
    top: 14,
    left: 14,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 8,
  },
  topRight: {
    top: 14,
    right: 14,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 8,
  },
  bottomLeft: {
    bottom: 14,
    left: 14,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 8,
  },
  bottomRight: {
    bottom: 14,
    right: 14,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 8,
  },
  laserLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    zIndex: 10,
  },
  laserGradient: {
    width: '100%',
    height: '100%',
  },
  viewfinderCenter: {
    alignItems: 'center',
  },
  hudBadge: {
    backgroundColor: '#F4EDFF',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    marginBottom: 16,
  },
  hudBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8552FF',
    letterSpacing: 0.5,
  },
  receiptSilhouette: {
    width: 170,
    paddingVertical: 24,
    paddingHorizontal: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    alignItems: 'center',
  },
  previewImage: {
    width: 150,
    height: 175,
    borderRadius: 14,
  },
  barcodeLines: {
    alignItems: 'center',
    gap: 5,
    marginTop: 14,
  },
  barcodeLine: {
    height: 2.5,
    width: 60,
    backgroundColor: 'rgba(133, 82, 255, 0.3)',
    borderRadius: 1.5,
  },
  instructionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4EDFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 16,
  },
  instructionText: {
    flex: 1,
    fontSize: 13,
    color: '#0D0E15',
    lineHeight: 18,
    fontWeight: '500',
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 16,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#991B1B',
    lineHeight: 18,
    fontWeight: '600',
  },
  actionsSection: {
    marginTop: 20,
    gap: 12,
  },
  primaryActionBtn: {
    height: 54,
    borderRadius: 18,
    backgroundColor: '#8552FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryActionBtn: {
    height: 54,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#8552FF',
  },
  scanningContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  scanAnimationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
  },
  scanningThumb: {
    width: 84,
    height: 84,
    borderRadius: 14,
    marginBottom: 16,
  },
  scanStatusTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0D0E15',
    marginBottom: 6,
  },
  scanStepText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#8552FF',
    marginBottom: 8,
    textAlign: 'center',
  },
  scanStatusDesc: {
    fontSize: 13,
    color: '#666666',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  scanningPills: {
    width: '100%',
    gap: 10,
  },
  scanPillItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4EDFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    gap: 8,
  },
  scanPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0D0E15',
  },
});
