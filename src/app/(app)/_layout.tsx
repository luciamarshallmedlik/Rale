import { Tabs } from "expo-router/js-tabs";
import { type ColorValue, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, type IconName } from "@/components/icon";
import { SellTabButton } from "@/components/sell-tab-button";
import { colors, fonts, WIDE_SCREEN } from "@/constants/theme";

// Screens that live inside the tabs but have no tab button. (`href: null` would turn the route off entirely.)
const NO_BUTTON = { display: "none" } as const;

function tabIcon(name: IconName) {
  return function TabIcon({ color }: { color: ColorValue }) {
    return <Icon name={name} size={22} color={color} />;
  };
}

// As in the prototype, Settings sits at the bottom of the sidebar.
const PINNED_TO_BOTTOM = { marginTop: "auto" } as const;

export default function AppLayout() {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const insets = useSafeAreaInsets();
  const bottomSpace = Math.max(insets.bottom - 14, 8);

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarPosition: isWide ? "left" : "bottom",
        tabBarVariant: isWide ? "material" : "uikit",
        tabBarLabelPosition: "below-icon",
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.navInactive,
        tabBarActiveBackgroundColor: isWide ? colors.selected : undefined,
        tabBarLabelStyle: { fontFamily: fonts.body, fontSize: isWide ? 11 : 10 },
        // On phones, tall enough that the blue Sell square has room above and below, with only a little
        // space under the icons: the iPhone home bar overlaps part of its safe area, so not all of it is needed.
        tabBarStyle: {
          ...(isWide ? null : { height: 64 + bottomSpace, paddingTop: 8, paddingBottom: bottomSpace }),
          backgroundColor: colors.background,
          borderTopColor: colors.line,
          borderRightColor: colors.line,
        },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="shop" options={{ title: "Shop", tabBarIcon: tabIcon("shop") }} />
      <Tabs.Screen name="inspiration" options={{ title: "Inspiration", tabBarIcon: tabIcon("inspiration") }} />
      <Tabs.Screen name="film" options={{ title: "Sell", tabBarButton: SellTabButton }} />
      <Tabs.Screen name="wardrobe" options={{ title: "Wardrobe", tabBarIcon: tabIcon("wardrobe") }} />
      <Tabs.Screen name="sell" options={{ title: "Sell", tabBarIcon: tabIcon("sell") }} />
      <Tabs.Screen
        name="settings"
        options={{ title: "Settings", tabBarIcon: tabIcon("settings"), tabBarItemStyle: isWide ? PINNED_TO_BOTTOM : NO_BUTTON }}
      />
      <Tabs.Screen name="index" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="creators" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="profile/[username]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="edit-profile" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="listing/[id]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="bag" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="checkout/[sellerId]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="order/[id]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="payouts" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="inbox" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="sale/[id]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="purchases" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="make-offer/[listingId]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="offer/[id]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="conversation/[id]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="report-problem/[orderId]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="dispute/[orderId]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="seller-kind" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="tax-details" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="blocked-accounts" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="account" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="addresses" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="payment-methods" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="delete-account" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="report" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="new-post" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="post/[id]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="campaign/[id]" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="brand-verification" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="my-data" options={{ tabBarItemStyle: NO_BUTTON }} />
      <Tabs.Screen name="return/[orderId]" options={{ tabBarItemStyle: NO_BUTTON }} />
    </Tabs>
  );
}
