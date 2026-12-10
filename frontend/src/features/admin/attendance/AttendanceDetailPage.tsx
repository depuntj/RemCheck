import { ChevronLeft, FilePenLine, ImageOff, MapPinOff } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import type { AttendanceDetail, Evidence, RevisionDto } from '@remcheck/contracts';
import { latestOnTimeStart } from '@remcheck/contracts/schedule';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CorrectionDialog, isCorrectable } from '@/features/me/CorrectionDialog';
import { useAuth } from '@/lib/auth';
import { useAuthedImage } from '@/lib/useAuthedImage';
import {
  formatDuration,
  formatWibDate,
  formatWibShort,
  formatWibTime,
  minutesToHHmm,
} from '@/lib/wib';
import { ErrorPanel } from '../shared';
import { useAttendanceDetail } from './queries';

// Leaflet is the heaviest dependency; only this page needs it.
const AttendanceMap = lazy(() =>
  import('@/components/AttendanceMap').then((m) => ({ default: m.AttendanceMap })),
);

const clock = (minutes: number) => minutesToHHmm(minutes).replace(':', '.');

const FIELD_LABEL: Record<string, string> = {
  check_in_at: 'Jam masuk',
  check_out_at: 'Jam pulang',
};

function Photo({ evidence, label }: { evidence: Evidence; label: string }) {
  const image = useAuthedImage(evidence.photoUrl);
  if (evidence.photoUrl === null) {
    return (
      <p className="flex aspect-[4/5] flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 text-center text-sm text-muted-foreground">
        <ImageOff className="size-6" aria-hidden />
        Tanpa foto: jam diisi lewat koreksi
      </p>
    );
  }
  return (
    <div className="dark relative aspect-[4/5] overflow-hidden rounded-xl bg-background">
      {image.src && <img src={image.src} alt={label} className="size-full object-cover" />}
      {image.isPending && <Skeleton className="size-full rounded-none" />}
      {image.isError && (
        <p className="flex size-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          <ImageOff className="size-6" aria-hidden />
          Foto tidak bisa dimuat
        </p>
      )}
    </div>
  );
}

function EvidencePanel({ title, evidence }: { title: string; evidence: Evidence | null }) {
  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{title}</h2>
        {evidence && (
          <time dateTime={evidence.at} className="text-2xl font-bold tabular">
            {formatWibTime(evidence.at)}
          </time>
        )}
      </div>
      {evidence ? (
        <>
          <Photo evidence={evidence} label={`Foto ${title.toLowerCase()}`} />
          {evidence.lat !== null && evidence.lng !== null ? (
            <Suspense fallback={<Skeleton className="h-56 rounded-xl" />}>
              <AttendanceMap
                lat={evidence.lat}
                lng={evidence.lng}
                accuracyM={evidence.accuracyM}
                label={`Peta lokasi ${title.toLowerCase()}`}
                className="h-56"
              />
              <p className="text-sm text-muted-foreground tabular">
                {evidence.lat.toFixed(5)}, {evidence.lng.toFixed(5)}
                {evidence.accuracyM !== null && ` · ±${evidence.accuracyM} m`}
              </p>
            </Suspense>
          ) : (
            <p className="flex items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">
              <MapPinOff className="size-4" aria-hidden />
              Lokasi tidak dibagikan
            </p>
          )}
        </>
      ) : (
        <p className="flex aspect-[4/5] items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
          Belum absen pulang
        </p>
      )}
    </section>
  );
}

function Revisions({ revisions }: { revisions: RevisionDto[] }) {
  if (revisions.length === 0) {
    return <p className="text-sm text-muted-foreground">Belum pernah dikoreksi.</p>;
  }
  return (
    <ol className="space-y-3">
      {revisions.map((revision) => (
        <li key={revision.id} className="text-sm">
          <p className="font-medium">
            {FIELD_LABEL[revision.field] ?? revision.field}:{' '}
            <span className="text-muted-foreground line-through tabular">
              {revision.oldValue ? formatWibTime(revision.oldValue) : '—'}
            </span>{' '}
            →{' '}
            <span className="tabular">
              {revision.newValue ? formatWibTime(revision.newValue) : '—'}
            </span>
          </p>
          <p className="text-muted-foreground">
            Diterapkan{' '}
            <time dateTime={revision.changedAt}>{formatWibShort(revision.changedAt)}</time>
          </p>
        </li>
      ))}
    </ol>
  );
}

