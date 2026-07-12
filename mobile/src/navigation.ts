import type { NavigatorScreenParams } from "@react-navigation/native";
import type { Recommendation, Shop } from "./api/client";

/** Screens reachable inside the Home tab's stack. */
export type RootStackParamList = {
  Discover: undefined;
  ShopDetail: { recommendation: Recommendation };
  Review: { shop?: Shop } | undefined;
  Saved: undefined;
  Profile: undefined;
};

/** Bottom tab bar — mirrors the prototype's bottom nav. */
export type TabParamList = {
  HomeTab: NavigatorScreenParams<RootStackParamList> | undefined;
  SavedTab: undefined;
  AddTab: undefined;
  ProfileTab: undefined;
};
