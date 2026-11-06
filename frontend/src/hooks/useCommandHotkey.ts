import { useEffect } from 'react';

/** Registers the palette shortcuts: Ctrl/Cmd+K anywhere, "/" when not typing. */
export function useCommandHotkey(open: boolean, setOpen: (open: boolean) => void) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const isPalette = (event.metaKey || event.ctrlKey) && key === 'k';
      const isSlash = key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey;
      const target = event.target as HTMLElement | null;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '') || target?.isContentEditable === true;
      if (isPalette) {
        event.preventDefault();
        setOpen(!open);
      } else if (isSlash && !typing && !open) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, setOpen]);
}

export default useCommandHotkey;
