// The app's screens read safe-area insets; tests have no device, so use the library's own mock.
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

// The header's bag icon loads its own count. Screen tests don't need it; bag-button-test uses the real one.
jest.mock("@/components/bag-button", () => ({ BagButton: () => null }));
