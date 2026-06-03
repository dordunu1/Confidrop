import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/ThemeProvider';

/** Pill track + sliding thumb (ERC7984-style, flat edges). */
export function ThemeModeToggle() {
  const { mode, toggleMode } = useTheme();
  const isDark = mode === 'dark';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleMode}
      className={cn(
        'relative h-8 w-[3.25rem] shrink-0 rounded-[var(--r)] border border-transparent p-0.5 transition-opacity',
        'bg-[linear-gradient(180deg,var(--btn-s-from)_0%,var(--btn-s-to)_100%)]',
        'shadow-[0_0_0_1px_var(--btn-s-ring)] hover:opacity-90',
      )}
    >
      <span
        className={cn(
          'flex h-6 w-6 items-center justify-center rounded-[calc(var(--r)-4px)] bg-[var(--color-bg-white)] shadow-sm transition-transform duration-200 ease-out',
          isDark ? 'translate-x-[1.15rem]' : 'translate-x-0',
        )}
      >
        {isDark ? (
          <Moon className="h-3.5 w-3.5 text-[var(--color-text-primary)]" strokeWidth={2.25} />
        ) : (
          <Sun className="h-3.5 w-3.5 text-[var(--color-text-primary)]" strokeWidth={2.25} />
        )}
      </span>
    </button>
  );
}
