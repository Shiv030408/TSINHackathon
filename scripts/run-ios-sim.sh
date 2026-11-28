#!/usr/bin/env bash
# Hard-reset Expo iOS Simulator to latest origin/main (onboarding #42 + Apple UI #43).
# Run from anywhere; must be executed on a Mac with Xcode Simulator + Expo Go (or press `i`).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

RENDER_URL="https://harvestlens-api-3rqn.onrender.com"

echo "==> Fetching origin/main"
git fetch origin main

echo "==> Hard reset to origin/main (discards local commits + dirty tree)"
git checkout main
git reset --hard origin/main
git clean -fd --exclude=app/.env --exclude=api/.env --exclude=.env

echo "==> Writing app/.env → Render API"
cat > app/.env <<EOF
# Written by scripts/run-ios-sim.sh — do not commit
EXPO_PUBLIC_API_URL=${RENDER_URL}
EXPO_PUBLIC_USE_MOCKS=false
EOF

echo "==> Clearing Expo / Metro caches"
rm -rf app/.expo .expo
rm -rf app/node_modules/.cache 2>/dev/null || true
# Watchman (if installed) can pin an old tree
if command -v watchman >/dev/null 2>&1; then
  watchman watch-del-all >/dev/null 2>&1 || true
fi

echo "==> npm install (app/)"
cd app
npm install

HEAD_SHA="$(git -C "$ROOT" rev-parse --short HEAD)"
echo ""
echo "=============================================="
echo "  HarvestLens Expo — fresh main @ ${HEAD_SHA}"
echo "=============================================="
echo ""
echo "  You MUST run the Expo app (this folder), NOT the"
echo "  native Swift project under tj/ (Xcode)."
echo ""
echo "  When Metro starts:"
echo "    1. Press  i  to open iOS Simulator"
echo "    2. Or scan the QR with Expo Go"
echo ""
echo "  You're on the NEW bundle when you see:"
echo "    • Welcome title: Let's set up your farm."
echo "    • Apple chrome: light gray #F2F2F7 bg, glass tab bar"
echo ""
echo "  If Welcome is missing: clear AsyncStorage keys"
echo "    @harvestlens/onboarding_completed"
echo "    @harvestlens/onboarding_profile"
echo "  (Simulator → Device → Erase All Content, or Expo Go clear data)"
echo ""
echo "  Checklist: docs/ios-sim-checklist.md"
echo "=============================================="
echo ""

exec npx expo start -c
