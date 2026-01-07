#include "cam_url.h"

namespace camurl {

ParsedUrl parseUrl(const String &url) {
  ParsedUrl u;
  u.ok = false;
  u.https = false;
  u.port = 80;
  u.path = "/";

  String s = url;
  s.trim();
  if (s.startsWith("https://")) {
    u.https = true;
    u.port = 443;
    s.remove(0, 8);
  } else if (s.startsWith("http://")) {
    u.https = false;
    u.port = 80;
    s.remove(0, 7);
  } else {
    return u;
  }

  int slash = s.indexOf('/');
  String hostPort = (slash >= 0) ? s.substring(0, slash) : s;
  u.path = (slash >= 0) ? s.substring(slash) : "/";

  int colon = hostPort.indexOf(':');
  if (colon >= 0) {
    u.host = hostPort.substring(0, colon);
    u.port = (uint16_t)hostPort.substring(colon + 1).toInt();
  } else {
    u.host = hostPort;
  }

  u.host.trim();
  if (u.host.length() == 0) return u;
  if (!u.path.startsWith("/")) u.path = "/" + u.path;
  u.ok = true;
  return u;
}

} // namespace camurl
