import type { Recommendation } from "./api/client";

export type RootStackParamList = {
  Discover: undefined;
  ShopDetail: { recommendation: Recommendation };
  Profile: undefined;
};
