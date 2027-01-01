import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

// ----------------------------------------------------------------------

type Props = { title: string; action?: React.ReactNode; children: React.ReactNode };

export function DrawerSection({ title, action, children }: Props) {
  return (
    <section>
      <Box sx={{ mb: 1, minHeight: 32, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="subtitle1" component="h3" sx={{ flexGrow: 1 }}>
          {title}
        </Typography>
        {action}
      </Box>
      {children}
    </section>
  );
}