function Detail({ record }: { record: AttendanceDetail }) {
  const { schedule } = record;
  const { user } = useAuth();
  const [correcting, setCorrecting] = useState(false);
  // Nobody corrects their own attendance from here; their own goes through Riwayat.
  const canOpenCorrection =
    record.employee.id !== user?.employeeId && isCorrectable(record.workDate);
  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            {formatWibDate(record.workDate)}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">{record.employee.fullName}</h1>
          <p className="text-muted-foreground">
            {record.employee.positionName} · {record.employee.departmentName} ·{' '}
            <span className="tabular">{record.employee.employeeNumber}</span>
          </p>
          <StatusBadge
            status={record.status}
            dayType={record.dayType}
            locationMissing={!record.hasLocation.checkIn}
            className="mt-3"
          />
        </div>
        {canOpenCorrection && (
          <Button variant="outline" onClick={() => setCorrecting(true)}>
            <FilePenLine aria-hidden />
            Buka koreksi
          </Button>
        )}
      </header>
      <CorrectionDialog record={correcting ? record : null} onClose={() => setCorrecting(false)} />

      <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-[minmax(0,20rem)_minmax(0,20rem)_minmax(16rem,1fr)]">
        <EvidencePanel title="Masuk" evidence={record.checkIn} />
        <EvidencePanel title="Pulang" evidence={record.checkOut} />

        <aside className="space-y-6 sm:col-span-2 xl:col-span-1 xl:border-l xl:pl-8">
          <section aria-labelledby="schedule-heading">
            <h2 id="schedule-heading" className="mb-2 font-semibold">
              Jadwal saat itu
            </h2>
            <dl className="space-y-1.5 text-sm">
              {[
                ['Jendela kerja', `${clock(schedule.windowStart)}–${clock(schedule.windowEnd)}`],
                ['Minimal jam kerja', formatDuration(schedule.minWorkMinutes)],
                ['Toleransi', `${schedule.toleranceMinutes} menit`],
                ['Paling lambat masuk', clock(latestOnTimeStart(schedule))],
                [
                  'Durasi kerja',
                  record.workedMinutes !== null && record.checkOut
                    ? formatDuration(record.workedMinutes)
                    : '—',
                ],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {record.overtimeReview && (
            <section aria-labelledby="overtime-heading">
              <h2 id="overtime-heading" className="mb-2 font-semibold">
                Tinjauan lembur
              </h2>
              <p className="text-sm">
                {record.status.overtime === 'APPROVED' ? 'Disetujui' : 'Ditolak'}{' '}
                <time dateTime={record.overtimeReview.reviewedAt} className="text-muted-foreground">
                  {formatWibShort(record.overtimeReview.reviewedAt)}
                </time>
              </p>
              {record.overtimeReview.note && (
                <p className="mt-1 text-sm text-muted-foreground">{record.overtimeReview.note}</p>
              )}
            </section>
          )}

          <section aria-labelledby="revisions-heading">
            <h2 id="revisions-heading" className="mb-2 font-semibold">
              Riwayat koreksi
            </h2>
            <Revisions revisions={record.revisions} />
          </section>
        </aside>
      </div>
    </>
  );
}

export function AttendanceDetailPage() {
  const { id = '' } = useParams();
  const detail = useAttendanceDetail(id);
  // Opened from an employee's month, the way back is to that month, not the list.
  const back = (useLocation().state as { back?: { to: string; label: string } } | null)?.back ?? {
    to: '/admin/absensi',
    label: 'Absensi',
  };

  return (
    <div className="w-full max-w-6xl">
      <Link
        to={back.to}
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {back.label}
      </Link>
      {detail.isPending && (
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-8 sm:grid-cols-2 xl:max-w-[40rem]">
            <Skeleton className="aspect-[4/5] rounded-xl" />
            <Skeleton className="aspect-[4/5] rounded-xl" />
          </div>
        </div>
      )}
      {detail.isError && <ErrorPanel error={detail.error} onRetry={() => void detail.refetch()} />}
      {detail.data && <Detail record={detail.data} />}
    </div>
  );
}
