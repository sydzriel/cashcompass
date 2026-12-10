import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Tabs, router } from 'expo-router';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLanguage } from '../../context/LanguageContext';

// Custom Floating Pill Tab Bar with Liquid Glass Effect
function CustomTabBar({ state, descriptors, emitter, navigateToTab, navigation }) {
  const { t } = useLanguage();

  if (!state?.routes) return null;

  return (
    <View style={styles.tabBarContainer}>
        <BlurView
          intensity={18}
          tint="light"
          style={styles.floatingBar}
        >
        <View style={styles.floatingBarInner}>
          {state.routes.map((route, index) => {
            const isFocused = state.index === index;

            const onPress = () => {
              const event = (emitter || navigation || descriptors?.[route.key]?.navigation)?.emit?.({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event?.defaultPrevented) {
                if (typeof navigateToTab === 'function') {
                  navigateToTab(route.key);
                } else if (navigation?.navigate) {
                  navigation.navigate(route.name);
                } else if (descriptors?.[route.key]?.navigation?.navigate) {
                  descriptors[route.key].navigation.navigate(route.name);
                } else {
                  router.navigate(route.name === 'index' ? '/' : `/${route.name}`);
                }
              }
            };

            let iconName = 'home';
            let label = t('tab_home');

            if (route.name === 'index') {
              iconName = isFocused ? 'home' : 'home-outline';
              label = t('tab_home');
            } else if (route.name === 'transactions') {
              iconName = isFocused ? 'swap-horizontal' : 'swap-horizontal-outline';
              label = t('tab_transactions');
            } else if (route.name === 'insights') {
              iconName = isFocused ? 'stats-chart' : 'stats-chart-outline';
              label = t('tab_insights');
            } else if (route.name === 'profile') {
              iconName = isFocused ? 'person' : 'person-outline';
              label = t('tab_profile');
            }

            return (
              <TouchableOpacity
                key={route.key}
                onPress={onPress}
                activeOpacity={0.8}
                style={[
                  styles.tabItem,
                  isFocused && styles.activeTabPill,
                ]}
              >
                <Ionicons
                  name={iconName}
                  size={21}
                  color={isFocused ? '#6D28D9' : '#555963'}
                />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[
                    styles.tabLabel,
                    { color: isFocused ? '#6D28D9' : '#555963' },
                    isFocused && styles.activeTabLabel,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </BlurView>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transactions' }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 16 : 10,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    alignItems: 'center',
    zIndex: 100,
  },
  floatingBar: {
    borderRadius: 32,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 390,
    borderWidth: 0,
  },
  floatingBarInner: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 24,
    marginHorizontal: 2,
  },
  activeTabPill: {
    backgroundColor: '#F4EDFF',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 3,
  },
  activeTabLabel: {
    fontWeight: '700',
  },
});