import { View, Text } from "@tarojs/components";

type GlyphKind = "trophy" | "calendar" | "timer" | "heart" | "cards" | "book" | "restart";

/** Small dimensional game icons, built from native nodes. */
export function GameGlyph({ kind }: { kind: GlyphKind }) {
  return (
    <View className={`game-glyph glyph-${kind}`}>
      <View className="glyph-back" />
      <View className="glyph-core">
        {kind === "calendar" ? <Text className="glyph-inscription">1</Text> : null}
        {kind === "heart" ? <Text className="glyph-heart-mark">♥</Text> : null}
        {kind === "restart" ? <Text className="glyph-restart-mark">⟳</Text> : null}
        {kind === "trophy" || kind === "cards" ? <Text className="glyph-star">✦</Text> : null}
      </View>
      <View className="glyph-detail" />
      <View className="glyph-trim" />
    </View>
  );
}
