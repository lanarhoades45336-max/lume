package app.lume.android.data

import android.content.Context
import app.lume.android.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException

class ApiException(message: String) : IOException(message)

object LumeApi {
    private const val PREFS = "lume.session"
    private const val ACCESS = "access"
    private const val REFRESH = "refresh"

    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }
    private val client = OkHttpClient.Builder().build()
    private val jsonMedia = "application/json".toMediaType()
    private val octet = "application/octet-stream".toMediaType()

    private lateinit var prefs: android.content.SharedPreferences
    private var accessToken: String? = null
    private var refreshToken: String? = null

    fun init(context: Context) {
        if (::prefs.isInitialized) return
        prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        accessToken = prefs.getString(ACCESS, null)
        refreshToken = prefs.getString(REFRESH, null)
    }

    val isSignedIn: Boolean get() = accessToken != null

    suspend fun login(email: String, password: String): AuthResponse =
        post("/v1/auth/login", json.encodeToString(LoginBody(email, password)), auth = false)

    suspend fun register(email: String, password: String, handle: String, displayName: String): AuthResponse =
        post("/v1/auth/register", json.encodeToString(RegisterBody(email, password, handle, displayName)), auth = false)

    suspend fun currentProfile(): Profile? =
        runCatching { get<Profile>("/v1/users/me") }.getOrNull()

    suspend fun feed(): List<Post> = get<Page<Post>>("/v1/feed?limit=20").items

    suspend fun post(id: String): Post = get("/v1/posts/$id")

    suspend fun setLike(postId: String, liked: Boolean): LikeResult =
        request("/v1/posts/$postId/like", if (liked) "POST" else "DELETE", null)

    suspend fun comments(postId: String): List<Comment> =
        get<Page<Comment>>("/v1/posts/$postId/comments?limit=30").items

    suspend fun addComment(postId: String, body: String): Comment =
        post("/v1/posts/$postId/comments", json.encodeToString(CommentBody(body)))

    suspend fun profile(handle: String): Profile = get("/v1/users/$handle")

    suspend fun posts(handle: String): List<Post> = get<Page<Post>>("/v1/users/$handle/posts?limit=30").items

    suspend fun follow(handle: String, following: Boolean): Profile =
        request("/v1/users/$handle/follow", if (following) "POST" else "DELETE", null)

    suspend fun initUpload(init: UploadInit): UploadSession =
        post("/v1/media/uploads", json.encodeToString(init))

    suspend fun uploadPart(uploadId: String, part: Int, bytes: ByteArray) {
        withContext(Dispatchers.IO) {
            val request = Request.Builder()
                .url("${BuildConfig.API_BASE}/v1/media/uploads/$uploadId/parts/$part")
                .put(bytes.toRequestBody(octet))
                .apply { accessToken?.let { header("Authorization", "Bearer $it") } }
                .build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) throw ApiException("Part $part failed: ${response.code}")
            }
        }
    }

    suspend fun completeUpload(uploadId: String): MediaAsset =
        post("/v1/media/uploads/$uploadId/complete", "{}")

    suspend fun createPost(caption: String, mediaIds: List<String>): Post =
        post("/v1/posts", json.encodeToString(CreatePost(caption, mediaIds)))

    suspend fun logout() {
        refreshToken?.let { token ->
            runCatching { post<Unit>("/v1/auth/logout", json.encodeToString(RefreshBody(token)), auth = false) }
        }
        accessToken = null
        refreshToken = null
        prefs.edit().clear().apply()
    }

    private suspend inline fun <reified T> get(path: String): T = request(path, "GET", null)

    private suspend inline fun <reified T> post(path: String, body: String, auth: Boolean = true): T =
        request(path, "POST", body, auth)

    private suspend inline fun <reified T> request(
        path: String,
        method: String,
        body: String?,
        auth: Boolean = true,
    ): T = withContext(Dispatchers.IO) {
        val builder = Request.Builder().url("${BuildConfig.API_BASE}$path")
        when (method) {
            "GET" -> builder.get()
            "DELETE" -> builder.delete()
            else -> builder.method(method, (body ?: "").toRequestBody(jsonMedia))
        }
        if (auth) accessToken?.let { builder.header("Authorization", "Bearer $it") }
        client.newCall(builder.build()).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                val message = runCatching { json.parseToJsonElement(text).toString() }.getOrNull()
                throw ApiException(message ?: "Request failed: ${response.code}")
            }
            if (T::class == Unit::class) @Suppress("UNCHECKED_CAST") (Unit as T)
            else json.decodeFromString<T>(text)
        }
    }

    fun store(response: AuthResponse) {
        accessToken = response.accessToken
        refreshToken = response.refreshToken
        prefs.edit().putString(ACCESS, response.accessToken).putString(REFRESH, response.refreshToken).apply()
    }
}
