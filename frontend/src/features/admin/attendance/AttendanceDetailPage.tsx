import { ChevronLeft, ImageOff, MapPinOff } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Link, useParams } from 'react-router';
import type { AttendanceDetail, Evidence, RevisionDto } from '@remcheck/contracts';
import { latestOnTimeStart } from '@remcheck/contracts/schedule';
import { StatusBadge } from '@/components/StatusBadge';
import { Skeleton } from '@/components/ui/skeleton';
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
  return (
    <>
      <header className="mb-6">
        <p className="text-sm font-medium text-muted-foreground">
          {formatWibDate(record.workDate)}
        </p>
        <h1 className="text-2xl font-bold tracking-tight">{record.employee.fullName}</h1>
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
      </header>

      <div className="grid gap-8 lg:grid-cols-[1fr_1fr_18rem]">
        <EvidencePanel title="Masuk" evidence={record.checkIn} />
        <EvidencePanel title="Pulang" evidence={record.checkOut} />

        <aside className="space-y-6 lg:border-l lg:pl-8">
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

  return (
    <div className="mx-auto w-full max-w-6xl">
      <Link
        to="/admin/absensi"
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        Absensi
      </Link>
      {detail.isPending && (
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-8 lg:grid-cols-2">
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
