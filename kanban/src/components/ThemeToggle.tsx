import { IconButton, Tooltip } from '@mui/material';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
import { useThemePreference, type ThemePreference } from '../theme';

const LABEL: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

const ICON: Record<ThemePreference, typeof LightModeIcon> = {
  system: SettingsBrightnessIcon,
  light: LightModeIcon,
  dark: DarkModeIcon,
};

/** Cycles system → light → dark. The next state is named in the tooltip and accessible name. */
export function ThemeToggle() {
  const { preference, cycle } = useThemePreference();
  const Icon = ICON[preference];
  const next = LABEL[preference === 'system' ? 'light' : preference === 'light' ? 'dark' : 'system'];

  return (
    <Tooltip title={`Theme: ${LABEL[preference]}. Switch to ${next}`}>
      <IconButton aria-label={`Theme: ${LABEL[preference]}. Switch to ${next}`} onClick={cycle} color="inherit">
        <Icon />
      </IconButton>
    </Tooltip>
  );
}
