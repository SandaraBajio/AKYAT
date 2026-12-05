import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "../src/components/Button";
import { T } from "../src/components/T";
import { tap } from "../src/lib/haptics";
import { Input } from "../src/components/Input";
import { bookingsService, isMockMode, ServiceError, trailsService } from "../src/services";
import { FREE_MODE } from "../src/lib/firebase";
import { colors, peso, shared } from "../src/theme";
import type { Trail } from "../src/types";

const METHODS: { key: string; label: string; hint: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "gcash", label: "GCash", hint: "Pay with your GCash wallet", icon: "phone-portrait-outline" },
  { key: "maya", label: "Maya", hint: "Pay with your Maya wallet", icon: "wallet-outline" },
];

export default function Payment() {
  const { trailId, dateKey, partySize } = useLocalSearchParams<{ trailId: string; dateKey: string; partySize: string }>();
  const router = useRouter();
  const [trail, setTrail] = useState<Trail | null | undefined>(undefined);
  const [method, setMethod] = useState("gcash");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const party = Number(partySize) || 1;
  const demoWallet = FREE_MODE || isMockMode; // no real payment gateway: show a simulated wallet screen
  const [sheet, setSheet] = useState(false);
  const [phone, setPhone] = useState("");

  useEffect(() => {
    trailsService.getTrail(trailId).then(setTrail).catch(() => setTrail(null));
  }, [trailId]);

  if (trail === undefined) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />;
  if (trail === null) return <T color="#FFB4A8" style={{ padding: 20 }}>Trail not found.</T>;

  const total = trail.pricePerPerson * party;

  function startPay() {
    setError(null);
    if (demoWallet) return setSheet(true);
    pay();
  }

  async function pay() {
    if (!trail) return;
    if (demoWallet && !/^09\d{9}$/.test(phone.replace(/\s|-/g, ""))) return setError("Enter your 11-digit mobile number (09XXXXXXXXX).");
    setError(null);
    setBusy(true);
    try {
      if (demoWallet) await new Promise((r) => setTimeout(r, 1200)); // pretend to authorize with the wallet
      // The backend creates the booking and the PayMongo checkout. Money rules live there, not here.
      const { bookingId, checkoutUrl } = await bookingsService.createBookingCheckout({ trailId: trail.id, dateKey, partySize: party, method: method as "gcash" | "maya" });
      router.replace({ pathname: "/booking-success", params: { bookingId } });
      if (!checkoutUrl.startsWith("mock://")) await WebBrowser.openBrowserAsync(checkoutUrl);
    } catch (e) {
      setError(e instanceof ServiceError ? e.message : "Could not start the payment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={shared.screen}>
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={shared.card}>
          <T variant="title">{trail.name}</T>
          <T variant="small" color={colors.muted}>
            {dateKey} · {party} {party === 1 ? "hiker" : "hikers"}
          </T>
          <View style={[shared.between, { marginTop: 14 }]}>
            <T color={colors.muted}>Total</T>
            <T variant="h1">{peso(total)}</T>
          </View>
        </View>

        <T variant="caps" color={colors.muted} style={{ marginTop: 24, marginBottom: 10 }}>
          Pay with
        </T>
        {METHODS.map((m) => {
          const on = m.key === method;
          return (
            <Pressable key={m.key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { tap(); setMethod(m.key); }} style={[styles.method, on && styles.methodOn]}>
              <View style={styles.icon}>
                <Ionicons name={m.icon} size={22} color={colors.light} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="title">{m.label}</T>
                <T variant="small" color={colors.muted}>
                  {m.hint}
                </T>
              </View>
              <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? colors.light : colors.line} />
            </Pressable>
          );
        })}
        <T variant="small" color={colors.muted} style={{ marginTop: 6 }}>
          {demoWallet ? "Demo payment for the class project. No real money is charged." : "You'll confirm the payment on PayMongo's secure page next."}
        </T>

        {error && (
          <T variant="small" color="#FFB4A8" style={{ marginTop: 12 }}>
            {error}
          </T>
        )}

        <Button title={`Pay ${peso(total)}`} style={{ marginTop: 22 }} onPress={startPay} />
      </ScrollView>

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => { if (!busy) setSheet(false); }}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={[styles.brand, { backgroundColor: method === "maya" ? "#00B14F" : "#007DFE" }]}>
              <T variant="h1" color="#fff">{method === "maya" ? "Maya" : "GCash"}</T>
              <T variant="small" color="rgba(255,255,255,0.85)">Demo wallet (not the real app)</T>
            </View>
            <T variant="small" color={colors.muted} style={{ marginTop: 14 }}>Pay Akyat Guided Hikes</T>
            <T variant="h1">{peso(total)}</T>
            <Input icon="call-outline" placeholder="Mobile number (09XXXXXXXXX)" value={phone} onChangeText={setPhone} keyboardType="number-pad" maxLength={13} style={{ marginTop: 14 }} />
            {error && <T variant="small" color="#FFB4A8" style={{ marginTop: 8 }}>{error}</T>}
            <Button title={`Authorize ${peso(total)}`} loading={busy} onPress={pay} style={{ marginTop: 16 }} />
            <Pressable disabled={busy} onPress={() => setSheet(false)} style={{ paddingVertical: 14 }}>
              <T color={colors.muted} style={{ textAlign: "center" }}>Cancel</T>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 34 },
  brand: { borderRadius: 18, padding: 16 },
  method: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 20, padding: 14, marginBottom: 10, borderWidth: 1.5, borderColor: colors.surface2 },
  methodOn: { borderColor: colors.accent },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" },
});
