package app.lume.android.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import app.lume.android.data.LumeApi
import app.lume.android.data.Post
import app.lume.design.LumeTokens
import coil.compose.AsyncImage
import kotlinx.coroutines.launch

@Composable
fun PostCard(post: Post, onOpen: () -> Unit = {}) {
    var liked by remember { mutableStateOf(post.likedByMe) }
    var likes by remember { mutableStateOf(post.likeCount) }
    val scope = rememberCoroutineScope()
    val media = post.media.firstOrNull()

    Surface(
        shape = RoundedCornerShape(LumeTokens.Radius.lg.dp),
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 1.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column {
            Row(
                modifier = Modifier.padding(LumeTokens.Spacing.s4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(LumeTokens.Spacing.s3.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .clip(CircleShape)
                        .background(LumeTokens.Palette.accentSoft),
                    contentAlignment = Alignment.Center,
                ) {
                    if (post.author.avatarUrl != null) {
                        AsyncImage(model = post.author.avatarUrl, contentDescription = null, modifier = Modifier.size(36.dp))
                    } else {
                        Text(
                            text = post.author.displayName.take(2).uppercase(),
                            color = LumeTokens.Palette.accent,
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }
                Column {
                    Text(post.author.displayName, fontWeight = FontWeight.SemiBold)
                    Text(
                        text = "@${post.author.handle}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(4f / 5f)
                    .background(LumeTokens.Palette.surfaceSunken)
                    .clickable(onClick = onOpen),
            ) {
                when {
                    media?.kind == "video" && media.hlsUrl != null -> HlsPlayer(media.hlsUrl)
                    media?.posterUrl != null -> AsyncImage(
                        model = media.posterUrl,
                        contentDescription = post.caption,
                        modifier = Modifier.fillMaxWidth().aspectRatio(4f / 5f),
                    )
                    else -> Text(
                        text = if (media?.status == "processing") "Processing…" else "No preview",
                        modifier = Modifier.align(Alignment.Center),
                        color = Color.White,
                    )
                }
            }

            Row(
                modifier = Modifier.padding(horizontal = LumeTokens.Spacing.s4.dp, vertical = LumeTokens.Spacing.s3.dp),
                horizontalArrangement = Arrangement.spacedBy(LumeTokens.Spacing.s5.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    modifier = Modifier.clickable {
                        val next = !liked
                        liked = next
                        likes += if (next) 1 else -1
                        scope.launch {
                            runCatching { LumeApi.setLike(post.id, next) }
                                .onSuccess { result -> liked = result.liked; likes = result.likeCount }
                                .onFailure { liked = !next; likes += if (next) -1 else 1 }
                        }
                    },
                ) {
                    Icon(
                        imageVector = if (liked) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        contentDescription = "Like",
                        tint = if (liked) LumeTokens.Palette.like else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp),
                    )
                    Text("$likes", style = MaterialTheme.typography.bodySmall)
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        imageVector = Icons.Outlined.ChatBubbleOutline,
                        contentDescription = "Comments",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp),
                    )
                    Text("${post.commentCount}", style = MaterialTheme.typography.bodySmall)
                }
            }

            Text(
                text = post.caption,
                modifier = Modifier.padding(start = LumeTokens.Spacing.s4.dp, end = LumeTokens.Spacing.s4.dp, bottom = LumeTokens.Spacing.s4.dp),
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun HlsPlayer(url: String) {
    val context = LocalContext.current
    val player = remember(url) { ExoPlayer.Builder(context).build().apply { setMediaItem(MediaItem.fromUri(url)); prepare() } }
    DisposableEffect(player) {
        onDispose { player.release() }
    }
    AndroidView(
        factory = { ctx ->
            PlayerView(ctx).apply {
                this.player = player
                useController = true
            }
        },
        modifier = Modifier.fillMaxWidth().aspectRatio(4f / 5f),
    )
}
