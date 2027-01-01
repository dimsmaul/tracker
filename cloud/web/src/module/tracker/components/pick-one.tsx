import type { Theme, SxProps } from '@mui/material/styles';

import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Autocomplete, { createFilterOptions } from '@mui/material/Autocomplete';

import { useTranslate } from 'src/locales';
import { useErrorMessage } from 'src/shared/hooks/use-error-message';

import { isNew, newName, NEW_PREFIX } from '../api';

// ----------------------------------------------------------------------

export type PickOption = { value: string; label: string; note?: string };

type Props = {
  label: string;
  placeholder: string;
  value: string;
  options: PickOption[];
  onChange: (value: string) => void;
  creatable?: boolean;
  loading?: boolean;
  error?: unknown;
  errorText?: string;
  size?: 'small' | 'medium';
  sx?: SxProps<Theme>;
};

const filterOptions = createFilterOptions<PickOption>({
  stringify: (option) => `${option.label} ${option.note ?? ''}`,
});

function selectedOption(value: string, options: PickOption[]) {
  if (!value) return null;
  const label = isNew(value) ? newName(value) : value;
  return options.find((option) => option.value === value) ?? { value, label };
}

function withCreate(found: PickOption[], options: PickOption[], term: string) {
  const name = term.trim();
  const exists = options.some((option) => option.label.toLowerCase() === name.toLowerCase());
  return name && !exists ? [...found, { value: `${NEW_PREFIX}${name}`, label: name }] : found;
}

function OptionText({ option }: { option: PickOption }) {
  const { t } = useTranslate('tracker');
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
        {isNew(option.value) ? t('createNew', { name: option.label }) : option.label}
      </Typography>
      {option.note && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {option.note}
        </Typography>
      )}
    </Box>
  );
}

export function PickOne({
  label,
  placeholder,
  value,
  options,
  onChange,
  creatable,
  loading,
  error,
  errorText,
  size = 'small',
  sx,
}: Props) {
  const { t } = useTranslate('tracker');
  const message = useErrorMessage();

  return (
    <Autocomplete
      size={size}
      sx={sx}
      options={options}
      value={selectedOption(value, options)}
      loading={loading}
      loadingText={t('loading')}
      noOptionsText={error ? message(error) : t('nothingFound')}
      onChange={(_, option) => onChange(option?.value ?? '')}
      getOptionKey={(option) => option.value}
      isOptionEqualToValue={(option, selected) => option.value === selected.value}
      filterOptions={(all, state) => {
        const found = filterOptions(all, state);
        return creatable ? withCreate(found, all, state.inputValue) : found;
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          error={!!errorText}
          helperText={errorText}
          slotProps={{ inputLabel: { ...params.InputLabelProps, shrink: true } }}
        />
      )}
      renderOption={({ key, ...props }, option) => (
        <Box component="li" key={key} {...props}>
          <OptionText option={option} />
        </Box>
      )}
    />
  );
}
