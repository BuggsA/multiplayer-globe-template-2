// React is used via JSX transform — no explicit import needed

import { createRoot } from 'react-dom/client';

// Phase 1 — engine-only build.
// The full React UI will be wired up in Phase 2.
function App() {
  return (
    <div style={{ fontFamily: 'monospace', padding: '2rem', background: '#0a0a0f', color: '#e0e0e0', minHeight: '100vh' }}>
      <h1 style={{ color: '#c084fc', fontSize: '2rem' }}>⚡ Spellforge Clash</h1>
      <p style={{ color: '#94a3b8' }}>
        Phase 1 complete — game engine running. UI coming in Phase 2.
      </p>
      <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
        Run <code style={{ color: '#f472b6' }}>npm run demo</code> to watch an AI vs AI match in the terminal.
      </p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
