import {
  Sora_400Regular,
  Sora_500Medium,
  Sora_600SemiBold,
  Sora_700Bold,
  useFonts,
} from "@expo-google-fonts/sora";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import type { RootStackParamList } from "./src/navigation";
import { AuthScreen } from "./src/screens/AuthScreen";
import { DiscoverScreen } from "./src/screens/DiscoverScreen";
import { LocationGateScreen } from "./src/screens/LocationGateScreen";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { ShopDetailScreen } from "./src/screens/ShopDetailScreen";
import { SessionProvider, useSession } from "./src/state/session";
import { colors, fonts } from "./src/theme";

const Stack = createNativeStackNavigator<RootStackParamList>();

function Root() {
  const { phase, location } = useSession();

  if (phase === "loading") {
    return (
      <View style={{ flex: 1, justifyContent: "center", backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (phase === "signedOut") return <AuthScreen />;
  if (phase === "needsOnboarding") return <OnboardingScreen />;
  // Ask for location right when Discover needs it (§8), not at launch.
  if (!location) return <LocationGateScreen />;

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTitleStyle: { fontFamily: fonts.semibold, color: colors.text },
          headerTintColor: colors.accent,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="Discover" component={DiscoverScreen} options={{ headerShown: false }} />
        <Stack.Screen name="ShopDetail" component={ShopDetailScreen} options={{ title: "" }} />
        <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: "" }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Sora_400Regular,
    Sora_500Medium,
    Sora_600SemiBold,
    Sora_700Bold,
  });
  if (!fontsLoaded) return null;

  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Root />
    </SessionProvider>
  );
}
