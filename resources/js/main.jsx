import './bootstrap';
import '../css/app.css';

import { createRoot } from 'react-dom/client';
import RootApp from './RootApp';

createRoot(document.getElementById('root')).render(<RootApp />);
