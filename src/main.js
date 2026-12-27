const { invoke, convertFileSrc } = window.__TAURI__.core;
const { open, ask } = window.__TAURI__.dialog;
const $ = (s) => document.querySelector(s);
const form = $('#form'), dlg = $('#dlg');
let games = [], editing = null;

const say = (msg) => { $('#status').textContent = msg; };
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

function render() {
  const term = $('#search').value.toLowerCase();
  const shown = games.filter((g) => g.name.toLowerCase().includes(term));
  $('#grid').replaceChildren(...shown.map((g) => {
    const card = el('article');
    const play = el('button', { className: 'cover', title: `Jugar ${g.name}` });
    play.append(g.cover ? el('img', { src: convertFileSrc(g.cover), alt: g.name }) : el('b', { textContent: g.name }));
    play.onclick = async () => {
      try { await invoke('launch_game', { id: g.id }); say(`Iniciando ${g.name}`); }
      catch (e) { say(`No se pudo iniciar ${g.name}. Revisa el ejecutable en Editar. (${e})`); }
    };
    const edit = el('button', { textContent: 'Editar' });
    edit.onclick = () => openForm(g);
    card.append(play, el('h2', { textContent: g.name }), el('small', { textContent: g.engine }), edit);
    return card;
  }));
  if (!shown.length) say(games.length ? 'Ningún juego coincide con la búsqueda.' : 'Tu biblioteca está vacía. Agrega tu primer juego.');
}

async function load() {
  try { games = await invoke('list_games'); say(''); render(); }
  catch (e) { say(`No se pudo leer la biblioteca: ${e}`); }
}

function openForm(game) {
  editing = game;
  form.reset();
  if (game) {
    form.exe.value = game.exe; form.title.value = game.name;
    form.engine.value = game.engine; form.cover.value = game.cover;
  }
  $('#remove').hidden = !game;
  dlg.showModal();
}

$('#pickExe').onclick = async () => {
  const path = await open({ filters: [{ name: 'Juego', extensions: ['exe'] }] });
  if (!path) return;
  form.exe.value = path;
  if (!form.title.value) form.title.value = path.split(/[\\/]/).pop().replace(/\.exe$/i, '');
};
$('#pickCover').onclick = async () => {
  const path = await open({ filters: [{ name: 'Imagen', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
  if (path) form.cover.value = path;
};
form.onsubmit = async (ev) => {
  ev.preventDefault();
  if (!form.exe.value) return alert('Elige el ejecutable del juego.');
  const game = { id: editing?.id ?? null, name: form.title.value.trim(), exe: form.exe.value, engine: form.engine.value, cover: form.cover.value };
  try { await invoke('save_game', { game }); dlg.close(); load(); }
  catch (e) { alert(`No se pudo guardar: ${e}`); }
};
$('#remove').onclick = async () => {
  if (!(await ask(`¿Quitar ${editing.name}? Los archivos del juego no se borran.`))) return;
  try { await invoke('remove_game', { id: editing.id }); dlg.close(); load(); }
  catch (e) { alert(`No se pudo quitar: ${e}`); }
};
$('#add').onclick = () => openForm(null);
$('#cancel').onclick = () => dlg.close();
$('#search').oninput = () => { say(''); render(); };
load();
