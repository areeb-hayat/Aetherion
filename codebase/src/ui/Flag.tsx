/** Country flag image (served offline from /data/flags/<iso2>.png). */
import { flagUrl } from '@/features/flags/flagPicture';

export function Flag({ iso2, className = 'h-3.5' }: { iso2: string | null; className?: string }) {
  if (!iso2) return <span className={`inline-block aspect-[4/3] bg-th-header ring-1 ring-th-hair ${className}`} />;
  return (
    <img
      src={flagUrl(iso2)}
      alt=""
      className={`inline-block ring-1 ring-th-hair ${className}`}
      loading="lazy"
    />
  );
}
