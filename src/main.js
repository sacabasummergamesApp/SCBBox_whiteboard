import './style.css';
import { st, hooks, isPanel, shown, weekText } from './state.js';
import { poll } from './api.js';
import { renderTv, fit } from './tv.js';
import { renderPanel, loginView } from './admin.js';

function render() {
  if (isPanel()) st.clave ? renderPanel() : loginView();
  else renderTv();
}

hooks.render = render;
hooks.login = loginView;

addEventListener('hashchange', render);
addEventListener('resize', () => { if (!isPanel()) fit(); });
render();
poll();

// La TV puede pasar días encendida: al cambiar de día o de semana se repinta sola.
let dayKey = shown() + '|' + weekText(st.S.week);
setInterval(() => {
  const k = shown() + '|' + weekText(st.S.week);
  if (k !== dayKey) { dayKey = k; if (!isPanel()) render(); }
}, 60000);
