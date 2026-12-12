import { Tabs } from "expo-router";
import { t } from "../../i18n/strings";

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: t("discover") }} />
      <Tabs.Screen name="friends" options={{ title: t("friends") }} />
      <Tabs.Screen name="messages" options={{ title: t("messages") }} />
      <Tabs.Screen name="profile" options={{ title: t("profile") }} />
    </Tabs>
  );
}
