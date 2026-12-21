package app.lume.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import app.lume.android.data.LumeApi
import app.lume.android.ui.LumeApp
import app.lume.android.ui.LumeTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        LumeApi.init(applicationContext)
        enableEdgeToEdge()
        setContent {
            LumeTheme { LumeApp() }
        }
    }
}
