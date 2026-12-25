import { Platform } from "react-native";

declare const require: (id: string) => unknown;

interface NativeAudioPlayer {
  play(): void;
  seekTo(seconds: number): Promise<void>;
  remove(): void;
}

interface WebAudioParam {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
}

interface WebOscillatorNode {
  type: string;
  frequency: WebAudioParam;
  connect(destination: unknown): void;
  start(when: number): void;
  stop(when: number): void;
}

interface WebGainNode {
  gain: WebAudioParam;
  connect(destination: unknown): void;
}

interface WebAudioContext {
  state: string;
  currentTime: number;
  destination: unknown;
  resume(): Promise<void>;
  createOscillator(): WebOscillatorNode;
  createGain(): WebGainNode;
}

interface WebAudioGlobals {
  AudioContext?: new () => WebAudioContext;
  webkitAudioContext?: new () => WebAudioContext;
  window?: {
    addEventListener(event: string, handler: () => void, options?: { passive?: boolean }): void;
    removeEventListener(event: string, handler: () => void): void;
  };
}

let nativePlayer: NativeAudioPlayer | null = null;
let nativePlayerLoaded = false;
let audioContext: WebAudioContext | null = null;

function webGlobals(): WebAudioGlobals {
  return globalThis as unknown as WebAudioGlobals;
}

function getWebAudioContext(): WebAudioContext | null {
  if (Platform.OS !== "web") return null;
  if (audioContext) return audioContext;
  const globals = webGlobals();
  const Ctor = globals.AudioContext ?? globals.webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioContext = new Ctor();
  } catch {
    audioContext = null;
  }
  return audioContext;
}

function getNativePlayer(): NativeAudioPlayer | null {
  if (Platform.OS === "web" || nativePlayerLoaded) return nativePlayer;
  nativePlayerLoaded = true;
  try {
    const expoAudio = require("expo-audio") as {
      createAudioPlayer: (source: number) => NativeAudioPlayer;
    };
    const chimeAsset = require("../../assets/court-call.wav") as number;
    nativePlayer = expoAudio.createAudioPlayer(chimeAsset);
  } catch {
    nativePlayer = null;
  }
  return nativePlayer;
}

export function unlockWebAudio(): void {
  const context = getWebAudioContext();
  if (!context || context.state === "running") return;
  void context.resume().catch(() => undefined);
}

export function attachWebAudioUnlock(): () => void {
  if (Platform.OS !== "web") return () => undefined;
  const win = webGlobals().window;
  if (!win) return () => undefined;

  const handler = () => unlockWebAudio();
  const events = ["pointerdown", "keydown", "touchend"];
  for (const event of events) {
    win.addEventListener(event, handler, { passive: true });
  }
  return () => {
    for (const event of events) {
      win.removeEventListener(event, handler);
    }
  };
}

function playWebChime(): void {
  const context = getWebAudioContext();
  if (!context) return;
  void context
    .resume()
    .then(() => {
      const now = context.currentTime;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      gain.connect(context.destination);

      const tones: Array<[number, number]> = [
        [880, 0],
        [1174.66, 0.16],
      ];
      for (const [frequency, offset] of tones) {
        const oscillator = context.createOscillator();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, now + offset);
        oscillator.connect(gain);
        oscillator.start(now + offset);
        oscillator.stop(now + offset + 0.36);
      }
    })
    .catch(() => undefined);
}

export function playAlertChime(): void {
  if (Platform.OS === "web") {
    playWebChime();
    return;
  }
  const player = getNativePlayer();
  if (!player) return;
  try {
    void player
      .seekTo(0)
      .then(() => player.play())
      .catch(() => {
        try {
          player.play();
        } catch {
          // Audio is best-effort only.
        }
      });
  } catch {
    // Ignore devices without audio playback.
  }
}

export function releaseAlertAudio(): void {
  if (!nativePlayer) return;
  try {
    nativePlayer.remove();
  } catch {
    // Ignore already released players.
  }
  nativePlayer = null;
  nativePlayerLoaded = false;
}
