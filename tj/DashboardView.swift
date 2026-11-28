import SwiftUI

private enum Palette {
    static let ink = Color(red: 0.11, green: 0.17, blue: 0.11)
    static let green = Color(red: 0.18, green: 0.42, blue: 0.23)
    static let pale = Color(red: 0.84, green: 0.92, blue: 0.84)
    static let canvas = Color(red: 0.95, green: 0.97, blue: 0.93)
    static let muted = Color(red: 0.38, green: 0.44, blue: 0.36)
    static let orange = Color(red: 0.76, green: 0.47, blue: 0.10)
}

struct DashboardView: View {
    @State private var english = false
    @State private var item = "รถไถเดินตาม"
    @State private var cost = "45000"
    @State private var result: Affordability?
    @State private var remoteFarmer: APIFarmerSummary?
    @State private var remoteInsights: APIInsightsResponse?
    @State private var checkingAffordability = false
    private let insights = FarmFinancialInsights()
    private var farm: FarmSnapshot {
        guard let remoteFarmer else { return insights.farm }
        let demo = insights.farm
        return FarmSnapshot(farmerName: remoteFarmer.name, cashOnHand: remoteFarmer.cashOnHandTHB,
                            savings: remoteFarmer.savingsTHB, debt: remoteFarmer.debtTHB,
                            monthlyIncome: demo.monthlyIncome, monthlyExpenses: demo.monthlyExpenses,
                            upcomingExpenses: demo.upcomingExpenses, harvests: demo.harvests,
                            marketPrices: demo.marketPrices)
    }
    private var displayedCashflow: [CashflowMonth] {
        guard let rows = remoteInsights?.cashflow6m.compactMap(\.asCashflowMonth), !rows.isEmpty else {
            return insights.cashflow
        }
        return rows
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    header
                    summary
                    cashflowSection
                    insightSection
                    affordabilitySection
                    Text(english ? "Demo data · Not connected to live farm records" : "ข้อมูลตัวอย่าง · ยังไม่ได้เชื่อมต่อข้อมูลฟาร์มจริง")
                        .font(.footnote).foregroundStyle(Palette.muted).frame(maxWidth: .infinity).padding(.top, 4)
                }
                .padding(.horizontal, 20).padding(.top, 12).padding(.bottom, 32)
            }
            .background(Palette.canvas.ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
        }
        .tint(Palette.green)
        .environment(\.locale, Locale(identifier: english ? "en" : "th"))
        .task { await loadDashboard() }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Label("HarvestLens", systemImage: "leaf.fill").font(.subheadline.weight(.bold)).foregroundStyle(Palette.green)
                Spacer()
                Button(english ? "ไทย" : "EN") { withAnimation { english.toggle(); result = nil } }
                    .font(.subheadline.weight(.semibold)).padding(.horizontal, 14).padding(.vertical, 8)
                    .background(Palette.pale, in: Capsule())
                    .accessibilityLabel(english ? "Switch to Thai" : "Switch to English")
            }
            Text(english ? "Hello, \(remoteFarmer?.nameEn ?? "Somchai")" : "สวัสดี \(remoteFarmer?.name ?? "คุณสมชาย")")
                .font(.system(size: 28, weight: .bold, design: .rounded)).foregroundStyle(Palette.ink)
            Text(english ? "Your farm money at a glance" : "สรุปการเงินฟาร์มของคุณ")
                .font(.subheadline).foregroundStyle(Palette.muted)
            Label(english ? (remoteFarmer == nil ? "Demo mode · API unavailable" : "Connected to HarvestLens API")
                          : (remoteFarmer == nil ? "โหมดตัวอย่าง · ยังเชื่อมต่อ API ไม่ได้" : "เชื่อมต่อ HarvestLens API แล้ว"),
                  systemImage: remoteFarmer == nil ? "wifi.slash" : "checkmark.icloud.fill")
                .font(.caption).foregroundStyle(Palette.muted)
        }
    }

    private var summary: some View {
        VStack(spacing: 12) {
            HStack(spacing: 12) {
                amountCard(english ? "Cash on hand" : "เงินสด", farm.cashOnHand, icon: "banknote.fill")
                amountCard(english ? "Savings" : "เงินออม", farm.savings, icon: "building.columns.fill")
            }
            HStack {
                Label(english ? "Outstanding debt" : "หนี้คงเหลือ", systemImage: "arrow.down.left.circle")
                    .font(.subheadline).foregroundStyle(Palette.muted)
                Spacer()
                Text(baht(farm.debt)).font(.headline.weight(.bold)).foregroundStyle(Palette.ink)
            }.padding(16).cardStyle()
        }
    }

    private func amountCard(_ title: String, _ amount: Int, icon: String) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Image(systemName: icon).font(.title3).foregroundStyle(Palette.green)
            Text(title).font(.caption.weight(.medium)).foregroundStyle(Palette.muted)
            Text(baht(amount)).font(.system(size: 21, weight: .bold, design: .rounded))
                .foregroundStyle(Palette.ink).minimumScaleFactor(0.75).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading).padding(16)
        .background(Palette.pale, in: RoundedRectangle(cornerRadius: 18))
    }

    private var cashflowSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle(english ? "Six-month cash flow" : "กระแสเงินสด 6 เดือน", subtitle: english ? "Projected income and expenses" : "ประมาณการรายรับและรายจ่าย")
            VStack(spacing: 14) {
                HStack(spacing: 16) {
                    legend(english ? "Income" : "รายรับ", color: Palette.green)
                    legend(english ? "Expenses" : "รายจ่าย", color: Palette.orange)
                }.frame(maxWidth: .infinity, alignment: .leading)
                ForEach(displayedCashflow) { month in
                    VStack(alignment: .leading, spacing: 7) {
                        HStack {
                            Text(month.date.formatted(.dateTime.month(.abbreviated).year())).font(.subheadline.weight(.semibold))
                            Spacer()
                            Text((english ? "Balance " : "คงเหลือ ") + baht(month.balance)).font(.caption.weight(.medium)).foregroundStyle(Palette.muted)
                        }
                        flowBar(label: english ? "In" : "เข้า", value: month.income, color: Palette.green)
                        flowBar(label: english ? "Out" : "ออก", value: month.expenses, color: Palette.orange)
                    }
                }
                Text(english ? "Closing balance is cumulative cash after each month." : "ยอดคงเหลือคือเงินสดสะสมหลังจบแต่ละเดือน")
                    .font(.caption).foregroundStyle(Palette.muted).frame(maxWidth: .infinity, alignment: .leading)
            }.padding(16).cardStyle()
        }
    }

    private func flowBar(label: String, value: Int, color: Color) -> some View {
        HStack(spacing: 8) {
            Text(label).font(.caption2).foregroundStyle(Palette.muted).frame(width: 26, alignment: .leading)
            GeometryReader { geometry in
                ZStack(alignment: .leading) {
                    Capsule().fill(Palette.canvas)
                    Capsule().fill(color).frame(width: geometry.size.width * min(1, CGFloat(value) / CGFloat(maximumFlow)))
                }
            }.frame(height: 8)
            Text(baht(value)).font(.caption2.monospacedDigit()).frame(width: 72, alignment: .trailing)
        }.frame(height: 12)
    }

    private var maximumFlow: Int { max(1, displayedCashflow.flatMap { [$0.income, $0.expenses] }.max() ?? 1) }

    private var insightSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle(english ? "Farm insights" : "คำแนะนำสำหรับฟาร์ม", subtitle: english ? "Based on your current outlook" : "อ้างอิงจากประมาณการปัจจุบัน")
            if let remoteInsights {
                ForEach(remoteInsights.cards) { card in
                    insightCard(icon: icon(for: card.type), title: english ? card.titleEN : card.titleTH,
                                body: english ? card.bodyEN : card.bodyTH,
                                accent: card.priority == 1 ? Palette.orange : Palette.green)
                }
            } else if let expense = insights.nextLargeExpense {
                insightCard(icon: "calendar.badge.clock", title: english ? "Plan for upcoming costs" : "เตรียมเงินสำหรับ\(expense.label)",
                            body: english ? "฿\(expense.amount.formatted()) is due \(expense.dueDate.formatted(.dateTime.month(.wide).year())). Set it aside before other spending." : "ครบกำหนดเดือน \(expense.dueDate.formatted(.dateTime.month(.wide).year())) จำนวน ฿\(expense.amount.formatted()) ควรแยกเงินส่วนนี้ไว้ก่อน", accent: Palette.orange)
            }
            if remoteInsights == nil, let lowest = insights.cashflow.min(by: { $0.balance < $1.balance }) {
                insightCard(icon: "exclamationmark.triangle.fill", title: english ? "Lowest projected cash: \(lowest.date.formatted(.dateTime.month(.wide)))" : "เงินคงเหลือต่ำสุดในเดือน \(lowest.date.formatted(.dateTime.month(.wide)))",
                            body: english ? "Projected cash is ฿\(lowest.balance.formatted()). Delay non-essential spending." : "คาดว่าเงินสดสะสมจะเหลือประมาณ ฿\(lowest.balance.formatted()) ควรชะลอรายจ่ายที่ไม่จำเป็น", accent: Palette.orange)
            }
            if remoteInsights == nil {
                insightCard(icon: "sparkles", title: english ? "Monthly savings target: ฿\(insights.savingsGoal.formatted())" : "ตั้งเป้าออมเดือนละ ฿\(insights.savingsGoal.formatted())",
                            body: english ? "Set money aside when income arrives to prepare for larger costs." : "แบ่งเงินออมเมื่อมีรายรับ เพื่อเตรียมค่าใช้จ่ายก้อนใหญ่", accent: Palette.green)
                ForEach(insights.bestPrices, id: \.crop) { price in
                    insightCard(icon: "chart.line.uptrend.xyaxis", title: english ? "Better price window for \(price.crop)" : "ช่วงราคาดีของ\(price.crop)",
                                body: english ? "About ฿\(price.pricePerKg.formatted(.number.precision(.fractionLength(2))))/kg in \(price.date.formatted(.dateTime.month(.wide))). Check the live offer before selling." : "คาดการณ์ประมาณ ฿\(price.pricePerKg.formatted(.number.precision(.fractionLength(2))))/กก. ในเดือน \(price.date.formatted(.dateTime.month(.wide))) ตรวจสอบราคาจริงก่อนขาย", accent: Palette.green)
                }
            }
        }
    }

    private var affordabilitySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle(english ? "Can I afford this?" : "ซื้อของชิ้นนี้ไหวไหม?", subtitle: english ? "Keep one month of expenses in reserve" : "คำนวณโดยเหลือเงินสำรองอย่างน้อยหนึ่งเดือน")
            VStack(spacing: 12) {
                TextField(english ? "Item name" : "ชื่อสิ่งของ", text: $item).textFieldStyle(.roundedBorder)
                TextField(english ? "Price in baht" : "ราคา (บาท)", text: $cost).keyboardType(.numberPad).textFieldStyle(.roundedBorder)
                Button { Task { await calculateAffordability() } } label: {
                    Label(english ? "Check affordability" : "ตรวจสอบความพร้อม", systemImage: "checkmark.circle.fill")
                        .font(.headline).frame(maxWidth: .infinity).padding(.vertical, 13)
                }.buttonStyle(.borderedProminent).disabled(checkingAffordability)
                if let result {
                    HStack(alignment: .top, spacing: 10) {
                        Image(systemName: result.verdict == .yes ? "checkmark.circle.fill" : result.verdict == .wait ? "clock.fill" : "xmark.circle.fill")
                        VStack(alignment: .leading, spacing: 4) {
                            Text(verdictTitle(result)).font(.subheadline.weight(.bold))
                            Text(result.message).font(.caption).fixedSize(horizontal: false, vertical: true)
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading).padding(12)
                        .background(result.verdict == .yes ? Palette.pale : Color.orange.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
                }
            }.padding(16).cardStyle()
        }
    }

    @MainActor
    private func loadDashboard() async {
        do {
            let (farmer, response) = try await HarvestLensAPI.dashboard()
            remoteFarmer = farmer
            remoteInsights = response
        } catch {
            // Keep the bundled demo usable when the API is offline.
            remoteFarmer = nil
            remoteInsights = nil
        }
    }

    @MainActor
    private func calculateAffordability() async {
        guard let amount = Int(cost), amount > 0, !item.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            result = Affordability(verdict: .no, month: nil, message: english ? "Enter an item and a price greater than zero." : "กรอกชื่อสิ่งของและราคาที่มากกว่า 0 บาท")
            return
        }
        checkingAffordability = true
        defer { checkingAffordability = false }
        do {
            let response = try await HarvestLensAPI.affordability(item: item, cost: amount)
            let verdict: Affordability.Verdict = response.verdict == "yes" ? .yes : response.verdict == "wait" ? .wait : .no
            let formatter = DateFormatter()
            formatter.dateFormat = "yyyy-MM"
            let month = response.bestMonthToBuy.flatMap { formatter.date(from: $0) }
            result = Affordability(verdict: verdict, month: month, message: english ? response.reasoningEN : response.reasoningTH)
        } catch {
            result = insights.affordability(item: item, cost: amount)
        }
    }

    private func icon(for type: String) -> String {
        switch type {
        case "upcoming_expense": return "calendar.badge.clock"
        case "cashflow_warning": return "exclamationmark.triangle.fill"
        case "savings": return "sparkles"
        case "sell_timing": return "chart.line.uptrend.xyaxis"
        default: return "lightbulb.fill"
        }
    }

    private func verdictTitle(_ value: Affordability) -> String {
        switch value.verdict {
        case .yes: return english ? "You can buy it now" : "ซื้อได้"
        case .wait: return english ? "Wait until \(value.month?.formatted(.dateTime.month(.wide).year()) ?? "later")" : "ควรรอถึง \(value.month?.formatted(.dateTime.month(.wide).year()) ?? "ภายหลัง")"
        case .no: return english ? "Not recommended yet" : "ยังไม่แนะนำให้ซื้อ"
        }
    }

    private func insightCard(icon: String, title: String, body: String, accent: Color) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon).font(.headline).foregroundStyle(accent).frame(width: 22)
            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Palette.ink)
                Text(body).font(.caption).foregroundStyle(Palette.muted).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }.padding(14).cardStyle()
    }

    private func sectionTitle(_ title: String, subtitle: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.title3.weight(.bold)).foregroundStyle(Palette.ink)
            Text(subtitle).font(.caption).foregroundStyle(Palette.muted)
        }
    }

    private func legend(_ title: String, color: Color) -> some View {
        HStack(spacing: 6) { Circle().fill(color).frame(width: 8, height: 8); Text(title).font(.caption).foregroundStyle(Palette.muted) }
    }

    private func baht(_ value: Int) -> String { "฿" + value.formatted() }
}

private extension View {
    func cardStyle() -> some View {
        background(.white, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.black.opacity(0.045), lineWidth: 1))
    }
}
