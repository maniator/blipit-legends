interface Chunk {
  moduleIds: readonly string[];
  facadeModuleId: string | null;
}

const normalize = (id: string): string => id.replaceAll("\\", "/");

export const chunkFileName = ({ moduleIds, facadeModuleId }: Chunk): string => {
  const has = (part: RegExp) => moduleIds.some((id) => part.test(normalize(id)));
  // Classic needs the writer offline even when Rollup shares a 3D utility with it.
  if (has(/\/packages\/broadcast\/src\/booth\/(writer|classic)\//))
    return "assets/[name]-[hash].js";
  if (
    has(
      /\/node_modules\/three\/|\/packages\/scene3d\/src\/renderer\/|\/packages\/broadcast\/src\/(renderer|components\/BroadcastStage)\//,
    )
  )
    return "assets/broadcast/[name]-[hash].js";
  if (facadeModuleId && normalize(facadeModuleId).includes("/engineAdapter/index."))
    return "assets/engineAdapter-[hash].js";
  if (has(/\/node_modules\/posthog-js\//)) return "assets/recording/[name]-[hash].js";
  return "assets/[name]-[hash].js";
};
