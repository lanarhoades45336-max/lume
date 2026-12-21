package app.lume.android.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddCircle
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import app.lume.android.data.LumeApi
import app.lume.android.data.Profile

@Composable
fun LumeApp() {
    val nav = rememberNavController()
    var profile by remember { mutableStateOf<Profile?>(null) }
    var ready by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        profile = LumeApi.currentProfile()
        ready = true
    }

    if (!ready) return

    val signedIn = profile != null
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route ?: if (signedIn) "feed" else "login"

    Scaffold(
        bottomBar = {
            if (signedIn) {
                NavigationBar {
                    NavigationBarItem(
                        selected = route == "feed",
                        onClick = { nav.navigate("feed") { launchSingleTop = true } },
                        icon = { Icon(Icons.Filled.Home, contentDescription = "Feed") },
                        label = { Text("Feed") },
                    )
                    NavigationBarItem(
                        selected = route == "upload",
                        onClick = { nav.navigate("upload") { launchSingleTop = true } },
                        icon = { Icon(Icons.Filled.AddCircle, contentDescription = "Create") },
                        label = { Text("Create") },
                    )
                    NavigationBarItem(
                        selected = route == "profile",
                        onClick = { nav.navigate("profile") { launchSingleTop = true } },
                        icon = { Icon(Icons.Filled.Person, contentDescription = "Profile") },
                        label = { Text("Profile") },
                    )
                }
            }
        },
    ) { padding ->
        NavHost(
            navController = nav,
            startDestination = if (signedIn) "feed" else "login",
            modifier = Modifier.padding(padding),
        ) {
            composable("login") {
                LoginScreen(onSignedIn = { nav.navigate("feed") { popUpTo("login") { inclusive = true } } })
            }
            composable("feed") { FeedScreen() }
            composable("upload") { UploadScreen() }
            composable("profile") {
                profile?.let { ProfileScreen(handle = it.handle, isMe = true) }
            }
        }
    }
}
