#pragma once

#include <Arduino.h>

namespace camurl {

struct ParsedUrl {
  bool ok;
  bool https;
  String host;
  uint16_t port;
  String path;
};

ParsedUrl parseUrl(const String &url);

} // namespace camurl
