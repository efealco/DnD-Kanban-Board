import { useEffect, useMemo, useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  Chip,
  CssBaseline,
  Drawer,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  TextField,
  Toolbar,
  Typography,
  ThemeProvider,
  useMediaQuery,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import MenuIcon from '@mui/icons-material/Menu';
import SettingsIcon from '@mui/icons-material/Settings';
import ViewKanbanIcon from '@mui/icons-material/ViewKanban';
import { AISettingsDialog, CommandBar, SummaryPanel } from './components/AI';
import { Board, CardDrawer, CreateCardDialog } from './components/Board';
import { ThemeToggle } from './components/ThemeToggle';
import { connectBoardSync, useBoardStore, type CardId } from './board';
import { useAISettings, resolveMode } from './ai';
import { buildTheme, resolveThemeMode, useThemePreference } from './theme';

const DRAWER_WIDTH = 220;

export default function App() {
  const preference = useThemePreference((state) => state.preference);
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)', { noSsr: true });
  const theme = useMemo(() => buildTheme(resolveThemeMode(preference, prefersDark)), [preference, prefersDark]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <KanbanApp />
    </ThemeProvider>
  );
}

function KanbanApp() {
  const [searchQuery, setSearchQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState<CardId | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const addCard = useBoardStore((state) => state.addCard);
  const aiMode = useAISettings((state) => state.mode);
  const aiKey = useAISettings((state) => state.apiKey);
  const effectiveAiMode = resolveMode(aiMode, aiKey);
  const isCompact = useMediaQuery((theme) => theme.breakpoints.down('md'));

  // Keep this tab's board in sync with other open tabs for as long as the app is mounted.
  useEffect(() => connectBoardSync(useBoardStore), []);

  const navigation = (
    <>
      <Toolbar />
      <List component="nav" aria-label="Main">
        <ListItemButton selected>
          <ListItemIcon>
            <ViewKanbanIcon />
          </ListItemIcon>
          <ListItemText primary="Board" />
        </ListItemButton>
        <ListItemButton onClick={() => setSettingsOpen(true)}>
          <ListItemIcon>
            <SettingsIcon />
          </ListItemIcon>
          <ListItemText primary="AI settings" />
        </ListItemButton>
      </List>
    </>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="fixed" color="inherit" elevation={1} sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
        <Toolbar sx={{ gap: 1.5 }}>
          {isCompact ? (
            <IconButton aria-label="Open navigation" onClick={() => setNavOpen(true)} edge="start">
              <MenuIcon />
            </IconButton>
          ) : null}
          <Typography component="h1" variant="h6" noWrap sx={{ fontWeight: 700, flexGrow: 1 }}>
            Kanban Board
          </Typography>
          <TextField
            size="small"
            placeholder="Search cards"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            slotProps={{
              htmlInput: { 'aria-label': 'Search cards' },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
            sx={{ width: { xs: 120, sm: 220 } }}
          />
          <ThemeToggle />
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
            Create
          </Button>
        </Toolbar>
      </AppBar>

      {isCompact ? (
        <Drawer open={navOpen} onClose={() => setNavOpen(false)} sx={{ '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}>
          {navigation}
        </Drawer>
      ) : (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' },
          }}
        >
          {navigation}
        </Drawer>
      )}

      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 3 }, minWidth: 0 }}>
        <Toolbar />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
          <Chip
            size="small"
            color={effectiveAiMode === 'live' ? 'success' : 'default'}
            variant="outlined"
            label={effectiveAiMode === 'live' ? 'AI: live (your key)' : 'AI: demo mode'}
            onClick={() => setSettingsOpen(true)}
          />
        </Box>
        <CommandBar />
        <SummaryPanel />
        <Board searchQuery={searchQuery} onEditCard={setEditingCardId} />
      </Box>

      <CreateCardDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={(title) => addCard(title)}
      />
      <CardDrawer cardId={editingCardId} onClose={() => setEditingCardId(null)} />
      {settingsOpen ? <AISettingsDialog onClose={() => setSettingsOpen(false)} /> : null}
    </Box>
  );
}
