import { registerRootComponent } from "expo";
import { Platform } from "react-native";
import App from "./App";
if (Platform.OS === "web" && typeof document !== "undefined") {
  document.documentElement.lang = "ar-SA";
  document.documentElement.dir = "rtl";
}
registerRootComponent(App);
