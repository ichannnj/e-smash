import http from "k6/http";
import { WebSocket } from "k6/websockets";
import { check, sleep } from "k6";

const API_URL = (__ENV.API_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const WS_URL = API_URL.replace(/^http/, "ws") + "/socket.io/?EIO=4&transport=websocket";

export const options = {
  stages: [
    { duration: "15s", target: 15 },
    { duration: "30s", target: 30 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<400"],
    ws_connecting: ["p(95)<500"],
    checks: ["rate>0.99"],
  },
};

export default function () {
  const liveRes = http.get(`${API_URL}/health/live`);
  check(liveRes, {
    "health/live status 200": (r) => r.status === 200,
  });

  const readyRes = http.get(`${API_URL}/health/ready`);
  check(readyRes, {
    "health/ready status 200": (r) => r.status === 200,
    "postgres and redis up": (r) => {
      try {
        const body = r.json();
        return body && body.postgres === "up" && body.redis === "up";
      } catch {
        return false;
      }
    },
  });

  const ws = new WebSocket(WS_URL);
  ws.onopen = () => {
    // Engine.IO v4 open packet ("0...") precedes Socket.IO namespace connect ("40")
    ws.send("40");
  };
  ws.onmessage = (e) => {
    if (typeof e.data === "string" && e.data.startsWith("40")) {
      check(e.data, {
        "socket.io namespace connected": (d) => d.startsWith("40"),
      });
      ws.close();
    }
  };

  sleep(0.5);
}
