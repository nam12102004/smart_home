package com.example.myapplication

import android.app.AlertDialog
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ListView
import android.widget.ArrayAdapter
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import com.google.android.material.button.MaterialButtonToggleGroup
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

class AutoFragment : Fragment() {
  private val api = AutomationApi()
  private val deviceApi = DeviceApi()
  private lateinit var store: AuthStore

  private var devices: List<DeviceDto> = emptyList()

  private lateinit var modeToggle: MaterialButtonToggleGroup
  private lateinit var recycler: RecyclerView
  private lateinit var btnAdd: MaterialButton

  private lateinit var planAdapter: PlanAdapter
  private lateinit var scheduleAdapter: ScheduleAdapter

  private enum class Mode { PLANS, SCHEDULES }
  private var mode: Mode = Mode.PLANS

  override fun onCreateView(
    inflater: LayoutInflater,
    container: ViewGroup?,
    savedInstanceState: Bundle?
  ): View = inflater.inflate(R.layout.fragment_auto, container, false)

  override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
    store = AuthStore(requireContext())

    modeToggle = view.findViewById(R.id.modeToggle)
    recycler = view.findViewById(R.id.recycler)
    btnAdd = view.findViewById(R.id.btnAdd)

    planAdapter = PlanAdapter(
      onToggle = { item, enabled -> setPlanEnabled(item, enabled) },
      onDelete = { item -> deletePlan(item) },
    )

    scheduleAdapter = ScheduleAdapter(
      onToggle = { item, enabled -> setScheduleEnabled(item, enabled) },
      onDelete = { item -> deleteSchedule(item) },
    )

    recycler.layoutManager = LinearLayoutManager(requireContext())

    // default selection
    view.findViewById<MaterialButton>(R.id.btnPlans).isChecked = true
    setMode(Mode.PLANS)

    modeToggle.addOnButtonCheckedListener { _, checkedId, isChecked ->
      if (!isChecked) return@addOnButtonCheckedListener
      when (checkedId) {
        R.id.btnPlans -> setMode(Mode.PLANS)
        R.id.btnSchedules -> setMode(Mode.SCHEDULES)
      }
    }

    btnAdd.setOnClickListener {
      when (mode) {
        Mode.PLANS -> showCreatePlanDialog()
        Mode.SCHEDULES -> showCreateScheduleDialog()
      }
    }

