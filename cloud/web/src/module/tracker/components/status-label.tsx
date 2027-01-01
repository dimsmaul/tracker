import { useTranslate } from 'src/locales';
import { Label } from 'src/shared/ui/label';

// ----------------------------------------------------------------------

const COLORS = { active: 'success', inactive: 'warning', revoked: 'error' } as const;

export function StatusLabel({ status }: { status: keyof typeof COLORS }) {
  const { t } = useTranslate('tracker');
  return (
    <Label variant="soft" color={COLORS[status]}>
      {t(`status.${status}`)}
    </Label>
  );
}
