package com.example.myapplication

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Build
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

private const val TAG_HOME = "home"
private const val TAG_AUTO = "auto"
private const val TAG_HISTORY = "history"
private const val TAG_CAMERA = "camera"
private const val TAG_PROFILE = "profile"

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContentView(R.layout.activity_main)
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.main)) { v, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom)
            insets
        }

        val bottomNav = findViewById<com.google.android.material.bottomnavigation.BottomNavigationView>(R.id.bottom_nav)

        if (savedInstanceState == null) {
            showTab(TAG_HOME)
        }

        bottomNav.setOnItemSelectedListener { item ->
            when (item.itemId) {
                R.id.nav_home -> showTab(TAG_HOME)
                R.id.nav_auto -> showTab(TAG_AUTO)
                R.id.nav_history -> showTab(TAG_HISTORY)
                R.id.nav_camera -> showTab(TAG_CAMERA)
                R.id.nav_profile -> showTab(TAG_PROFILE)
                else -> false
            }
        }

        requestNotificationPermissionIfNeeded()
        scheduleNotificationPolling()
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < 33) return
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1001)
        }
    }

    private fun scheduleNotificationPolling() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val req = PeriodicWorkRequestBuilder<NotificationPollWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()

        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "poll_notifications",
            ExistingPeriodicWorkPolicy.UPDATE,
            req
        )
    }

    private fun showTab(tag: String): Boolean {
        val fm = supportFragmentManager

        val existing = fm.findFragmentByTag(tag)
        val fragment = existing ?: when (tag) {
            TAG_HOME -> HomeFragment()
            TAG_AUTO -> AutoFragment()
            TAG_HISTORY -> HistoryFragment()
            TAG_CAMERA -> CameraFragment()
            TAG_PROFILE -> ProfileFragment()
            else -> HomeFragment()
        }

        fm.beginTransaction()
            .replace(R.id.main_container, fragment, tag)
            .commit()

        return true
    }
}