    refreshDevicesAndCurrentList()
  }

  private fun requireUserIdOrToast(): String? {
    val userId = store.getUserId()
    if (userId.isNullOrBlank()) {
      Toast.makeText(requireContext(), "Thiếu userId, hãy đăng nhập lại", Toast.LENGTH_SHORT).show()
      return null
    }
    return userId
  }

  private fun setMode(newMode: Mode) {
    mode = newMode
    recycler.adapter = if (mode == Mode.PLANS) planAdapter else scheduleAdapter
    btnAdd.text = if (mode == Mode.PLANS) "Thêm kế hoạch" else "Thêm lịch trình"
    refreshCurrentList()
  }

  private fun refreshDevicesAndCurrentList() {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      val devRes = deviceApi.listDevices(userId)
      if (devRes.ok) devices = devRes.devices
      refreshCurrentList()
    }
  }

  private fun refreshCurrentList() {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      if (mode == Mode.PLANS) {
        val res = api.listAutomations(userId)
        if (res.ok) planAdapter.submit(res.items)
      } else {
        val res = api.listSchedules(userId)
        if (res.ok) scheduleAdapter.submit(res.items)
      }
    }
  }

  private fun setPlanEnabled(item: AutomationPlanDto, enabled: Boolean) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      api.updateAutomation(userId, item.id, JSONObject().put("enabled", enabled))
      refreshCurrentList()
    }
  }

  private fun deletePlan(item: AutomationPlanDto) {
    val userId = requireUserIdOrToast() ?: return
    AlertDialog.Builder(requireContext())
      .setTitle("Xóa kế hoạch?")
      .setMessage(item.name)
      .setNegativeButton("Hủy", null)
      .setPositiveButton("Xóa") { _, _ ->
        viewLifecycleOwner.lifecycleScope.launch {
          api.deleteAutomation(userId, item.id)
          refreshCurrentList()
        }
      }
      .show()
  }

  private fun setScheduleEnabled(item: ScheduleDto, enabled: Boolean) {
    val userId = requireUserIdOrToast() ?: return
    viewLifecycleOwner.lifecycleScope.launch {
      api.updateSchedule(userId, item.id, JSONObject().put("enabled", enabled))
      refreshCurrentList()
    }
  }

  private fun deleteSchedule(item: ScheduleDto) {
    val userId = requireUserIdOrToast() ?: return
    AlertDialog.Builder(requireContext())
      .setTitle("Xóa lịch trình?")
      .setMessage(item.name)
      .setNegativeButton("Hủy", null)
      .setPositiveButton("Xóa") { _, _ ->
        viewLifecycleOwner.lifecycleScope.launch {
          api.deleteSchedule(userId, item.id)
          refreshCurrentList()
        }
      }
      .show()
  }

  private fun showCreatePlanDialog() {
    if (devices.isEmpty()) {
      Toast.makeText(requireContext(), "Chưa có thiết bị. Hãy kết nối thiết bị trước.", Toast.LENGTH_SHORT).show()
      return
    }

    val root = layoutInflater.inflate(R.layout.dialog_create_plan, null, false)
    val edtName = root.findViewById<EditText>(R.id.edtPlanName)
    val spPriority = root.findViewById<Spinner>(R.id.spPriority)
    val spRepeat = root.findViewById<Spinner>(R.id.spRepeatMode)
    val condContainer = root.findViewById<LinearLayout>(R.id.condContainer)
    val stepContainer = root.findViewById<LinearLayout>(R.id.stepContainer)
    val btnAddCond = root.findViewById<MaterialButton>(R.id.btnAddCond)
    val btnAddStep = root.findViewById<MaterialButton>(R.id.btnAddStep)
    val btnAddNotifyStep = root.findViewById<MaterialButton>(R.id.btnAddNotifyStep)

    spPriority.adapter = ArrayAdapter(
      requireContext(),
      android.R.layout.simple_spinner_dropdown_item,
      listOf("Ưu tiên 1", "Ưu tiên 2", "Ưu tiên 3")
    )
    spPriority.setSelection(0)

    spRepeat.adapter = ArrayAdapter(
      requireContext(),
      android.R.layout.simple_spinner_dropdown_item,
      listOf("while_true", "once")
    )
    spRepeat.setSelection(0)

    fun addConditionRow(deviceIndex: Int, sensorKeyPreset: String) {
      val row = layoutInflater.inflate(R.layout.item_condition_row, condContainer, false)
      val spDevice = row.findViewById<Spinner>(R.id.spDevice)
      val spSensor = row.findViewById<Spinner>(R.id.spSensor)
      val spOp = row.findViewById<Spinner>(R.id.spOp)
      val edtValue = row.findViewById<EditText>(R.id.edtValue)
      val spBoolValue = row.findViewById<Spinner>(R.id.spBoolValue)

      val opsNumber = listOf(">", ">=", "<", "<=", "==", "!=")
      val opsEq = listOf("==", "!=")
      spOp.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, opsNumber)

      spDevice.adapter = ArrayAdapter(
        requireContext(),
        android.R.layout.simple_spinner_dropdown_item,
        devices.map { it.name }
      )

      fun updateSensors(idx: Int): List<String> {
        val dev = devices.getOrNull(idx)
        val keys = dev?.sensors
          ?.filter { it.isEnabled }
          ?.map { it.key }
          ?.filter { it.isNotBlank() }
          ?: emptyList()
        val list = if (keys.isEmpty()) listOf(sensorKeyPreset) else keys
        spSensor.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, list)
        return list
      }

      spDevice.setSelection(deviceIndex.coerceIn(0, (devices.size - 1).coerceAtLeast(0)), false)
      val sensorKeys = updateSensors(deviceIndex)
      val sensorPos = sensorKeys.indexOf(sensorKeyPreset).takeIf { it >= 0 } ?: 0
      spSensor.setSelection(sensorPos, false)

      val dev = devices.getOrNull(deviceIndex)
      val dataType = dev?.sensors?.firstOrNull { it.key == sensorKeyPreset }?.dataType
      val inferredType = when {
        sensorKeyPreset.equals("pir", true) -> "boolean"
        sensorKeyPreset.equals("rfidUid", true) -> "string"
        !dataType.isNullOrBlank() -> dataType
        else -> "number"
      }

      if (inferredType == "boolean") {
        spOp.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, opsEq)
        spBoolValue.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, listOf("true", "false"))
        spBoolValue.visibility = View.VISIBLE
        edtValue.visibility = View.GONE
        edtValue.setText("")
      } else {
        spBoolValue.visibility = View.GONE
        edtValue.visibility = View.VISIBLE
        if (inferredType == "string") {
          spOp.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, opsEq)
          edtValue.inputType = android.text.InputType.TYPE_CLASS_TEXT
          edtValue.hint = "Mã"
        } else {
          spOp.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, opsNumber)
          edtValue.inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
          edtValue.hint = "Giá trị"
        }
      }

      // User must pick function via picker (not just device).
      spDevice.isEnabled = false
      spSensor.isEnabled = false

      row.findViewById<MaterialButton>(R.id.btnRemove).setOnClickListener {
        condContainer.removeView(row)
      }

      condContainer.addView(row)
    }

    fun addStepRow(deviceIndex: Int, controlKeyPreset: String) {
      val row = layoutInflater.inflate(R.layout.item_step_row, stepContainer, false)
      val spDevice = row.findViewById<Spinner>(R.id.spDevice)
      val spControl = row.findViewById<Spinner>(R.id.spControl)

      spDevice.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, devices.map { it.name })

      fun updateControls(idx: Int): List<String> {
        val dev = devices.getOrNull(idx)
        val keys = dev?.controls
          ?.filter { it.isEnabled }
          ?.map { it.key }
          ?.filter { it.isNotBlank() }
          ?: emptyList()
        val list = if (keys.isEmpty()) listOf(controlKeyPreset) else keys
        spControl.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, list)
        return list
      }

      spDevice.setSelection(deviceIndex.coerceIn(0, (devices.size - 1).coerceAtLeast(0)), false)
      val controlKeys = updateControls(deviceIndex)
      val controlPos = controlKeys.indexOf(controlKeyPreset).takeIf { it >= 0 } ?: 0
      spControl.setSelection(controlPos, false)

      spDevice.isEnabled = false
      spControl.isEnabled = false

      row.findViewById<MaterialButton>(R.id.btnRemove).setOnClickListener {
        stepContainer.removeView(row)
      }

      stepContainer.addView(row)
    }

    fun addNotifyStepRow() {
      val row = layoutInflater.inflate(R.layout.item_notify_step_row, stepContainer, false)
      row.findViewById<MaterialButton>(R.id.btnRemove).setOnClickListener {
        stepContainer.removeView(row)
      }
      stepContainer.addView(row)
    }

    btnAddCond.setOnClickListener {
      showPickSensorDialog { deviceIndex, sensorKey ->
        addConditionRow(deviceIndex, sensorKey)
      }
    }

    btnAddStep.setOnClickListener {
      showPickControlDialog { deviceIndex, controlKey ->
        addStepRow(deviceIndex, controlKey)
      }
    }

    btnAddNotifyStep.setOnClickListener {
      addNotifyStepRow()
    }

    AlertDialog.Builder(requireContext())
      .setTitle("Tạo kế hoạch")
      .setView(root)
      .setNegativeButton("Hủy", null)
      .setPositiveButton("Lưu") { _, _ ->
        createPlanFromUi(
          name = edtName.text?.toString()?.trim().orEmpty(),
          priority = (spPriority.selectedItemPosition + 1).coerceIn(1, 3),
          repeatMode = spRepeat.selectedItem?.toString() ?: "while_true",
          condContainer = condContainer,
          stepContainer = stepContainer,
        )
      }
      .show()
  }

  private fun showPickSensorDialog(onPicked: (deviceIndex: Int, sensorKey: String) -> Unit) {
    showPickFunctionDialog(
      title = "Chọn điều kiện",
      functionsTitle = "Cảm biến (sensor)",
      getFunctions = { dev ->
        dev.sensors
          .filter { it.isEnabled }
          .map {
            val display = it.label?.takeIf { l -> l.isNotBlank() } ?: it.key
            display to it.key
          }
      },
      onPicked = { deviceIndex, key -> onPicked(deviceIndex, key) },
    )
  }

  private fun showPickControlDialog(onPicked: (deviceIndex: Int, controlKey: String) -> Unit) {
    showPickFunctionDialog(
      title = "Chọn hành động",
      functionsTitle = "Điều khiển (control)",
      getFunctions = { dev ->
        dev.controls
          .filter { it.isEnabled }
          .map {
            val display = it.label?.takeIf { l -> l.isNotBlank() } ?: it.key
            display to it.key
          }
      },
      onPicked = { deviceIndex, key -> onPicked(deviceIndex, key) },
    )
  }

  private fun showPickFunctionDialog(
    title: String,
    functionsTitle: String,
    getFunctions: (DeviceDto) -> List<Pair<String, String>>,
    onPicked: (deviceIndex: Int, functionKey: String) -> Unit,
  ) {
    if (devices.isEmpty()) {
      Toast.makeText(requireContext(), "Chưa có thiết bị", Toast.LENGTH_SHORT).show()
      return
    }

    fun dp(dp: Int): Int = (dp * resources.displayMetrics.density).toInt()

    val view = LinearLayout(requireContext()).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(12), dp(12), dp(12), dp(12))
      layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
    }

    val txtDevicesTitle = TextView(requireContext()).apply {
      text = "Thiết bị"
      setTypeface(typeface, android.graphics.Typeface.BOLD)
    }
    val lvDevices = ListView(requireContext()).apply {
      layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(140))
      choiceMode = ListView.CHOICE_MODE_SINGLE
    }

    val spacer = View(requireContext()).apply {
      layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(10))
    }

    val txtFunctionsTitleView = TextView(requireContext()).apply {
      text = functionsTitle
      setTypeface(typeface, android.graphics.Typeface.BOLD)
    }
    val lvFunctions = ListView(requireContext()).apply {
      layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(180))
    }

    view.addView(txtDevicesTitle)
    view.addView(lvDevices)
    view.addView(spacer)
    view.addView(txtFunctionsTitleView)
    view.addView(lvFunctions)

    val deviceNames = devices.map { it.name.ifBlank { it.id } }
    val deviceAdapter = ArrayAdapter(requireContext(), android.R.layout.simple_list_item_single_choice, deviceNames)
    lvDevices.adapter = deviceAdapter

    var selectedDeviceIndex = 0
    var functionPairs: List<Pair<String, String>> = emptyList() // (display, key)

    fun updateFunctions(deviceIndex: Int) {
      val dev = devices.getOrNull(deviceIndex)
      functionPairs = if (dev != null) getFunctions(dev) else emptyList()
      val display = functionPairs.map { it.first }
      lvFunctions.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_list_item_1, display)
    }

    updateFunctions(0)
    lvDevices.setItemChecked(0, true)

    lvDevices.setOnItemClickListener { _, _, pos, _ ->
      selectedDeviceIndex = pos
      updateFunctions(pos)
    }

    val dlg = AlertDialog.Builder(requireContext())
      .setTitle(title)
      .setView(view)
      .setNegativeButton("Hủy", null)
      .create()

    lvFunctions.setOnItemClickListener { _, _, pos, _ ->
      val pair = functionPairs.getOrNull(pos)
      val key = pair?.second
      if (key.isNullOrBlank()) {
        Toast.makeText(requireContext(), "Thiếu chức năng", Toast.LENGTH_SHORT).show()
        return@setOnItemClickListener
      }
      onPicked(selectedDeviceIndex, key)
      dlg.dismiss()
    }

    dlg.show()
  }

  private fun createPlanFromUi(
    name: String,
    priority: Int,
    repeatMode: String,
    condContainer: LinearLayout,
    stepContainer: LinearLayout,
  ) {
    val userId = requireUserIdOrToast() ?: return
    if (name.isBlank()) {
      Toast.makeText(requireContext(), "Thiếu tên kế hoạch", Toast.LENGTH_SHORT).show()
      return
    }

    val conditions = JSONArray()
    for (i in 0 until condContainer.childCount) {
      val row = condContainer.getChildAt(i)
      val spDevice = row.findViewById<Spinner>(R.id.spDevice)
      val spSensor = row.findViewById<Spinner>(R.id.spSensor)
      val spOp = row.findViewById<Spinner>(R.id.spOp)
      val edtValue = row.findViewById<EditText>(R.id.edtValue)
      val spBoolValue = row.findViewById<Spinner>(R.id.spBoolValue)

      val dev = devices.getOrNull(spDevice.selectedItemPosition) ?: continue
      val sensorKey = spSensor.selectedItem?.toString().orEmpty()
      val op = spOp.selectedItem?.toString().orEmpty()

      val dataType = dev.sensors.firstOrNull { it.key == sensorKey }?.dataType
      val inferredType = when {
        sensorKey.equals("pir", true) -> "boolean"
        sensorKey.equals("rfidUid", true) -> "string"
        !dataType.isNullOrBlank() -> dataType
        else -> "number"
      }

      val value: Any = when (inferredType) {
        "boolean" -> {
          val s = spBoolValue.selectedItem?.toString()?.lowercase() ?: return
          s == "true"
        }
        "string" -> {
          val s = edtValue.text?.toString()?.trim().orEmpty()
          if (s.isBlank()) return
          s
        }
        else -> {
          val n = edtValue.text?.toString()?.toDoubleOrNull() ?: return
          n
        }
      }

      conditions.put(JSONObject()
        .put("deviceId", dev.id)
        .put("sensorKey", sensorKey)
        .put("op", op)
        .put("value", value)
      )
    }

    val steps = JSONArray()
    val stepIntervalsByResource = mutableMapOf<String, MutableList<Pair<Long, Long>>>()
    for (i in 0 until stepContainer.childCount) {
      val row = stepContainer.getChildAt(i)

      val notifyTitle = row.findViewById<EditText?>(R.id.edtNotifyTitle)
      if (notifyTitle != null) {
        val title = notifyTitle.text?.toString()?.trim().orEmpty()
        val body = row.findViewById<EditText>(R.id.edtNotifyBody).text?.toString()?.trim().orEmpty()
        val delaySec = row.findViewById<EditText>(R.id.edtDelay).text?.toString()?.toLongOrNull() ?: 0L
        val startMs = delaySec.coerceAtLeast(0L) * 1000L
        if (title.isNotBlank() || body.isNotBlank()) {
          steps.put(
            JSONObject()
              .put("kind", "notify")
              .put("title", title)
              .put("body", body)
              .put("delayMs", startMs)
          )
        }
        continue
      }

      val spDevice = row.findViewById<Spinner>(R.id.spDevice)
      val spControl = row.findViewById<Spinner>(R.id.spControl)
      val sw = row.findViewById<com.google.android.material.switchmaterial.SwitchMaterial>(R.id.switchValue)
      val edtDelay = row.findViewById<EditText>(R.id.edtDelay)
      val edtDuration = row.findViewById<EditText>(R.id.edtDuration)

      val dev = devices.getOrNull(spDevice.selectedItemPosition) ?: continue
      val controlKey = spControl.selectedItem?.toString().orEmpty()
      val delaySec = edtDelay.text?.toString()?.toLongOrNull() ?: 0L
      val durationSec = edtDuration.text?.toString()?.toLongOrNull() ?: 0L

      val startMs = delaySec.coerceAtLeast(0L) * 1000L
      val durationMs = durationSec.coerceAtLeast(0L) * 1000L
      val endMs = if (durationMs > 0L) startMs + durationMs else Long.MAX_VALUE
      val rk = dev.id + ":" + controlKey
      val list = stepIntervalsByResource.getOrPut(rk) { mutableListOf() }
      list.add(Pair(startMs, endMs))

      steps.put(
        JSONObject()
          .put("kind", "control")
          .put("deviceId", dev.id)
          .put("controlKey", controlKey)
          .put("value", sw.isChecked)
          .put("stopValue", false)
          .put("delayMs", startMs)
          .put("durationMs", durationMs)
      )
    }

    // Client-side validate: no duplicate start time or overlap for same device function
    for ((_, intervals) in stepIntervalsByResource) {
      val sorted = intervals.sortedWith(compareBy<Pair<Long, Long>> { it.first }.thenBy { it.second })
      for (j in 1 until sorted.size) {
        val prev = sorted[j - 1]
        val cur = sorted[j]
        if (cur.first == prev.first) {
          Toast.makeText(requireContext(), "Trùng thời điểm hành động (delay)", Toast.LENGTH_SHORT).show()
          return
        }
        if (cur.first < prev.second) {
          Toast.makeText(requireContext(), "Hành động bị chồng thời gian (duration)", Toast.LENGTH_SHORT).show()
          return
        }
      }
    }

    if (conditions.length() == 0 || steps.length() == 0) {
      Toast.makeText(requireContext(), "Thiếu điều kiện/hành động", Toast.LENGTH_SHORT).show()
      return
    }

    val body = JSONObject()
      .put("name", name)
      .put("priority", priority)
      .put("repeatMode", repeatMode)
      .put("conditions", conditions)
      .put("steps", steps)

    viewLifecycleOwner.lifecycleScope.launch {
      val res = api.createAutomation(userId, body)
      if (!res.ok) {
        Toast.makeText(requireContext(), res.error ?: "Tạo thất bại", Toast.LENGTH_SHORT).show()
      }
      refreshCurrentList()
    }
  }

  private fun showCreateScheduleDialog() {
    if (devices.isEmpty()) {
      Toast.makeText(requireContext(), "Chưa có thiết bị. Hãy kết nối thiết bị trước.", Toast.LENGTH_SHORT).show()
      return
    }

    val root = layoutInflater.inflate(R.layout.dialog_create_schedule, null, false)
    val edtName = root.findViewById<EditText>(R.id.edtScheduleName)
    val spPriority = root.findViewById<Spinner>(R.id.spPriority)
    val txtRunAt = root.findViewById<TextView>(R.id.txtRunAt)
    val btnPickRunAt = root.findViewById<MaterialButton>(R.id.btnPickRunAt)
    val stepContainer = root.findViewById<LinearLayout>(R.id.stepContainer)
    val btnAddStep = root.findViewById<MaterialButton>(R.id.btnAddStep)

    spPriority.adapter = ArrayAdapter(
      requireContext(),
      android.R.layout.simple_spinner_dropdown_item,
      listOf("Ưu tiên 1", "Ưu tiên 2", "Ưu tiên 3")
    )
    spPriority.setSelection(0)

    val runAtCal = Calendar.getInstance()
    var runAtIso: String? = null

    fun updateRunAtText() {
      txtRunAt.text = runAtIso ?: "Chưa chọn"
    }
    updateRunAtText()

    fun addStepRow(deviceIndex: Int, controlKeyPreset: String) {
      val row = layoutInflater.inflate(R.layout.item_step_row, stepContainer, false)
      val spDevice = row.findViewById<Spinner>(R.id.spDevice)
      val spControl = row.findViewById<Spinner>(R.id.spControl)

      spDevice.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, devices.map { it.name })

      fun updateControls(idx: Int): List<String> {
        val dev = devices.getOrNull(idx)
        val keys = dev?.controls
          ?.filter { it.isEnabled }
          ?.map { it.key }
          ?.filter { it.isNotBlank() }
          ?: emptyList()
        val list = if (keys.isEmpty()) listOf(controlKeyPreset) else keys
        spControl.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, list)
        return list
      }

      spDevice.setSelection(deviceIndex.coerceIn(0, (devices.size - 1).coerceAtLeast(0)), false)
      val controlKeys = updateControls(deviceIndex)
      val controlPos = controlKeys.indexOf(controlKeyPreset).takeIf { it >= 0 } ?: 0
      spControl.setSelection(controlPos, false)

      spDevice.isEnabled = false
      spControl.isEnabled = false

      row.findViewById<MaterialButton>(R.id.btnRemove).setOnClickListener {
        stepContainer.removeView(row)
      }
      stepContainer.addView(row)
    }

    btnAddStep.setOnClickListener {
      showPickControlDialog { deviceIndex, controlKey ->
        addStepRow(deviceIndex, controlKey)
      }
    }

    btnPickRunAt.setOnClickListener {
      val cal = Calendar.getInstance()
      DatePickerDialog(
        requireContext(),
        { _, y, m, d ->
          runAtCal.set(Calendar.YEAR, y)
          runAtCal.set(Calendar.MONTH, m)
          runAtCal.set(Calendar.DAY_OF_MONTH, d)

          TimePickerDialog(
            requireContext(),
            { _, hourOfDay, minute ->
              runAtCal.set(Calendar.HOUR_OF_DAY, hourOfDay)
              runAtCal.set(Calendar.MINUTE, minute)
              runAtCal.set(Calendar.SECOND, 0)
              runAtCal.set(Calendar.MILLISECOND, 0)

              runAtIso = String.format(
                "%04d-%02d-%02dT%02d:%02d:00",
                runAtCal.get(Calendar.YEAR),
                runAtCal.get(Calendar.MONTH) + 1,
                runAtCal.get(Calendar.DAY_OF_MONTH),
                runAtCal.get(Calendar.HOUR_OF_DAY),
                runAtCal.get(Calendar.MINUTE)
              )
              updateRunAtText()
            },
            cal.get(Calendar.HOUR_OF_DAY),
            cal.get(Calendar.MINUTE),
            true
          ).show()
        },
        cal.get(Calendar.YEAR),
        cal.get(Calendar.MONTH),
        cal.get(Calendar.DAY_OF_MONTH)
      ).show()
    }

    AlertDialog.Builder(requireContext())
      .setTitle("Tạo lịch trình")
      .setView(root)
      .setNegativeButton("Hủy", null)
      .setPositiveButton("Lưu") { _, _ ->
        createScheduleFromUi(
          name = edtName.text?.toString()?.trim().orEmpty(),
          priority = (spPriority.selectedItemPosition + 1).coerceIn(1, 3),
          runAtIso = runAtIso,
          stepContainer = stepContainer,
        )
      }
      .show()
  }

  private fun createScheduleFromUi(
    name: String,
    priority: Int,
    runAtIso: String?,
    stepContainer: LinearLayout,
  ) {
    val userId = requireUserIdOrToast() ?: return
    if (name.isBlank()) {
      Toast.makeText(requireContext(), "Thiếu tên lịch trình", Toast.LENGTH_SHORT).show()
      return
    }

    if (runAtIso.isNullOrBlank()) {
      Toast.makeText(requireContext(), "Chọn thời gian chạy", Toast.LENGTH_SHORT).show()
      return
    }

    val steps = JSONArray()
    val stepIntervalsByResource = mutableMapOf<String, MutableList<Pair<Long, Long>>>()
    for (i in 0 until stepContainer.childCount) {
      val row = stepContainer.getChildAt(i)
      val spDevice = row.findViewById<Spinner>(R.id.spDevice)
      val spControl = row.findViewById<Spinner>(R.id.spControl)
      val sw = row.findViewById<com.google.android.material.switchmaterial.SwitchMaterial>(R.id.switchValue)
      val edtDelay = row.findViewById<EditText>(R.id.edtDelay)
      val edtDuration = row.findViewById<EditText>(R.id.edtDuration)

      val dev = devices.getOrNull(spDevice.selectedItemPosition) ?: continue
      val controlKey = spControl.selectedItem?.toString().orEmpty()
      val delaySec = edtDelay.text?.toString()?.toLongOrNull() ?: 0L
      val durationSec = edtDuration.text?.toString()?.toLongOrNull() ?: 0L

      val startMs = delaySec.coerceAtLeast(0L) * 1000L
      val durationMs = durationSec.coerceAtLeast(0L) * 1000L
      val endMs = if (durationMs > 0L) startMs + durationMs else Long.MAX_VALUE
      val rk = dev.id + ":" + controlKey
      val list = stepIntervalsByResource.getOrPut(rk) { mutableListOf() }
      list.add(Pair(startMs, endMs))

      steps.put(JSONObject()
        .put("deviceId", dev.id)
        .put("controlKey", controlKey)
        .put("value", sw.isChecked)
        .put("stopValue", false)
        .put("delayMs", startMs)
        .put("durationMs", durationMs)
      )
    }

    for ((_, intervals) in stepIntervalsByResource) {
      val sorted = intervals.sortedWith(compareBy<Pair<Long, Long>> { it.first }.thenBy { it.second })
      for (j in 1 until sorted.size) {
        val prev = sorted[j - 1]
        val cur = sorted[j]
        if (cur.first == prev.first) {
          Toast.makeText(requireContext(), "Trùng thời điểm hành động (delay)", Toast.LENGTH_SHORT).show()
          return
        }
        if (cur.first < prev.second) {
          Toast.makeText(requireContext(), "Hành động bị chồng thời gian (duration)", Toast.LENGTH_SHORT).show()
          return
        }
      }
    }

    if (steps.length() == 0) {
      Toast.makeText(requireContext(), "Thiếu hành động", Toast.LENGTH_SHORT).show()
      return
    }

    val body = JSONObject()
      .put("name", name)
      .put("priority", priority)
      .put("runAt", runAtIso)
      .put("steps", steps)

    viewLifecycleOwner.lifecycleScope.launch {
      val res = api.createSchedule(userId, body)
      if (!res.ok) {
        Toast.makeText(requireContext(), res.error ?: "Tạo thất bại", Toast.LENGTH_SHORT).show()
      }
      refreshCurrentList()
    }
  }
}

private class SimpleItemSelectedListener(
  private val onSelected: (pos: Int) -> Unit
) : android.widget.AdapterView.OnItemSelectedListener {
  override fun onItemSelected(parent: android.widget.AdapterView<*>?, view: View?, position: Int, id: Long) {
    onSelected(position)
  }

  override fun onNothingSelected(parent: android.widget.AdapterView<*>?) {
    // no-op
  }
}
