import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Tabs, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLanguage } from '../../context/LanguageContext';

const TAB_TRANSITION_SPEC = {
  animation: 'timing',
  config: {
    duration: 240,
    easing: Easing.out(Easing.cubic),
  },
};

const tabSceneStyleInterpolator = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({
      inputRange: [-1, 0, 1],
      outputRange: [0, 1, 0],
    }),
    transform: [
      {
        translateX: current.progress.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [-24, 0, 24],
        }),
      },
    ],
  },
});

function TabItemButton({ isFocused, iconName, label, onPress, showStaticPill }) {
  const [iconScale] = useState(() => new Animated.Value(isFocused ? 1.06 : 1));

  useEffect(() => {
    Animated.spring(iconScale, {
      toValue: isFocused ? 1.06 : 1,
      tension: 220,
      friction: 18,
      useNativeDriver: true,
    }).start();
  }, [isFocused, iconScale]);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[
        styles.tabItem,
        showStaticPill && isFocused && styles.activeTabPill,
      ]}
    >
      <Animated.View style={{ transform: [{ scale: iconScale }] }}>
        <Ionicons
          name={iconName}
          size={21}
          color={isFocused ? '#8552FF' : '#555963'}
        />
      </Animated.View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={[
          styles.tabLabel,
          { color: isFocused ? '#8552FF' : '#555963' },
          isFocused && styles.activeTabLabel,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// Custom Floating Pill Tab Bar with Liquid Glass Effect
function CustomTabBar({ state, descriptors, emitter, navigateToTab, navigation }) {
  const { t } = useLanguage();
  const [barWidth, setBarWidth] = useState(0);
  const [pillTranslateX] = useState(() => new Animated.Value(0));
  const hasMeasuredRef = useRef(false);

  const routeCount = state?.routes?.length || 1;
  const activeIndex = state?.index ?? 0;

  useEffect(() => {
    if (!barWidth || !hasMeasuredRef.current) return;
    const slotWidth = Math.max(0, barWidth - 16) / routeCount;
    Animated.spring(pillTranslateX, {
      toValue: activeIndex * slotWidth,
      tension: 190,
      friction: 22,
      useNativeDriver: true,
    }).start();
  }, [activeIndex, barWidth, routeCount, pillTranslateX]);

  if (!state?.routes) return null;

  const slotWidth = Math.max(0, barWidth - 16) / routeCount;
  const pillWidth = Math.max(0, slotWidth - 4);
  const showAnimatedPill = barWidth > 0 && pillWidth > 0;

  const handleBarLayout = (event) => {
    const nextWidth = event.nativeEvent.layout.width;
    if (!nextWidth) return;
    const nextSlotWidth = Math.max(0, nextWidth - 16) / routeCount;
    if (!hasMeasuredRef.current || Math.abs(nextWidth - barWidth) > 0.5) {
      pillTranslateX.setValue(activeIndex * nextSlotWidth);
      hasMeasuredRef.current = true;
    }
    setBarWidth(nextWidth);
  };

  return (
    <View style={styles.tabBarContainer}>
      <BlurView
        intensity={18}
        tint="light"
        style={styles.floatingBar}
      >
        <View style={styles.floatingBarInner} onLayout={handleBarLayout}>
          {showAnimatedPill && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.slidingPill,
                {
                  width: pillWidth,
                  transform: [{ translateX: pillTranslateX }],
                },
              ]}
            />
          )}
          {state.routes.map((route, index) => {
            const isFocused = activeIndex === index;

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
              <TabItemButton
                key={route.key}
                isFocused={isFocused}
                iconName={iconName}
                label={label}
                onPress={onPress}
                showStaticPill={!showAnimatedPill}
              />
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
        animation: 'shift',
        sceneStyle: { backgroundColor: '#F5ECFA' },
        transitionSpec: TAB_TRANSITION_SPEC,
        sceneStyleInterpolator: tabSceneStyleInterpolator,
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
    position: 'relative',
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
  },
  slidingPill: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 10,
    borderRadius: 24,
    backgroundColor: '#F4EDFF',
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