import '@fontsource/marcellus-sc/latin-400.css';
import '@fontsource/spectral/latin-400.css';
import '@fontsource/spectral/latin-400-italic.css';
import { createRoot } from 'react-dom/client';
import { game } from './game';
import { installShaderChunks } from './render/shaderChunks';
import { App } from './ui/App';
import './ui/style.css';

installShaderChunks();
createRoot(document.getElementById('root')!).render(<App />);
// For live input tests in a real browser loop.
if (location.hash === '#live') Object.assign(window, { koa: game });
