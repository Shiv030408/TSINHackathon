# iOS Simulator — are you on the new bundle?

Onboarding (**#42**) and Apple HIG chrome (**#43**) are on `main`. If Simulator still looks like the old app, you are almost certainly on a **stale Metro bundle**, an **old git checkout**, or the **wrong project** (`tj/` native Swift vs Expo).

## Quick fix

```bash
./scripts/run-ios-sim.sh
# when Metro is up → press  i
```

That script hard-resets to `origin/main`, writes `app/.env` to the Render API, clears `.expo`, reinstalls, and starts `npx expo start -c`.

## SHAs that must be ancestors of `HEAD`

| PR | Full SHA | Subject |
|---|---|---|
| **#42** onboarding | `454445e691fee65cf5311934b1bf34a80826b585` | Extend first-launch onboarding: Welcome + Somchai demo → crops → tabs |
| **#43** Apple UI | `6d773833e2900c7344d5acd1055253b8fdf06a69` | T1: Apple HIG visual redesign (theme + shell chrome) |

```bash
git merge-base --is-ancestor 454445e691fee65cf5311934b1bf34a80826b585 HEAD && echo 'ok #42'
git merge-base --is-ancestor 6d773833e2900c7344d5acd1055253b8fdf06a69 HEAD && echo 'ok #43'
```

## Files that MUST change the UI (if these match main and you still see old UI → wrong bundle)

| File | What you should see |
|---|---|
| `app/src/i18n/en.ts` | `welcomeTitle: "Let's set up your farm."` |
| `app/app/(onboarding)/index.tsx` | Welcome screen: demo + find farm CTAs |
| `app/app/_layout.tsx` | Gate: `!completed` → `Redirect` to `/(onboarding)` |
| `app/src/theme.ts` | `bg: '#F2F2F7'`, `glassFill`, SF/system-first fonts |
| `app/app/(tabs)/_layout.tsx` | Glass tab bar on iOS, 17pt header titles |

## You're on an **old bundle** if you do **not** see

1. **Welcome title** (English): **Let's set up your farm.**  
   - Buttons: **Explore demo farm** / **Find my farm**  
   - Flow: Welcome → demo|find → crops → confirm → tabs  
2. **Apple chrome** after onboarding:  
   - Grouped light-gray background (`#F2F2F7`), not a heavy cream/green “premium” wash  
   - Soft glass-ish iOS tab bar  
   - System / SF-like type (DM Sans when fonts load); no serif display hero  
   - Hairline separators, continuous card corners  

Also old if: first screen is already Home tabs with no Welcome (and you never finished onboarding on this Simulator) — or you opened **Xcode → `tj/HarvestLens.xcodeproj`** (native Swift client; no Expo onboarding / Apple redesign).

## Expo identity (this repo’s Expo app — not a second package)

From `app/app.json`:

| Field | Value |
|---|---|
| `expo.name` | `HarvestLens` |
| `expo.slug` | `harvestlens` |
| `expo.scheme` | `harvestlens` |
| `ios.bundleIdentifier` | *(unset — Expo Go / CNG)* |

Nothing here points at a different npm package. Confusion sources:

- **`tj/`** — separate native iOS app named HarvestLens in the Simulator home screen  
- Stale **Metro** / Expo Go cache (fix: `npx expo start -c`, delete `app/.expo`)  
- Dirty / behind **git** branch (fix: script above)  
- Completed onboarding flag still set → Welcome skipped (clear AsyncStorage keys above, or erase Simulator)

## After Welcome — re-test onboarding

```ts
import AsyncStorage from '@react-native-async-storage/async-storage';
await AsyncStorage.multiRemove([
  '@harvestlens/onboarding_completed',
  '@harvestlens/onboarding_profile',
]);
```

Or erase the Simulator / clear Expo Go data for HarvestLens.
