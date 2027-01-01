import type { BoxProps } from '@mui/material/Box';
import type { Theme, SxProps } from '@mui/material/styles';
import type { TypographyProps } from '@mui/material/Typography';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';

// ----------------------------------------------------------------------

type SearchNotFoundProps = BoxProps & {
  query?: string;
  sx?: SxProps<Theme>;
  slotProps?: {
    title?: TypographyProps;
    description?: TypographyProps;
  };
};

export function SearchNotFound({ query, sx, slotProps, ...other }: SearchNotFoundProps) {
  const { t } = useTranslate('common');
  const { title, description } = slotProps ?? {};

  if (!query) {
    return (
      <Typography variant="body2" {...description}>
        {t('searchNotFound.keywords')}
      </Typography>
    );
  }

  return (
    <Box
      sx={[
        {
          gap: 1,
          display: 'flex',
          borderRadius: 1.5,
          textAlign: 'center',
          flexDirection: 'column',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...other}
    >
      <Typography
        variant="h6"
        {...title}
        sx={[{ color: 'text.primary' }, ...(Array.isArray(title?.sx) ? title.sx : [title?.sx])]}
      >
        {t('searchNotFound.title')}
      </Typography>

      <Typography variant="body2" {...description}>
        {t('searchNotFound.noResults')} <strong>{`"${query}"`}</strong>.
        <br /> {t('searchNotFound.hint')}
      </Typography>
    </Box>
  );
}
