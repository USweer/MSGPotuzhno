// Theme system — dark / light / system

export type Theme = 'dark' | 'light' | 'system';

const LIGHT_VARS: Record<string, string> = {
  '--bg-deep': '#f5f5fa',
  '--bg-primary': '#ffffff',
  '--bg-secondary': '#f0f0f5',
  '--bg-tertiary': '#e8e8f0',
  '--bg-glass': 'rgba(0, 0, 0, 0.03)',
  '--bg-glass-hover': 'rgba(0, 0, 0, 0.06)',
  '--bg-glass-active': 'rgba(0, 0, 0, 0.09)',
  '--border-glass': 'rgba(0, 0, 0, 0.08)',
  '--border-glass-hover': 'rgba(0, 0, 0, 0.15)',
  '--border-glass-active': 'rgba(108, 92, 231, 0.3)',
  '--text-primary': '#1a1a2e',
  '--text-secondary': '#6a6a8a',
  '--text-muted': '#9a9ab0',
  '--text-bright': '#000000',
  '--shadow-sm': '0 2px 8px rgba(0,0,0,0.08)',
  '--shadow-md': '0 8px 32px rgba(0,0,0,0.1)',
  '--shadow-lg': '0 16px 64px rgba(0,0,0,0.12)',
};

const DARK_VARS: Record<string, string> = {
  '--bg-deep': '#06060c',
  '--bg-primary': '#0a0a12',
  '--bg-secondary': '#0e0e1a',
  '--bg-tertiary': '#141422',
  '--bg-glass': 'rgba(255, 255, 255, 0.03)',
  '--bg-glass-hover': 'rgba(255, 255, 255, 0.06)',
  '--bg-glass-active': 'rgba(255, 255, 255, 0.08)',
  '--border-glass': 'rgba(255, 255, 255, 0.06)',
  '--border-glass-hover': 'rgba(255, 255, 255, 0.12)',
  '--border-glass-active': 'rgba(108, 92, 231, 0.3)',
  '--text-primary': '#eeeef5',
  '--text-secondary': '#9090ad',
  '--text-muted': '#55556e',
  '--text-bright': '#ffffff',
  '--shadow-sm': '0 2px 8px rgba(0,0,0,0.3)',
  '--shadow-md': '0 8px 32px rgba(0,0,0,0.4)',
  '--shadow-lg': '0 16px 64px rgba(0,0,0,0.5)',
};

let currentTheme: Theme = (localStorage.getItem('theme') as Theme) || 'dark';
let mediaQuery: MediaQueryList | null = null;

export function getTheme(): Theme {
  return currentTheme;
}

export function setTheme(theme: Theme): void {
  currentTheme = theme;
  localStorage.setItem('theme', theme);
  applyTheme();
}

export function applyTheme(): void {
  let isDark: boolean;

  if (currentTheme === 'system') {
    if (!mediaQuery) {
      mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      mediaQuery.addEventListener('change', applyTheme);
    }
    isDark = mediaQuery.matches;
  } else {
    isDark = currentTheme === 'dark';
  }

  const vars = isDark ? DARK_VARS : LIGHT_VARS;
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }

  // Toggle ambient orb visibility based on theme
  document.querySelectorAll('.ambient-orb').forEach(el => {
    (el as HTMLElement).style.opacity = isDark ? '0.12' : '0.04';
  });
}

export function initTheme(): void {
  applyTheme();
}
