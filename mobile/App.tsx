import {
  Sora_400Regular,
  Sora_500Medium,
  Sora_600SemiBold,
  Sora_700Bold,
  useFonts,
} from "@expo-google-fonts/sora";
import { Ionicons } from "@expo/vector-icons";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import type { RootStackParamList, TabParamList } from "./src/navigation";
import { AuthScreen } from "./src/screens/AuthScreen";
import { DiscoverScreen } from "./src/screens/DiscoverScreen";
import { FeedScreen } from "./src/screens/FeedScreen";
import { LocationGateScreen } from "./src/screens/LocationGateScreen";
import { MapScreen } from "./src/screens/MapScreen";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { ReviewScreen } from "./src/screens/ReviewScreen";
import { CityCollectionScreen } from "./src/screens/CityCollectionScreen";
import { SavedScreen } from "./src/screens/SavedScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { DislikedShopsScreen } from "./src/screens/DislikedShopsScreen";
import { ShopDetailScreen } from "./src/screens/ShopDetailScreen";
import { SessionProvider, useSession } from "./src/state/session";
import { colors, fonts } from "./src/theme";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const stackScreenOptions = {
  headerStyle: { backgroundColor: colors.background },
  headerTitleStyle: { fontFamily: fonts.semibold, color: colors.text },
  headerTintColor: colors.accent,
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.background },
} as const;

function HomeStack() {
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="Discover" component={DiscoverScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ShopDetail" component={ShopDetailScreen} options={{ title: "" }} />
      <Stack.Screen name="Review" component={ReviewScreen} options={{ title: "", headerShown: false }} />
      <Stack.Screen name="Map" component={MapScreen} options={{ title: "Coffee near you" }} />
    </Stack.Navigator>
  );
}

function SavedStack() {
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="Saved" component={SavedScreen} options={{ headerShown: false }} />
      {/* Reviews open inside the tab you're in, so Back returns there (not to Home). */}
      <Stack.Screen name="Review" component={ReviewScreen} options={{ title: "", headerShown: false }} />
      <Stack.Screen
        name="CityCollection"
        component={CityCollectionScreen}
        options={({ route }) => ({ title: route.params.city })}
      />
    </Stack.Navigator>
  );
}

function ProfileStack() {
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="Profile" component={ProfileScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: "Settings" }} />
      <Stack.Screen
        name="DislikedShops"
        component={DislikedShopsScreen}
        options={{ title: "Shops you didn't like" }}
      />
      <Stack.Screen name="Review" component={ReviewScreen} options={{ title: "", headerShown: false }} />
    </Stack.Navigator>
  );
}

/** Big #c67c4e circle floating over the bar — the prototype's centered +. */
function AddButton({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.85 }]}
    >
      <Ionicons name="add" size={30} color="#ffffff" />
    </Pressable>
  );
}

function Tabs() {
  return (
    <Tab.Navigator
      // Back from a tab (e.g. after posting from +) returns to the tab you came
      // from, not always to Home.
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.track },
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeStack}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? "home" : "home-outline"} size={24} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="FeedTab"
        component={FeedScreen}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "chatbubble" : "chatbubble-outline"}
              size={24}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="AddTab"
        component={ReviewScreen}
        options={{
          tabBarButton: (props) => (
            <AddButton onPress={props.onPress ? () => props.onPress?.(undefined as never) : undefined} />
          ),
        }}
      />
      <Tab.Screen
        name="SavedTab"
        component={SavedStack}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? "bookmark" : "bookmark-outline"} size={24} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileStack}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? "person" : "person-outline"} size={24} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  addButton: {
    alignSelf: "center",
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -18,
    shadowColor: colors.accent,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
});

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
      <Tabs />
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
