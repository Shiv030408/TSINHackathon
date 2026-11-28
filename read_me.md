# Open HarvestLens in Xcode

This guide opens the full HarvestLens mobile app from the repository, including the other contributors' code.

## 1. Open the iOS workspace

In Terminal, go to the app folder and open the **workspace**:

```bash
cd "/Users/naphatchudsuwan/Codes/Codex Hackathon/TSINHackathon/app"
open ios/HarvestLens.xcworkspace
```

Use `HarvestLens.xcworkspace`, not `HarvestLens.xcodeproj`. The workspace includes the CocoaPods libraries that the app needs.

If you cloned the repository to another location, replace the path in the `cd` command with your clone's `app` folder.

## 2. Select a simulator

In Xcode's toolbar, open the run destination menu beside the **HarvestLens** scheme and choose an iPhone simulator. If no simulator is listed, open **Xcode > Settings > Platforms** and install an iOS Simulator runtime.

## 3. Build and run

Press **⌘R** (or click the triangular Run button in the upper-left toolbar). The first build can take several minutes. Xcode should launch the selected simulator and install HarvestLens.

For a clean rebuild, choose **Product > Clean Build Folder** (hold **Option** to reveal it, or press **⇧⌘K**), then press **⌘R** again.

## Alternative: run from Terminal

From the `app` folder, Expo can build, install, and launch the app on the selected/default iOS simulator:

```bash
npm ci
npx expo run:ios
```

If native iOS dependencies need to be refreshed, run `npx pod-install` from the `app` folder, then rebuild in Xcode.

## If the app shows a React Native error screen

For a development build, Metro must serve the JavaScript bundle. In a Terminal window at the `app` folder, run:

```bash
npx expo start --clear
```

Leave Metro running, then reload the app in the simulator with **⌘R**. After installing or changing a native dependency (for example AsyncStorage), rebuild and reinstall the iOS app with **⌘R** in Xcode; reloading JavaScript alone does not update the native app binary.
