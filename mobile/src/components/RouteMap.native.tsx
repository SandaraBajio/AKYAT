import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, UrlTile } from "react-native-maps";
import { Ionicons } from "@expo/vector-icons";
import { tap } from "../lib/haptics";
import { T } from "./T";
import { colors } from "../theme";
import { RouteInfoCard } from "./RouteInfoCard";
import type { RouteMapProps } from "./RouteMap.types";

type MapStyle = "terrain" | "satellite" | "dark";
const STYLES: { key: MapStyle; label: string }[] = [
  { key: "terrain", label: "Terrain" },
  { key: "satellite", label: "Satellite" },
  { key: "dark", label: "Dark" },
];
let chosenStyle: MapStyle = "terrain"; // remembered while the app is open

// Terrain = contour-line outdoor map (like Strava / AllTrails). With a free MapTiler key it is the good-looking
// "outdoor" style; without one it falls back to OpenTopoMap, which is fine for development only.
const MAPTILER_KEY = process.env.EXPO_PUBLIC_MAPTILER_KEY;
const TERRAIN_TILES = MAPTILER_KEY
  ? `https://api.maptiler.com/maps/outdoor-v2/256/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`
  : "https://tile.opentopomap.org/{z}/{x}/{y}.png";

/**
 * Real map for iPhone and Android (react-native-maps: Apple Maps on iOS, works in Expo Go).
 * Same props as the web fallback in RouteMap.tsx.
 * UNTESTED ON A DEVICE: written against the library docs. If it misbehaves, delete this file and the
 * app falls back to RouteMap.tsx automatically.
 */
export function RouteMap({ route, current, summitM, distanceKm, height = 320, rounded = true, follow, style }: RouteMapProps) {
  const ref = useRef<MapView>(null);
  const hasRoute = !!route && route.length > 1;
  const [style_, setStyle] = useState<MapStyle>(chosenStyle);
  const cycle = () => {
    tap();
    const next = STYLES[(STYLES.findIndex((s) => s.key === style_) + 1) % STYLES.length].key;
    chosenStyle = next;
    setStyle(next);
  };

  // Fit the whole route into view when it first appears (preview maps).
  useEffect(() => {
    if (!hasRoute || follow) return;
    const t = setTimeout(() => {
      ref.current?.fitToCoordinates(
        route!.map((p) => ({ latitude: p.lat, longitude: p.lng })),
        { edgePadding: { top: 60, right: 40, bottom: 60, left: 40 }, animated: false }
      );
    }, 300);
    return () => clearTimeout(t);
  }, [hasRoute, route, follow]);

  // Live hike: keep the camera on the hiker.
  useEffect(() => {
    if (follow && current) {
      ref.current?.animateCamera({ center: { latitude: current.lat, longitude: current.lng }, zoom: 16 }, { duration: 600 });
    }
  }, [follow, current]);

  return (
    <View style={[styles.wrap, { height }, rounded && { borderRadius: 28 }, style]}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_DEFAULT}
        mapType={style_ === "satellite" ? "satellite" : style_ === "dark" ? "mutedStandard" : "standard"}
        userInterfaceStyle={style_ === "dark" ? "dark" : "light"}
        initialRegion={{
          latitude: route?.[0]?.lat ?? current?.lat ?? 13.9,
          longitude: route?.[0]?.lng ?? current?.lng ?? 121.0,
          latitudeDelta: 0.04,
          longitudeDelta: 0.04,
        }}
        rotateEnabled={false}
        pitchEnabled={false}
      >
        {style_ === "terrain" && <UrlTile urlTemplate={TERRAIN_TILES} maximumZ={17} tileSize={256} shouldReplaceMapContent zIndex={-1} />}
        {hasRoute && (
          <Polyline coordinates={route!.map((p) => ({ latitude: p.lat, longitude: p.lng }))} strokeColor={style_ === "terrain" ? "#FC4C02" : colors.route} strokeWidth={5} />
        )}
        {current && (
          <Marker coordinate={{ latitude: current.lat, longitude: current.lng }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={styles.dotOuter}>
              <View style={styles.dotInner} />
            </View>
          </Marker>
        )}
      </MapView>
      <RouteInfoCard summitM={summitM} distanceKm={distanceKm} />
      <Pressable onPress={cycle} accessibilityRole="button" accessibilityLabel="Change map style" style={styles.layers}>
        <Ionicons name="layers-outline" size={18} color={colors.light} />
        <T variant="small" color={colors.light}>{STYLES.find((s) => s.key === style_)?.label}</T>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  layers: { position: "absolute", right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(5,31,32,0.85)", borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  wrap: { overflow: "hidden", backgroundColor: "#06231F" },
  dotOuter: { width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(126,240,169,0.3)", alignItems: "center", justifyContent: "center" },
  dotInner: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.route, borderWidth: 2.5, borderColor: colors.white },
});
