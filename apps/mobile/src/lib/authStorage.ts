import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { getBrowserWindow } from "./browser";

export interface AuthStorageAdapter {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

const webStorage: AuthStorageAdapter = {
  getItem(key) {
    return getBrowserWindow()?.localStorage.getItem(key) ?? null;
  },
  setItem(key, value) {
    getBrowserWindow()?.localStorage.setItem(key, value);
  },
  removeItem(key) {
    getBrowserWindow()?.localStorage.removeItem(key);
  },
};

export const authStorage: AuthStorageAdapter = Platform.OS === "web" ? webStorage : AsyncStorage;
