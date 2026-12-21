import XCTest
@testable import Lume

final class LumeTests: XCTestCase {
    func testTokenSpacingMatchesTheDesignScale() {
        XCTAssertEqual(LumeTokens.Spacing.s4, 16)
        XCTAssertEqual(LumeTokens.Radius.lg, 20)
    }

    func testRelativeTimeReadsInSecondsMinutesHoursAndDays() {
        let now = Date()
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        let seconds = formatter.string(from: now.addingTimeInterval(-30)).relativeTime
        XCTAssertTrue(["29s", "30s", "31s"].contains(seconds), seconds)
        XCTAssertEqual(formatter.string(from: now.addingTimeInterval(-90)).relativeTime, "1m")
        XCTAssertEqual(formatter.string(from: now.addingTimeInterval(-7_200)).relativeTime, "2h")
        XCTAssertEqual(formatter.string(from: now.addingTimeInterval(-172_800)).relativeTime, "2d")
    }

    func testEmptyResponseRoundTrips() throws {
        let data = try JSONEncoder().encode(EmptyResponse())
        XCTAssertNoThrow(try JSONDecoder().decode(EmptyResponse.self, from: data))
    }
}
