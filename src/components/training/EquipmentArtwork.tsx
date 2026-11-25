import Image from "next/image";
import type { GripCategory } from "@/features/training/exerciseGrips";

/**
 * The approved grip equipment artwork (2026-11-25, docs/grips/claude-implementation-20261125): prepared lossless
 * WebP files, used as they are. Never recoloured, filtered, cropped or dimmed; the selected state lives on the card.
 * `unoptimized` so the image optimizer doesn't re-encode them. Pure presentation: no grip or history logic here.
 */
export function EquipmentArtwork({ category, className }: { category: GripCategory; className?: string }) {
  return (
    <Image
      src={`/training/grips/approved-20261125/${category}@2x.webp`}
      width={80}
      height={64}
      alt=""
      aria-hidden="true"
      draggable={false}
      unoptimized
      loading="eager"
      className={className}
      style={{ width: 80, height: 64, objectFit: "contain", flexShrink: 0 }}
    />
  );
}
