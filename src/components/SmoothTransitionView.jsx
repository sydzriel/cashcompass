import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';

/**
 * SmoothTransitionView
 * Subtle opacity + upward glide animation whenever `transitionKey` changes.
 */
export default function SmoothTransitionView({ transitionKey, children, style = undefined }) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [translateY] = useState(() => new Animated.Value(0));
  const prevKeyRef = useRef(transitionKey);

  useEffect(() => {
    if (prevKeyRef.current === transitionKey) return;
    prevKeyRef.current = transitionKey;

    opacity.setValue(0.25);
    translateY.setValue(8);

    const useNative = Platform.OS !== 'web';
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
    ]).start();
  }, [transitionKey, opacity, translateY]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
