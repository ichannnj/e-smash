import http from "k6/http";
import { check, sleep } from "k6";

const API_URL = (__ENV.API_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

export const options = {
  vus: 3,
  duration: "20s",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

export default function () {
  const liveRes = http.get(`${API_URL}/health/live`);
  check(liveRes, {
    "health/live is 200": (r) => r.status === 200,
  });

  const readyRes = http.get(`${API_URL}/health/ready`);
  check(readyRes, {
    "health/ready is 200": (r) => r.status === 200,
  });

  sleep(0.5);
}
