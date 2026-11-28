# TJ — HarvestLens iOS app

Native SwiftUI client for the existing HarvestLens API. The Xcode project and all TJ-owned source stay in this folder.

## Open and run

Open `HarvestLens.xcodeproj`, select the **HarvestLens** scheme and an iPhone simulator, then press **Run**. The app targets iOS 17 and newer.

Start the shared API from the repository root in another terminal:

```bash
cd api
python3 -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The iOS client reads `GET /farmers/demo-somchai/summary`, `GET /insights/demo-somchai`, and `POST /insights/demo-somchai/afford`, using the snake_case response fields in `shared/contracts.md`. It falls back to bundled demo data if the API is unavailable.

The default API URL is `http://127.0.0.1:8000`, which works from an iOS simulator when the API is running on this Mac. For a physical iPhone or a deployed API, set the `HARVESTLENS_API_URL` environment variable in the Xcode scheme to the API's reachable HTTPS URL (or the Mac's LAN address for local development).
