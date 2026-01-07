#pragma once

#include <Arduino.h>

namespace camchunk {

template <typename ClientT>
bool writeChunk(ClientT &client, const uint8_t *data, size_t len) {
  char hexLen[16];
  snprintf(hexLen, sizeof(hexLen), "%x\r\n", (unsigned)len);
  if (client.write((const uint8_t *)hexLen, strlen(hexLen)) != strlen(hexLen)) return false;
  if (len > 0) {
    if (client.write(data, len) != len) return false;
  }
  if (client.write((const uint8_t *)"\r\n", 2) != 2) return false;
  return true;
}

template <typename ClientT>
bool writeChunkStr(ClientT &client, const String &s) {
  return writeChunk(client, (const uint8_t *)s.c_str(), s.length());
}

template <typename ClientT>
void finishChunked(ClientT &client) {
  client.write((const uint8_t *)"0\r\n\r\n", 5);
}

} // namespace camchunk
