import { View, Text } from "@tarojs/components";

type GlyphKind = "trophy" | "calendar" | "timer" | "heart" | "cards" | "book" | "restart";

/** Small dimensional game icons, built from native nodes. */
export function GameGlyph({ kind }: { kind: GlyphKind }) {
  return (
    <View className={`game-glyph glyph-${kind}`}>
      <View className="glyph-back" />
      <View className="glyph-core">
        {kind === "calendar" ? <Text className="glyph-inscription text-sm">1</Text> : null}
        {kind === "heart" ? <Text className="glyph-heart-mark text-3xl">♥</Text> : null}
        {kind === "restart" ? <Text className="glyph-restart-mark text-4xl">⟳</Text> : null}
        {kind === "trophy" || kind === "cards" ? <Text className="glyph-star text-base">✦</Text> : null}
      </View>
      <View className="glyph-detail" />
      <View className="glyph-trim" />
    </View>
  );
}
