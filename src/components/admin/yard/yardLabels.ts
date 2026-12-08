export type YardLabel = { id: string; name: string; x: number; y: number; priority?: boolean };

/** Screen-pixel boxes keep identification readable without covering adjacent yachts. */
export function layoutYardLabels(candidates: YardLabel[], width: number, height: number) {
  const accepted: { left: number; right: number; top: number; bottom: number }[] = [];
  return [...candidates].sort((a, b) => Number(!!b.priority) - Number(!!a.priority) || a.id.localeCompare(b.id))
    .flatMap(candidate => {
      const text = candidate.name.length > 28 ? candidate.name.slice(0, 27) + '…' : candidate.name;
      // The renderer uses a fixed 12px monospace font, 8px horizontal padding.
      const labelWidth = text.length * 7.23 + 16;
      const box = { left: candidate.x - labelWidth / 2, right: candidate.x + labelWidth / 2,
        top: candidate.y - 24, bottom: candidate.y };
      if (box.left < 0 || box.right > width || box.top < 0 || box.bottom > height) return [];
      if (accepted.some(other => box.left < other.right + 4 && box.right + 4 > other.left
        && box.top < other.bottom + 4 && box.bottom + 4 > other.top)) return [];
      accepted.push(box);
      return [{ ...candidate, text }];
    });
}
