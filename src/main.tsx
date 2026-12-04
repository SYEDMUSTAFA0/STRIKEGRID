import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { cgLoadingStart, initCrazyGames, syncCrazyGamesData } from './game/crazygames';

// SDK v3 must be initialized before calling its game/data modules. Start the
// measured loading window only after init, then hydrate saved data before React
// mounts. App.tsx calls cgLoadingStop once the Three.js engine is constructed.
await initCrazyGames();
cgLoadingStart();
await syncCrazyGamesData();

createRoot(document.getElementById('root')!).render(<App />);
