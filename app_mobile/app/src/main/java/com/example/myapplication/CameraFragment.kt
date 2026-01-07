package com.example.myapplication

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import androidx.fragment.app.Fragment
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request

class CameraFragment : Fragment() {
  private val api = CameraApi()
  private lateinit var store: CameraStore

  private val http = OkHttpClient()
  private var liveJob: Job? = null

  private lateinit var cameraAdapter: SavedCameraAdapter
  private lateinit var videoAdapter: VideoAdapter

  private var selected: SavedCamera? = null

  override fun onCreateView(
    inflater: LayoutInflater,
    container: ViewGroup?,
    savedInstanceState: Bundle?
  ): View = inflater.inflate(R.layout.fragment_camera, container, false)

  override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
    store = CameraStore(requireContext())

    val etCode = view.findViewById<EditText>(R.id.et_connect_code)
    val etName = view.findViewById<EditText>(R.id.et_camera_name)
    val btnAdd = view.findViewById<Button>(R.id.btn_add_camera)

    val rvCameras = view.findViewById<RecyclerView>(R.id.rv_cameras)
    val rvVideos = view.findViewById<RecyclerView>(R.id.rv_videos)

    val tvSelected = view.findViewById<TextView>(R.id.tv_selected_camera)
    val tvInfo = view.findViewById<TextView>(R.id.tv_selected_info)
    val tvEmpty = view.findViewById<TextView>(R.id.tv_videos_empty)
    val btnRefresh = view.findViewById<Button>(R.id.btn_refresh)
    val imgLive = view.findViewById<ImageView>(R.id.img_live)

    cameraAdapter = SavedCameraAdapter(
      onSelect = { cam ->
        selected = cam
        renderSelected(tvSelected, tvInfo, imgLive)
        refreshVideos(tvEmpty)
        renderCameraList()
      },
      onRemove = { cam ->
        store.remove(cam.connectCode)
        if (selected?.connectCode.equals(cam.connectCode, ignoreCase = true)) {
          selected = null
          renderSelected(tvSelected, tvInfo, imgLive)
          videoAdapter.submit(emptyList())
          tvEmpty.visibility = View.VISIBLE
        }
        renderCameraList()
      }
    )

    videoAdapter = VideoAdapter(
      onView = { v ->
        val ctx = requireContext()
        val intent = Intent(ctx, CameraPlaybackActivity::class.java)
          .putExtra("video_id", v.id)
          .putExtra("connect_code", selected?.connectCode)
        startActivity(intent)
      },
      onDownload = { v ->
        enqueueDownload(v.id)
      }
    )

    rvCameras.layoutManager = LinearLayoutManager(requireContext())
    rvCameras.adapter = cameraAdapter

    rvVideos.layoutManager = LinearLayoutManager(requireContext())
    rvVideos.adapter = videoAdapter

    btnAdd.setOnClickListener {
      val code = etCode.text?.toString()?.trim().orEmpty()
      val name = etName.text?.toString()?.trim().orEmpty()
      if (code.isBlank()) {
        Toast.makeText(requireContext(), "Vui lòng nhập mã kết nối", Toast.LENGTH_SHORT).show()
        return@setOnClickListener
      }

      viewLifecycleOwner.lifecycleScope.launch {
        val res = api.registerCamera(code, name.ifBlank { null })
        if (!res.ok) {
          Toast.makeText(requireContext(), res.error ?: "REGISTER_FAILED", Toast.LENGTH_SHORT).show()
          return@launch
        }

        store.addOrUpdate(SavedCamera(connectCode = code, name = name.ifBlank { res.camera?.name }))
        etCode.setText("")
        etName.setText("")

        selected = SavedCamera(code, name.ifBlank { res.camera?.name })
        renderCameraList()
        renderSelected(tvSelected, tvInfo, imgLive)
        refreshVideos(tvEmpty)
      }
    }

    btnRefresh.setOnClickListener {
      renderSelected(tvSelected, tvInfo, imgLive)
      refreshVideos(tvEmpty)
    }

    renderCameraList()
    renderSelected(tvSelected, tvInfo, imgLive)

