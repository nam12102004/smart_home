package com.example.myapplication

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Button
import android.widget.ImageView
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class CameraPlaybackActivity : AppCompatActivity() {
  private val api = CameraApi()

  private var videoId: String = ""
  private var connectCode: String? = null

  private var frameCount: Int = 0
  private var isRecording: Boolean = false

  private var playJob: Job? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_camera_playback)

    videoId = intent.getStringExtra("video_id") ?: ""
    connectCode = intent.getStringExtra("connect_code")

    if (videoId.isBlank()) {
      finish()
      return
    }

    val tvTitle = findViewById<TextView>(R.id.tv_title)
    val tvInfo = findViewById<TextView>(R.id.tv_info)
    val img = findViewById<ImageView>(R.id.img_frame)
    val seek = findViewById<SeekBar>(R.id.seek)
    val btnPlay = findViewById<Button>(R.id.btn_play)
    val btnRefresh = findViewById<Button>(R.id.btn_refresh)
    val btnDownload = findViewById<Button>(R.id.btn_download)

    tvTitle.text = "Playback"

    btnRefresh.setOnClickListener {
      lifecycleScope.launch {
        loadIndexAndUpdateUi(seek, tvInfo)
        loadFrame(img, seek.progress)
      }
    }

    btnPlay.setOnClickListener {
      if (playJob != null) {
        stopPlaying(btnPlay)
      } else {
        startPlaying(btnPlay, seek, img, tvInfo)
      }
    }

    seek.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
      override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
        if (!fromUser) return
        stopPlaying(btnPlay)
        lifecycleScope.launch { loadFrame(img, progress) }
      }

      override fun onStartTrackingTouch(seekBar: SeekBar?) {}
      override fun onStopTrackingTouch(seekBar: SeekBar?) {}
    })

    btnDownload.setOnClickListener {
      if (isRecording) {
        Toast.makeText(this, "Chỉ tải được video đã lưu", Toast.LENGTH_SHORT).show()
        return@setOnClickListener
      }
      enqueueDownload(videoId)
    }

    lifecycleScope.launch {
      loadIndexAndUpdateUi(seek, tvInfo)
      if (frameCount > 0) {
        // If recording, default to latest so user can seek backward.
        seek.progress = if (isRecording) (frameCount - 1) else 0
        loadFrame(img, seek.progress)
      } else {
        tvInfo.text = "Video chưa có frame để xem"
      }
    }
  }

  private fun stopPlaying(btnPlay: Button) {
    playJob?.cancel()
    playJob = null
    btnPlay.text = "Play"
  }

  private fun startPlaying(btnPlay: Button, seek: SeekBar, img: ImageView, tvInfo: TextView) {
    btnPlay.text = "Pause"

    playJob = lifecycleScope.launch {
      val fps = 6
      val intervalMs = (1000 / fps).toLong().coerceAtLeast(80)

      while (true) {
        if (frameCount <= 0) break

        val next = (seek.progress + 1).coerceAtMost(frameCount - 1)
        if (next == seek.progress) {
          // end reached
          if (isRecording) {
            // try refresh index
            loadIndexAndUpdateUi(seek, tvInfo)
          }
          delay(500)
          continue
        }

        seek.progress = next
        loadFrame(img, next)

        if (isRecording && next >= frameCount - 1) {
          loadIndexAndUpdateUi(seek, tvInfo)
        }

        delay(intervalMs)
      }

      stopPlaying(btnPlay)
    }
  }

  private suspend fun loadIndexAndUpdateUi(seek: SeekBar, tvInfo: TextView) {
    val res = api.getVideoFrames(videoId)
    if (!res.ok) {
      tvInfo.text = res.error ?: "LOAD_FAILED"
      return
    }

    frameCount = res.frameCount
    isRecording = res.isRecording

    seek.max = (frameCount - 1).coerceAtLeast(0)

    tvInfo.text = "Frames: $frameCount • ${if (isRecording) "Current" else "Saved"}" +
      (connectCode?.let { " • Code: $it" } ?: "")
  }

  private suspend fun loadFrame(img: ImageView, i: Int) {
    val bmp = api.getFrameBitmap(videoId, i)
    if (bmp != null) {
      img.setImageBitmap(bmp)
    }
  }

  private fun enqueueDownload(videoId: String) {
    val url = api.downloadUrl(videoId)
    val req = DownloadManager.Request(Uri.parse(url))
      .setTitle("camera_$videoId.mjpeg")
      .setDescription("Downloading camera clip")
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
      .setAllowedOverMetered(true)
      .setAllowedOverRoaming(true)

    val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    dm.enqueue(req)

    Toast.makeText(this, "Đang tải...", Toast.LENGTH_SHORT).show()
  }

  override fun onDestroy() {
    super.onDestroy()
    playJob?.cancel()
    playJob = null
  }
}
