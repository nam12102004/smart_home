package com.example.myapplication

object ServerConfig {
  // Backend chạy local tại port 80
  const val PORT = 80

  // NGROK PUBLIC URL:
  // - Với https://... ngrok sẽ dùng cổng 443 ở phía Internet (bạn KHÔNG cần thêm :80).
  // - Ngrok sẽ forward request về http://localhost:PORT (ở đây là 80) như cấu hình ngrok của bạn.
  const val BASE_URL = "https://irremovable-dung-ungradating.ngrok-free.dev"
}
