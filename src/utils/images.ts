import imagesSeed from '@/seed/images.json';
import type { EvidenceRecord } from '@/types/common.types';

const avatarMap = imagesSeed.avatars as Record<string, string>;
const evidenceMap = imagesSeed.evidences as Record<string, string>;

export function resolveAvatarUrl(avatarKey: string): string {
  return avatarMap[avatarKey] ?? Object.values(avatarMap)[0] ?? '';
}

export function resolveEvidencePreviewUrl(evidence: EvidenceRecord): string {
  if (evidence.fileDataUrl) {
    return evidence.fileDataUrl;
  }
  if (evidence.imageKey && evidenceMap[evidence.imageKey]) {
    return evidenceMap[evidence.imageKey];
  }
  return '';
}
