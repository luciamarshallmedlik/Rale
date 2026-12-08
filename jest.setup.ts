// The app's screens read safe-area insets; tests have no device, so use the library's own mock.
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
