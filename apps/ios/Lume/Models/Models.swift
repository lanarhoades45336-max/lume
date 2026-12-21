import Foundation

struct UserSummary: Codable, Identifiable, Hashable {
    let id: String
    let handle: String
    let displayName: String
    let avatarUrl: String?
}

struct MediaVariant: Codable, Hashable {
    let name: String
    let width: Int
    let height: Int
    let bitrateKbps: Int
    let playlistUrl: String
}

struct MediaAsset: Codable, Hashable {
    let id: String
    let kind: String
    let status: String
    let width: Int?
    let height: Int?
    let durationMs: Int?
    let posterUrl: String?
    let thumbhash: String?
    let dominantColor: String?
    let hlsUrl: String?
    let variants: [MediaVariant]
}

struct Post: Codable, Identifiable, Hashable {
    let id: String
    let state: String
    let caption: String
    let createdAt: String
    let author: UserSummary
    let media: [MediaAsset]
    let likeCount: Int
    let commentCount: Int
    let likedByMe: Bool
    let hashtags: [String]
}

struct Comment: Codable, Identifiable, Hashable {
    let id: String
    let postId: String
    let body: String
    let createdAt: String
    let author: UserSummary
}

struct Profile: Codable, Identifiable, Hashable {
    let id: String
    let handle: String
    let displayName: String
    let avatarUrl: String?
    let bio: String
    let coverUrl: String?
    let postCount: Int
    let followerCount: Int
    let followingCount: Int
    let followedByMe: Bool
}

struct Page<Item: Codable & Hashable>: Codable, Hashable {
    let items: [Item]
    let nextCursor: String?
}

struct AuthResponse: Codable {
    let accessToken: String
    let refreshToken: String
    let user: UserSummary
}

struct UploadSession: Codable {
    let uploadId: String
    let mediaId: String
    let partSize: Int
    let partCount: Int
    let partUrls: [String]
    let expiresAt: String
}

struct LikeResult: Codable {
    let likeCount: Int
    let liked: Bool
}

struct UploadInit: Encodable {
    let kind: String
    let mime: String
    let bytes: Int
    let durationMs: Int?
    let width: Int?
    let height: Int?
}

struct CreatePost: Encodable {
    let caption: String
    let mediaIds: [String]
}
