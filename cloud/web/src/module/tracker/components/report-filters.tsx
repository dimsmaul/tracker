import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { DateRangePicker } from 'src/shared/ui/date-range-picker';

import { PickOne } from './pick-one';
import { useFilters } from '../hooks/use-filters';
import { useFilterOptions } from '../hooks/use-filter-options';

// ----------------------------------------------------------------------

const PICKS = ['user', 'team', 'account', 'project'] as const;
const ALL = 'all';
const FIELD_SX = { flex: { md: '1 1 160px' } };

type Filters = ReturnType<typeof useFilters>;

function FilterFields({ filters }: { filters: Filters }) {
  const { t } = useTranslate('tracker');
  const options = useFilterOptions();

  return (
    <>
      <TextField
        select
        size="small"
        label={t('filters.tool.label')}
        value={filters.value('tool') || ALL}
        onChange={({ target }) =>
          filters.change({ tool: target.value === ALL ? '' : target.value })
        }
        slotProps={{ inputLabel: { shrink: true } }}
        sx={FIELD_SX}
      >
        <MenuItem value={ALL}>{t('filters.tool.all')}</MenuItem>
        {options.tools.map((tool) => (
          <MenuItem key={tool.id} value={tool.id}>
            {tool.name}
          </MenuItem>
        ))}
      </TextField>
      {PICKS.map((key) => (
        <PickOne
          key={key}
          label={t(`filters.${key}.label`)}
          placeholder={t(`filters.${key}.all`)}
          value={filters.value(key)}
          options={options[key]}
          loading={options.loading}
          error={options.error}
          onChange={(value) => filters.change({ [key]: value })}
          sx={FIELD_SX}
        />
      ))}
    </>
  );
}

// ----------------------------------------------------------------------

export function ReportFilters() {
  const { t } = useTranslate('tracker');
  const filters = useFilters();

  return (
    <>
      <Box sx={{ flex: { md: '0 0 250px' } }}>
        <DateRangePicker
          fullWidth
          triggerLabel={t('filters.period')}
          startDate={filters.from}
          endDate={filters.to}
          onApply={({ start, end }) => filters.change({ from: start, to: end })}
        />
      </Box>
      <FilterFields filters={filters} />
      {filters.filtered && (
        <Button
          color="error"
          onClick={filters.reset}
          startIcon={<Iconify icon="solar:restart-bold" />}
          sx={{ height: 40, flexShrink: 0 }}
        >
          {t('filters.reset')}
        </Button>
      )}
    </>
  );
}
