// The app's screens read safe-area insets; tests have no device, so use the library's own mock.
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

// The header's bag and inbox icons load their own counts. Screen tests don't need them; their own tests use the real ones.
jest.mock("@/components/bag-button", () => ({ BagButton: () => null }));
jest.mock("@/components/inbox-button", () => ({ InboxButton: () => null }));

// Signing in remembers the profile on the device; tests have no device storage, so use the library's own mock.
jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
