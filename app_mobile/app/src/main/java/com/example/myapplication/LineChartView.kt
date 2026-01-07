package com.example.myapplication

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.View

class LineChartView @JvmOverloads constructor(
  context: Context,
  attrs: AttributeSet? = null,
) : View(context, attrs) {

  private val axisPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeWidth = 2f
    color = 0xFFCCCCCC.toInt()
  }

  private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeWidth = 3f
    color = 0xFF1E1E1E.toInt() // reuse bottom-nav dark tone
  }

  private var values: List<Float> = emptyList()

  fun setSeries(v: List<Float>) {
    values = v
    invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)

    val w = width.toFloat()
    val h = height.toFloat()
    if (w <= 0f || h <= 0f) return

    val padLeft = paddingLeft.toFloat() + 8f
    val padRight = paddingRight.toFloat() + 8f
    val padTop = paddingTop.toFloat() + 8f
    val padBottom = paddingBottom.toFloat() + 8f

    val left = padLeft
    val top = padTop
    val right = w - padRight
    val bottom = h - padBottom

    // axes
    canvas.drawLine(left, bottom, right, bottom, axisPaint)
    canvas.drawLine(left, top, left, bottom, axisPaint)

    if (values.isEmpty()) return

    val minV = values.minOrNull() ?: 0f
    val maxV = values.maxOrNull() ?: 0f
    val span = (maxV - minV).takeIf { it > 0f } ?: 1f

    val n = values.size
    if (n < 2) return

    val dx = (right - left) / (n - 1)

    val path = Path()
    for (i in 0 until n) {
      val x = left + dx * i
      val v = values[i]
      val norm = (v - minV) / span
      val y = bottom - norm * (bottom - top)
      if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
    }

    canvas.drawPath(path, linePaint)
  }
}
