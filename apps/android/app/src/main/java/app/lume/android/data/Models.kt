package app.lume.android.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class UserSummary(
    val id: String,
    val handle: String,
    val displayName: String,
    val avatarUrl: String? = null,
)

@Serializable
data class MediaVariant(
    val name: String,
    val width: Int,
    val height: Int,
    val bitrateKbps: Int,
    val playlistUrl: String,
)

@Serializable
data class MediaAsset(
    val id: String,
    val kind: String,
    val status: String,
    val width: Int? = null,
    val height: Int? = null,
    val durationMs: Int? = null,
    val posterUrl: String? = null,
    val thumbhash: String? = null,
    val dominantColor: String? = null,
    val hlsUrl: String? = null,
    val variants: List<MediaVariant> = emptyList(),
)

@Serializable
data class Post(
    val id: String,
    val state: String,
    val caption: String,
    val createdAt: String,
    val author: UserSummary,
    val media: List<MediaAsset> = emptyList(),
    val likeCount: Int = 0,
    val commentCount: Int = 0,
    val likedByMe: Boolean = false,
    val hashtags: List<String> = emptyList(),
)

@Serializable
data class Comment(
    val id: String,
    val postId: String,
    val body: String,
    val createdAt: String,
    val author: UserSummary,
)

@Serializable
data class Profile(
    val id: String,
    val handle: String,
    val displayName: String,
    val avatarUrl: String? = null,
    val bio: String = "",
    val coverUrl: String? = null,
    val postCount: Int = 0,
    val followerCount: Int = 0,
    val followingCount: Int = 0,
    val followedByMe: Boolean = false,
)

@Serializable
data class Page<T>(
    val items: List<T> = emptyList(),
    val nextCursor: String? = null,
)

@Serializable
data class AuthResponse(
    val accessToken: String,
    val refreshToken: String,
    val user: UserSummary,
)

@Serializable
data class UploadSession(
    val uploadId: String,
    val mediaId: String,
    val partSize: Int,
    val partCount: Int,
    val partUrls: List<String> = emptyList(),
    val expiresAt: String,
)

@Serializable
data class LikeResult(
    val likeCount: Int,
    val liked: Boolean,
)

@Serializable
data class UploadInit(
    val kind: String,
    val mime: String,
    val bytes: Long,
    val durationMs: Int? = null,
    val width: Int? = null,
    val height: Int? = null,
)

@Serializable
data class CreatePost(
    val caption: String,
    val mediaIds: List<String>,
)

@Serializable
data class LoginBody(
    val email: String,
    val password: String,
)

@Serializable
data class RegisterBody(
    val email: String,
    val password: String,
    val handle: String,
    val displayName: String,
)

@Serializable
data class RefreshBody(
    val refreshToken: String,
)

@Serializable
data class CommentBody(
    val body: String,
)
