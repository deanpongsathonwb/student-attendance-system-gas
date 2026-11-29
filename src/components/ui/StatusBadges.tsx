import { UI } from '@/constants';
import type {
  AttendanceStatus,
  EvidenceStatus,
  UserStatus,
} from '@/types/common.types';
import { Badge } from './Badge';

const attendanceVariantMap: Record<
  AttendanceStatus,
  'success' | 'warning' | 'danger' | 'info'
> = {
  present: 'success',
  late: 'warning',
  absent: 'danger',
  leave: 'info',
};

const evidenceVariantMap: Record<
  EvidenceStatus,
  'warning' | 'success' | 'danger'
> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

const userVariantMap: Record<UserStatus, 'success' | 'danger'> = {
  active: 'success',
  suspended: 'danger',
};

export function AttendanceStatusBadge({ status }: { status: AttendanceStatus }) {
  return (
    <Badge variant={attendanceVariantMap[status]}>
      {UI.attendanceStatus[status]}
    </Badge>
  );
}

export function EvidenceStatusBadge({ status }: { status: EvidenceStatus }) {
  return (
    <Badge variant={evidenceVariantMap[status]}>
      {UI.evidenceStatus[status]}
    </Badge>
  );
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return (
    <Badge variant={userVariantMap[status]}>{UI.userStatus[status]}</Badge>
  );
}
