import Button from '@mui/material/Button';

import { Iconify } from 'src/shared/ui/iconify';

// ----------------------------------------------------------------------

export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      variant="outlined"
      color="inherit"
      onClick={onClick}
      startIcon={<Iconify icon="mingcute:add-line" />}
    >
      {label}
    </Button>
  );
}