    // Periodically refresh videos for selected camera so "current" clip appears/updates.
    viewLifecycleOwner.lifecycleScope.launch {
      viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
        while (true) {
          refreshVideos(tvEmpty, silent = true)
          delay(4000)
        }
      }
    }
  }

  private fun renderCameraList() {
    val list = store.list()
    cameraAdapter.submit(list, selected?.connectCode)
  }

  private fun renderSelected(tvSelected: TextView, tvInfo: TextView, imgLive: ImageView) {
    val cam = selected
    if (cam == null) {
      tvSelected.text = "Chọn camera để xem"
      tvInfo.text = ""
      liveJob?.cancel()
      imgLive.setImageDrawable(null)
      return
    }

    tvSelected.text = (cam.name?.takeIf { it.isNotBlank() } ?: "Camera") + " • " + cam.connectCode
    tvInfo.text = "Live chỉ hoạt động khi ESP32 đang upload clip."

    startLiveStream(connectCode = cam.connectCode, tvInfo = tvInfo, imgLive = imgLive)
  }

  private fun startLiveStream(connectCode: String, tvInfo: TextView, imgLive: ImageView) {
    liveJob?.cancel()
    tvInfo.text = "Đang kết nối live..."
    imgLive.setImageDrawable(null)

    liveJob = viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
      val url = api.liveUrl(connectCode)
      val req = Request.Builder().url(url).get().build()

      try {
        http.newCall(req).execute().use { resp ->
          if (!resp.isSuccessful) {
            withContext(Dispatchers.Main) {
              tvInfo.text = "Live lỗi: HTTP ${resp.code}"
            }
            return@use
          }

          val contentType = resp.header("Content-Type") ?: ""
          val boundary = parseBoundary(contentType) ?: "projectIIIcam"
          val delimiter = "--" + boundary

          val body = resp.body ?: run {
            withContext(Dispatchers.Main) { tvInfo.text = "Live lỗi: empty body" }
            return@use
          }

          val source = body.source()
          var showedFirstFrame = false

          while (isActive && !source.exhausted()) {
            val line = source.readUtf8Line() ?: break
            if (!line.startsWith(delimiter)) continue
            if (line.startsWith(delimiter + "--")) break

            var contentLength: Int? = null
            while (true) {
              val h = source.readUtf8Line() ?: return@use
              if (h.isEmpty()) break
              if (h.startsWith("Content-Length", ignoreCase = true)) {
                contentLength = h.substringAfter(':', "").trim().toIntOrNull()
              }
            }

            val len = contentLength ?: continue
            if (len <= 0) continue

            val bytes = source.readByteArray(len.toLong())
            // consume trailing CRLF after JPEG
            source.readUtf8Line()

            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: continue

            withContext(Dispatchers.Main) {
              imgLive.setImageBitmap(bmp)
              if (!showedFirstFrame) {
                showedFirstFrame = true
                tvInfo.text = "Live đang chạy"
              }
            }
          }

          if (!showedFirstFrame) {
            withContext(Dispatchers.Main) {
              tvInfo.text = "Không nhận được frame live (ESP32 chưa upload?)"
            }
          }
        }
      } catch (e: Exception) {
        withContext(Dispatchers.Main) {
          tvInfo.text = "Live lỗi: ${e.message ?: "NETWORK_ERROR"}"
        }
      }
    }
  }

  private fun parseBoundary(contentType: String): String? {
    val idx = contentType.indexOf("boundary=", ignoreCase = true)
    if (idx < 0) return null
    var b = contentType.substring(idx + "boundary=".length).trim()
    if (b.startsWith('"') && b.endsWith('"') && b.length >= 2) b = b.substring(1, b.length - 1)
    if (b.startsWith("--")) b = b.removePrefix("--")
    return b.takeIf { it.isNotBlank() }
  }

  override fun onDestroyView() {
    liveJob?.cancel()
    super.onDestroyView()
  }

  private fun refreshVideos(tvEmpty: TextView, silent: Boolean = false) {
    val cam = selected ?: run {
      videoAdapter.submit(emptyList())
      tvEmpty.visibility = View.VISIBLE
      return
    }

    viewLifecycleOwner.lifecycleScope.launch {
      val res = api.getCameraVideos(cam.connectCode, limit = 50)
      if (!res.ok) {
        if (!silent) Toast.makeText(requireContext(), res.error ?: "LOAD_FAILED", Toast.LENGTH_SHORT).show()
        return@launch
      }

      val videos = res.videos
      videoAdapter.submit(videos)
      tvEmpty.visibility = if (videos.isEmpty()) View.VISIBLE else View.GONE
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

    val dm = requireContext().getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    dm.enqueue(req)
    Toast.makeText(requireContext(), "Đang tải...", Toast.LENGTH_SHORT).show()
  }
}
