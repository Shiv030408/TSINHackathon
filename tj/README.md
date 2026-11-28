# TJ — HarvestLens iOS app

Native SwiftUI client for the existing HarvestLens API. The Xcode project and all TJ-owned source stay in this folder.

## Open and run

Open `HarvestLens.xcodeproj`, select the **HarvestLens** scheme and an iPhone simulator, then press **Run**. The app targets iOS 17 and newer.

The client talks to the **public Render API** at `https://harvestlens-api-3rqn.onrender.com` (no laptop backend). It reads `GET /farmers/demo-somchai/summary`, `GET /insights/demo-somchai`, and `POST /insights/demo-somchai/afford`, using the snake_case response fields in `shared/contracts.md`. It falls back to bundled demo data if the API is unavailable.

Override with `HARVESTLENS_API_URL` in the Xcode scheme only if you need a different HTTPS host.
