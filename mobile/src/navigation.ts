import type { NavigatorScreenParams } from "@react-navigation/native";
import type { Recommendation, Shop } from "./api/client";

/** Screens reachable inside the Home tab's stack. */
export type RootStackParamList = {
  Discover: undefined;
  ShopDetail: { recommendation: Recommendation };
  Review: { shop?: Shop } | undefined;
  Map: undefined;
  Neighborhoods: undefined;
  Saved: undefined;
  CityCollection: { city: string };
  Profile: undefined;
  Settings: undefined;
};

/**
 * Bottom tab bar — mirrors the prototype's bottom nav exactly:
 * home · chat (community feed) · big centered + · bookmark · person.
 */
export type TabParamList = {
  HomeTab: NavigatorScreenParams<RootStackParamList> | undefined;
  FeedTab: undefined;
  AddTab: undefined;
  SavedTab: undefined;
  ProfileTab: undefined;
};
