import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { AppProvider } from '../context/AppContext';
import { LanguageProvider } from '../context/LanguageContext';

export default function RootLayout() {
  return (
    <LanguageProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#F5ECFA' },
            gestureEnabled: true,
            animation: Platform.OS === 'android' ? 'ios_from_right' : 'default',
          }}
        >
          <Stack.Screen
            name="(tabs)"
            options={{
              animation: 'fade',
              animationDuration: 260,
              animationTypeForReplace: 'push',
              gestureEnabled: false,
            }}
          />
          <Stack.Screen
            name="login"
            options={{
              animation: 'fade',
              animationDuration: 260,
              animationTypeForReplace: 'pop',
              gestureEnabled: false,
            }}
          />
          <Stack.Screen name="income-setup" />
          <Stack.Screen name="rent-setup" />
          <Stack.Screen name="subscription-setup" />
          <Stack.Screen name="daily-limit-setup" />
          <Stack.Screen
            name="edit-profile"
            options={{
              presentation: 'transparentModal',
              animation: 'fade',
              animationDuration: 220,
            }}
          />
          <Stack.Screen name="who-owes-who" />
        </Stack>
      </AppProvider>
    </LanguageProvider>
  );
}
