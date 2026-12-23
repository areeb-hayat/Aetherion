/** Imported before anything else: with no page, React hands a drawn component each store as it was when the game was loaded. The checks need it as it stands now. */
import React from 'react';
(React as unknown as { useSyncExternalStore: unknown }).useSyncExternalStore = (_: unknown, get: () => unknown) => get();
