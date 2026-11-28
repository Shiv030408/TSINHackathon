import Foundation

struct APIFarmerSummary: Decodable {
    let id: String
    let name: String
    let nameEn: String?
    let province: String
    let householdSize: Int
    let cashOnHandTHB: Int
    let savingsTHB: Int
    let debtTHB: Int

    enum CodingKeys: String, CodingKey {
        case id, name, province
        case nameEn = "name_en"
        case householdSize = "household_size"
        case cashOnHandTHB = "cash_on_hand_thb"
        case savingsTHB = "savings_thb"
        case debtTHB = "debt_thb"
    }
}

struct APIInsightsResponse: Decodable {
    let cashflow6m: [APICashflowMonth]
    let suggestedMonthlySavingTHB: Int
    let cards: [APIInsightCard]
    let generatedAt: String
    let source: String

    enum CodingKeys: String, CodingKey {
        case cards, source
        case cashflow6m = "cashflow_6m"
        case suggestedMonthlySavingTHB = "suggested_monthly_saving_thb"
        case generatedAt = "generated_at"
    }
}

struct APICashflowMonth: Decodable {
    let month: String
    let incomeTHB: Int
    let expensesTHB: Int
    let balanceTHB: Int

    enum CodingKeys: String, CodingKey {
        case month
        case incomeTHB = "income_thb"
        case expensesTHB = "expenses_thb"
        case balanceTHB = "balance_thb"
    }

    var asCashflowMonth: CashflowMonth? {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.dateFormat = "yyyy-MM-dd"
        guard let date = formatter.date(from: month + "-01") else { return nil }
        return CashflowMonth(date: date, income: incomeTHB, expenses: expensesTHB, balance: balanceTHB)
    }
}

struct APIInsightCard: Decodable, Identifiable {
    let id: String
    let type: String
    let priority: Int
    let titleTH: String
    let bodyTH: String
    let titleEN: String
    let bodyEN: String
    let amountTHB: Int?
    let actionTH: String?
    let actionEN: String?

    enum CodingKeys: String, CodingKey {
        case id, type, priority
        case titleTH = "title_th"
        case bodyTH = "body_th"
        case titleEN = "title_en"
        case bodyEN = "body_en"
        case amountTHB = "amount_thb"
        case actionTH = "action_th"
        case actionEN = "action_en"
    }
}

struct APIAffordabilityRequest: Encodable {
    let item: String
    let costTHB: Int
    enum CodingKeys: String, CodingKey { case item; case costTHB = "cost_thb" }
}

struct APIAffordabilityResult: Decodable {
    let item: String
    let costTHB: Int
    let verdict: String
    let bestMonthToBuy: String?
    let reasoningTH: String
    let reasoningEN: String

    enum CodingKeys: String, CodingKey {
        case item, verdict
        case costTHB = "cost_thb"
        case bestMonthToBuy = "best_month_to_buy"
        case reasoningTH = "reasoning_th"
        case reasoningEN = "reasoning_en"
    }
}

enum HarvestLensAPI {
    static let farmerID = "demo-somchai"

    private static func endpointURL(_ path: String) throws -> URL {
        let configured = ProcessInfo.processInfo.environment["HARVESTLENS_API_URL"]
            ?? Bundle.main.object(forInfoDictionaryKey: "HARVESTLENS_API_URL") as? String
            ?? "https://harvestlens-api-3rqn.onrender.com"
        guard let baseURL = URL(string: configured.trimmingCharacters(in: CharacterSet(charactersIn: "/"))),
              let url = URL(string: path, relativeTo: baseURL)?.absoluteURL else {
            throw URLError(.badURL)
        }
        return url
    }

    static func dashboard() async throws -> (APIFarmerSummary, APIInsightsResponse) {
        async let farmer: APIFarmerSummary = get("/farmers/\(farmerID)/summary")
        async let insights: APIInsightsResponse = get("/insights/\(farmerID)")
        return try await (farmer, insights)
    }

    static func affordability(item: String, cost: Int) async throws -> APIAffordabilityResult {
        try await post("/insights/\(farmerID)/afford", body: APIAffordabilityRequest(item: item, costTHB: cost))
    }

    private static func get<T: Decodable>(_ path: String) async throws -> T {
        var request = URLRequest(url: try endpointURL(path))
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let (data, response) = try await URLSession.shared.data(for: request)
        return try decode(T.self, data: data, response: response)
    }

    private static func post<T: Decodable, Body: Encodable>(_ path: String, body: Body) async throws -> T {
        var request = URLRequest(url: try endpointURL(path))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)
        let (data, response) = try await URLSession.shared.data(for: request)
        return try decode(T.self, data: data, response: response)
    }

    private static func decode<T: Decodable>(_ type: T.Type, data: Data, response: URLResponse) throws -> T {
        guard let response = response as? HTTPURLResponse, (200..<300).contains(response.statusCode) else {
            throw URLError(.badServerResponse)
        }
        return try JSONDecoder().decode(type, from: data)
    }
}
