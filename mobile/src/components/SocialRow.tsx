import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { authService, ServiceError } from "../services";
import type { SocialProvider } from "../services";
import { colors } from "../theme";
import { T } from "./T";

/** "───── or ─────" followed by Google / Facebook buttons (login and signup screens). */
export function SocialRow() {
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const items: { provider: SocialProvider; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
    { provider: "google", icon: "logo-google", label: "Google" },
    { provider: "facebook", icon: "logo-facebook", label: "Facebook" },
  ];

  async function go(provider: SocialProvider) {
    setNote(null);
    setBusy(provider);
    try {
      await authService.signInWithProvider(provider);
      // Signed in: the app switches to the main screens by itself.
    } catch (e) {
      // Backing out of the Google/Facebook screen is not an error worth showing.
      if (!(e instanceof ServiceError && e.code === "cancelled")) {
        setNote(e instanceof ServiceError ? e.message : "Sign-in failed. Please try again.");
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ marginTop: 22 }}>
      <View style={styles.divider}>
        <View style={styles.line} />
        <T variant="small" color="rgba(218,241,222,0.8)">
          or continue with
        </T>
        <View style={styles.line} />
      </View>
      <View style={styles.row}>
        {items.map((i) => (
          <Pressable
            key={i.provider}
            accessibilityRole="button"
            accessibilityLabel={`Continue with ${i.label}`}
            disabled={busy !== null}
            onPress={() => go(i.provider)}
            style={[styles.btn, busy !== null && { opacity: 0.6 }]}
          >
            {busy === i.provider ? <ActivityIndicator color={colors.light} /> : <Ionicons name={i.icon} size={22} color={colors.light} />}
            <T variant="title" color={colors.light}>
              {i.label}
            </T>
          </Pressable>
        ))}
      </View>
      {note && (
        <T variant="small" color="#FFB4A8" style={{ textAlign: "center", marginTop: 10 }}>
          {note}
        </T>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  line: { flex: 1, height: 1, backgroundColor: "rgba(218,241,222,0.35)" },
  row: { flexDirection: "row", gap: 12, marginTop: 16 },
  btn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 18, borderWidth: 1, borderColor: "rgba(218,241,222,0.4)", backgroundColor: "rgba(255,255,255,0.08)" },
});
