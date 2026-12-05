import { ScrollView } from "react-native";
import { T } from "../src/components/T";
import { colors } from "../src/theme";

const SECTIONS: [string, string][] = [
  ["What we collect", "Your name, email address, hike recordings (route, distance, time), photos you post, and ratings you give. Location is used only while you record a hike."],
  ["How we use it", "To run your account, book guided hikes, show your progress and community posts, and match you with a tour guide."],
  ["Sharing", "Posts, stories and ratings are visible to other Akyat hikers. We do not sell your data. Payments are handled by PayMongo; we never see your card details."],
  ["Your choices", "You can delete posts, stop location tracking in your phone settings, and request deletion of your account by contacting us."],
  ["Contact", "akyat.support@example.com"],
];

export default function Privacy() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, gap: 16 }}>
      <T variant="small" color={colors.muted}>
        Sample policy for the CS413 class project. Not a legal document. Last updated December 2026.
      </T>
      {SECTIONS.map(([h, b]) => (
        <T key={h} variant="body" color={colors.light}>
          <T variant="body" color={colors.white} style={{ fontWeight: "700" }}>{h}{"\n"}</T>
          {b}
        </T>
      ))}
    </ScrollView>
  );
}
