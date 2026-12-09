package com.kelira.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { KeliraAuthScreen() } }
    }
}

@Composable
private fun KeliraAuthScreen() {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var handle by remember { mutableStateOf("") }
    var displayName by remember { mutableStateOf("") }
    var register by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("Watch without an account. Sign in to create and interact.") }
    var busy by remember { mutableStateOf(false) }
    val client = remember { OkHttpClient() }
    val scope = rememberCoroutineScope()
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(modifier = Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text("kelira", style = MaterialTheme.typography.headlineLarge)
            Text(if (register) "Create your account" else "Welcome back", style = MaterialTheme.typography.titleLarge)
            if (register) {
                OutlinedTextField(value = displayName, onValueChange = { displayName = it }, label = { Text("Display name") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = handle, onValueChange = { handle = it }, label = { Text("Username") }, modifier = Modifier.fillMaxWidth())
            }
            OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
            Button(onClick = {
                busy = true
                status = "Connecting to Kelira…"
                val endpoint = if (register) "v1/auth/register" else "v1/auth/login"
                val payload = JSONObject().put("email", email).put("password", password)
                if (register) payload.put("handle", handle).put("displayName", displayName)
                val request = Request.Builder()
                    .url(BuildConfig.API_BASE_URL + endpoint)
                    .post(payload.toString().toRequestBody("application/json".toMediaType()))
                    .build()
                scope.launch {
                    val result = withContext(Dispatchers.IO) {
                        runCatching {
                            client.newCall(request).execute().use { response ->
                                val body = response.body?.string().orEmpty()
                                if (!response.isSuccessful) throw IllegalStateException(JSONObject(body).optString("error", "Request failed (HTTP " + response.code + ")"))
                                JSONObject(body)
                            }
                        }
                    }
                    busy = false
                    status = result.fold(
                        onSuccess = { json -> "Signed in as @" + json.getJSONObject("user").optString("handle") },
                        onFailure = { error -> error.message ?: "Could not connect to Kelira API" }
                    )
                }
            }, enabled = !busy && email.isNotBlank() && password.isNotBlank(), modifier = Modifier.fillMaxWidth()) {
                Text(if (busy) "Please wait…" else if (register) "Create account" else "Sign in")
            }
            Button(onClick = { register = !register; status = "" }, modifier = Modifier.fillMaxWidth()) {
                Text(if (register) "I already have an account" else "Create a free account")
            }
            Text(status, style = MaterialTheme.typography.bodyMedium)
        }
    }
}
