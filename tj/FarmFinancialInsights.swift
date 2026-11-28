import Foundation

struct FarmSnapshot {
    let farmerName: String
    let cashOnHand: Int
    let savings: Int
    let debt: Int
    let monthlyIncome: Int
    let monthlyExpenses: Int
    let upcomingExpenses: [UpcomingExpense]
    let harvests: [Harvest]
    let marketPrices: [MarketPrice]

    static func demo(calendar: Calendar = .current) -> FarmSnapshot {
        let now = Date()
        let start = calendar.date(from: calendar.dateComponents([.year, .month], from: now)) ?? now
        func month(_ offset: Int, day: Int = 15) -> Date {
            let date = calendar.date(byAdding: .month, value: offset, to: start) ?? start
            return calendar.date(byAdding: .day, value: day - 1, to: date) ?? date
        }
        return FarmSnapshot(
            farmerName: "สมชาย ใจดี", cashOnHand: 8_200, savings: 15_000, debt: 45_000,
            monthlyIncome: 0, monthlyExpenses: 8_800,
            upcomingExpenses: [
                UpcomingExpense(label: "ค่าปุ๋ย", amount: 4_500, dueDate: month(1, day: 10)),
                UpcomingExpense(label: "ค่าเทอมลูก", amount: 18_000, dueDate: month(2, day: 5)),
                UpcomingExpense(label: "คืนเงินกู้", amount: 7_000, dueDate: month(2, day: 20))
            ],
            harvests: [Harvest(crop: "ข้าวหอมมะลิ", income: 87_000, date: month(1))],
            marketPrices: [
                MarketPrice(crop: "ข้าวหอมมะลิ", pricePerKg: 14.50, date: month(1)),
                MarketPrice(crop: "ข้าวหอมมะลิ", pricePerKg: 14.10, date: month(2)),
                MarketPrice(crop: "มันสำปะหลัง", pricePerKg: 2.80, date: month(1))
            ]
        )
    }
}

struct UpcomingExpense { let label: String; let amount: Int; let dueDate: Date }
struct Harvest { let crop: String; let income: Int; let date: Date }
struct MarketPrice { let crop: String; let pricePerKg: Double; let date: Date }

struct CashflowMonth: Identifiable {
    let date: Date
    let income: Int
    let expenses: Int
    let balance: Int
    var id: Date { date }
}

struct Affordability {
    enum Verdict { case yes, wait, no }
    let verdict: Verdict
    let month: Date?
    let message: String
}

struct FarmFinancialInsights {
    let farm: FarmSnapshot
    let calendar: Calendar

    init(farm: FarmSnapshot = .demo(), calendar: Calendar = .current) {
        self.farm = farm
        self.calendar = calendar
    }

    var cashflow: [CashflowMonth] {
        let now = Date()
        let current = calendar.date(from: calendar.dateComponents([.year, .month], from: now)) ?? now
        var balance = farm.cashOnHand
        return (1...6).compactMap { offset in
            guard let month = calendar.date(byAdding: .month, value: offset, to: current) else { return nil }
            let income = farm.monthlyIncome + farm.harvests.filter { calendar.isDate($0.date, equalTo: month, toGranularity: .month) }.reduce(0) { $0 + $1.income }
            let expenses = farm.monthlyExpenses + farm.upcomingExpenses.filter { calendar.isDate($0.dueDate, equalTo: month, toGranularity: .month) }.reduce(0) { $0 + $1.amount }
            balance += income - expenses
            return CashflowMonth(date: month, income: income, expenses: expenses, balance: balance)
        }
    }

    var reserve: Int { farm.monthlyExpenses }
    var nextLargeExpense: UpcomingExpense? { farm.upcomingExpenses.max { $0.amount < $1.amount } }

    var savingsGoal: Int {
        guard let expense = nextLargeExpense else { return Int(ceil(Double(reserve) * 0.1)) }
        let months = max(1, calendar.dateComponents([.month], from: Date(), to: expense.dueDate).month ?? 1)
        return max(0, Int(ceil(Double(expense.amount + reserve - farm.cashOnHand - farm.savings) / Double(months))))
    }

    var bestPrices: [MarketPrice] {
        Dictionary(grouping: farm.marketPrices, by: \.crop).compactMap { $0.value.max { $0.pricePerKg < $1.pricePerKg } }
    }

    func affordability(item: String, cost: Int) -> Affordability {
        let liquid = farm.cashOnHand + farm.savings
        if liquid - cost >= reserve {
            return Affordability(verdict: .yes, month: cashflow.first?.date, message: "You can buy it and keep about ฿\(reserve.formatted()) in reserve.")
        }
        var available = liquid
        for month in cashflow {
            available += month.income - month.expenses
            if available - cost >= reserve {
                return Affordability(verdict: .wait, month: month.date, message: "The forecast leaves about ฿\(reserve.formatted()) in reserve after this purchase.")
            }
        }
        return Affordability(verdict: .no, month: nil, message: "The six-month outlook does not support this purchase while keeping a cash reserve.")
    }
}
