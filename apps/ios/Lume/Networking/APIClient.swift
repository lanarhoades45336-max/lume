import Foundation

enum APIError: LocalizedError {
    case unauthorized
    case server(String)

    var errorDescription: String? {
        switch self {
        case .unauthorized: return "Please sign in again."
        case .server(let message): return message
        }
    }
}

actor APIClient {
    static let shared = APIClient()

    private let baseURL: URL
    private var accessToken: String?
    private var refreshToken: String?
    private let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        return decoder
    }()

    init() {
        let configured = Bundle.main.object(forInfoDictionaryKey: "LUME_API_BASE") as? String
        baseURL = URL(string: configured ?? "http://localhost:12002")!
        accessToken = Keychain.read("lume.access")
        refreshToken = Keychain.read("lume.refresh")
    }

    var isSignedIn: Bool { accessToken != nil }

    func currentProfile() async -> Profile? {
        guard isSignedIn else { return nil }
        return try? await request("/v1/users/me", as: Profile.self)
    }

    func login(email: String, password: String) async throws -> AuthResponse {
        let response: AuthResponse = try await send(
            "/v1/auth/login",
            method: "POST",
            body: ["email": email, "password": password],
            authenticated: false
        )
        store(response)
        return response
    }

    func register(email: String, password: String, handle: String, displayName: String) async throws -> AuthResponse {
        let response: AuthResponse = try await send(
            "/v1/auth/register",
            method: "POST",
            body: ["email": email, "password": password, "handle": handle, "displayName": displayName],
            authenticated: false
        )
        store(response)
        return response
    }

    func logout() async {
        if let refreshToken {
            let _: EmptyResponse? = try? await send("/v1/auth/logout", method: "POST", body: ["refreshToken": refreshToken], authenticated: false)
        }
        accessToken = nil
        self.refreshToken = nil
        Keychain.delete("lume.access")
        Keychain.delete("lume.refresh")
    }

    func feed(cursor: String? = nil) async throws -> Page<Post> {
        let query = cursor.map { "?cursor=\($0)&limit=20" } ?? "?limit=20"
        return try await request("/v1/feed\(query)", as: Page<Post>.self)
    }

    func post(id: String) async throws -> Post {
        try await request("/v1/posts/\(id)", as: Post.self)
    }

    func setLike(postId: String, liked: Bool) async throws -> LikeResult {
        try await send("/v1/posts/\(postId)/like", method: liked ? "POST" : "DELETE", body: Optional<EmptyResponse>.none)
    }

    func comments(postId: String) async throws -> Page<Comment> {
        try await request("/v1/posts/\(postId)/comments?limit=30", as: Page<Comment>.self)
    }

    func addComment(postId: String, body: String) async throws -> Comment {
        try await send("/v1/posts/\(postId)/comments", method: "POST", body: ["body": body])
    }

    func profile(handle: String) async throws -> Profile {
        try await request("/v1/users/\(handle)", as: Profile.self)
    }

    func posts(handle: String) async throws -> Page<Post> {
        try await request("/v1/users/\(handle)/posts?limit=30", as: Page<Post>.self)
    }

    func follow(handle: String, following: Bool) async throws -> Profile {
        try await send("/v1/users/\(handle)/follow", method: following ? "POST" : "DELETE", body: Optional<EmptyResponse>.none)
    }

    func initUpload(_ payload: UploadInit) async throws -> UploadSession {
        try await send("/v1/media/uploads", method: "POST", body: payload)
    }

    func uploadPart(uploadId: String, part: Int, data: Data) async throws {
        var request = URLRequest(url: baseURL.appending(path: "/v1/media/uploads/\(uploadId)/parts/\(part)"))
        request.httpMethod = "PUT"
        request.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(accessToken ?? "")", forHTTPHeaderField: "Authorization")
        request.httpBody = data
        let (_, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw APIError.server("Part \(part) failed")
        }
    }

    func completeUpload(uploadId: String) async throws -> MediaAsset {
        try await send("/v1/media/uploads/\(uploadId)/complete", method: "POST", body: EmptyResponse())
    }

    func createPost(caption: String, mediaIds: [String]) async throws -> Post {
        try await send("/v1/posts", method: "POST", body: CreatePost(caption: caption, mediaIds: mediaIds))
    }

    // MARK: - Transport

    private func store(_ response: AuthResponse) {
        accessToken = response.accessToken
        refreshToken = response.refreshToken
        Keychain.write("lume.access", response.accessToken)
        Keychain.write("lume.refresh", response.refreshToken)
    }

    private func request<T: Decodable>(_ path: String, as type: T.Type) async throws -> T {
        try await send(path, method: "GET", body: Optional<EmptyResponse>.none)
    }

    private func send<T: Decodable, Body: Encodable>(
        _ path: String,
        method: String,
        body: Body?,
        authenticated: Bool = true
    ) async throws -> T {
        var request = URLRequest(url: baseURL.appending(path: path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }
        if authenticated, let accessToken {
            request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError.server("No response") }
        if http.statusCode == 401 { throw APIError.unauthorized }
        guard (200..<300).contains(http.statusCode) else {
            let decoded = try? JSONDecoder().decode(APIErrorBody.self, from: data)
            throw APIError.server(decoded?.message ?? "Request failed (\(http.statusCode))")
        }
        if T.self == EmptyResponse.self, let empty = EmptyResponse() as? T { return empty }
        return try decoder.decode(T.self, from: data)
    }
}

struct EmptyResponse: Codable {}

private struct APIErrorBody: Codable {
    let message: String?
}
