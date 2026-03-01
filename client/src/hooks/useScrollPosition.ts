import { useRef, useEffect } from 'react';

/**
 * Custom hook to persist and restore horizontal scroll position.
 * Uses sessionStorage to maintain scroll position across navigation.
 *
 * @param key - The sessionStorage key to use for persistence (default: 'navScrollPosition')
 * @returns A ref to attach to the scrollable container
 */
export function useScrollPosition(key: string = 'navScrollPosition') {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      if (scrollRef.current) {
        sessionStorage.setItem(key, scrollRef.current.scrollLeft.toString());
      }
    };

    const container = scrollRef.current;
    if (container) {
      const savedPosition = sessionStorage.getItem(key);
      if (savedPosition) {
        container.scrollLeft = parseInt(savedPosition);
      }
      container.addEventListener('scroll', handleScroll);
    }

    return () => {
      if (container) {
        container.removeEventListener('scroll', handleScroll);
      }
    };
  }, [key]);

  return scrollRef;
}
