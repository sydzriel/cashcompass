import {
  InputAccessoryView,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLanguage } from '../context/LanguageContext';

export const DEFAULT_NUMERIC_ACCESSORY_ID = 'cashcompass-numeric-done';

export function getNumericAccessoryId(id = DEFAULT_NUMERIC_ACCESSORY_ID) {
  return Platform.OS === 'ios' ? id : undefined;
}

export default function NumericKeyboardAccessory({
  nativeID = DEFAULT_NUMERIC_ACCESSORY_ID,
  accentColor = '#8552FF',
}) {
  const { language } = useLanguage();

  if (Platform.OS !== 'ios') {
    return null;
  }

  const doneLabel = language === 'BM' ? 'Selesai' : 'Done';

  return (
    <InputAccessoryView nativeID={nativeID}>
      <View style={styles.toolbar}>
        <TouchableOpacity
          onPress={() => Keyboard.dismiss()}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
          style={styles.doneButton}
          accessibilityRole="button"
          accessibilityLabel={doneLabel}
        >
          <Text style={[styles.doneText, { color: accentColor }]}>{doneLabel}</Text>
        </TouchableOpacity>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: '#F8FAFC',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
    paddingHorizontal: 16,
    height: 44,
  },
  doneButton: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  doneText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#8552FF',
  },
});
