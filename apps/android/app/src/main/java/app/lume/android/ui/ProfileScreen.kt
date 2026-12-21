package app.lume.android.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import app.lume.android.data.LumeApi
import app.lume.android.data.Post
import app.lume.android.data.Profile
import app.lume.design.LumeTokens
import coil.compose.AsyncImage
import kotlinx.coroutines.launch

@Composable
fun ProfileScreen(handle: String, isMe: Boolean = false) {
    var profile by remember { mutableStateOf<Profile?>(null) }
    var posts by remember { mutableStateOf<List<Post>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(handle) {
        runCatching { LumeApi.profile(handle) to LumeApi.posts(handle) }
            .onSuccess { (loadedProfile, loadedPosts) -> profile = loadedProfile; posts = loadedPosts }
            .onFailure { error = it.message }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        profile?.let { current ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(LumeTokens.Spacing.s4),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(LumeTokens.Spacing.s4),
            ) {
                AsyncImage(
                    model = current.avatarUrl,
                    contentDescription = null,
                    modifier = Modifier.size(64.dp).clip(CircleShape),
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(current.displayName, style = MaterialTheme.typography.titleMedium)
                    Text(
                        "@${current.handle}",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Text(
                        "${current.postCount} posts · ${current.followerCount} followers",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (!isMe) {
                    Button(onClick = {
                        scope.launch {
                            runCatching { LumeApi.follow(current.handle, !current.followedByMe) }
                                .onSuccess { profile = it }
                        }
                    }) {
                        Text(if (current.followedByMe) "Following" else "Follow")
                    }
                }
            }
            if (current.bio.isNotBlank()) {
                Text(
                    text = current.bio,
                    modifier = Modifier.padding(horizontal = LumeTokens.Spacing.s4),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(LumeTokens.Spacing.s4)) }

        LazyVerticalGrid(
            columns = GridCells.Fixed(3),
            contentPadding = PaddingValues(LumeTokens.Spacing.s2),
            verticalArrangement = Arrangement.spacedBy(LumeTokens.Spacing.s2),
            horizontalArrangement = Arrangement.spacedBy(LumeTokens.Spacing.s2),
        ) {
            items(posts, key = { it.id }) { post ->
                AsyncImage(
                    model = post.media.firstOrNull()?.posterUrl,
                    contentDescription = post.caption,
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(1f)
                        .clip(RoundedCornerShape(LumeTokens.Radius.sm)),
                )
            }
        }
    }
}
