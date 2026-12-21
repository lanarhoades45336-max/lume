package app.lume.android.ui

import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.lume.android.data.LumeApi
import app.lume.android.data.UploadInit
import app.lume.design.LumeTokens
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun UploadScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var uri by remember { mutableStateOf<Uri?>(null) }
    var caption by remember { mutableStateOf("") }
    var status by remember { mutableStateOf<String?>(null) }
    var progress by remember { mutableFloatStateOf(0f) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { picked ->
        uri = picked
        error = null
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(LumeTokens.Spacing.s4.dp),
        verticalArrangement = Arrangement.spacedBy(LumeTokens.Spacing.s4.dp),
    ) {
        Text("Share a photo or film", style = MaterialTheme.typography.headlineSmall)
        Button(onClick = {
            picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo))
        }) {
            Text(if (uri == null) "Choose media" else "Change selection")
        }
        uri?.let { Text(it.lastPathSegment ?: "Selected", style = MaterialTheme.typography.bodySmall) }

        OutlinedTextField(
            value = caption,
            onValueChange = { caption = it },
            label = { Text("Caption") },
            minLines = 3,
            modifier = Modifier.fillMaxWidth(),
        )

        Button(
            enabled = uri != null && !busy,
            onClick = {
                val selected = uri ?: return@Button
                busy = true
                error = null
                status = "Preparing…"
                scope.launch {
                    runCatching { publish(context, selected, caption) { value -> progress = value } }
                        .onSuccess { status = "Published."; caption = ""; uri = null }
                        .onFailure { status = null; error = it.message }
                    busy = false
                }
            },
        ) { Text(if (busy) "Working…" else "Publish") }

        if (busy) LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
        status?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
    }
}

private suspend fun publish(
    context: android.content.Context,
    uri: Uri,
    caption: String,
    onProgress: (Float) -> Unit,
) {
    val resolver = context.contentResolver
    val mime = resolver.getType(uri) ?: "image/jpeg"
    val bytes = withContext(Dispatchers.IO) {
        resolver.openInputStream(uri)?.use { it.readBytes() } ?: throw IllegalStateException("Could not read the file")
    }
    val isVideo = mime.startsWith("video/")

    var width: Int? = null
    var height: Int? = null
    var durationMs: Int? = null
    if (isVideo) {
        val retriever = MediaMetadataRetriever()
        try {
            retriever.setDataSource(context, uri)
            durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toIntOrNull()
            width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull()
            height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull()
        } finally {
            retriever.release()
        }
    }

    val session = LumeApi.initUpload(
        UploadInit(
            kind = if (isVideo) "video" else "image",
            mime = mime,
            bytes = bytes.size.toLong(),
            durationMs = durationMs,
            width = width,
            height = height,
        ),
    )

    for (part in 1..session.partCount) {
        val start = (part - 1) * session.partSize
        val end = minOf(start + session.partSize, bytes.size)
        LumeApi.uploadPart(session.uploadId, part, bytes.copyOfRange(start, end))
        onProgress(part.toFloat() / session.partCount)
    }

    LumeApi.completeUpload(session.uploadId)
    LumeApi.createPost(caption = caption, mediaIds = listOf(session.mediaId))
}
