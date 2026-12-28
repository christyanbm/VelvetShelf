const { invoke, convertFileSrc } = window.__TAURI__.core;
const { open, ask } = window.__TAURI__.dialog;
const $ = (selector) => document.querySelector(selector);
const form = $('#form');
const dlg = $('#dlg');
let games = [];
let editing = null;

const say = (message) => {
  $('#status').textContent = message;
};

const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

function iconEdit() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4Zm9-12 4 4');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.8');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

function createCard(game) {
  const card = el('article', { className: 'game-card' });
  card.dataset.title = game.name.toLowerCase();
  card.dataset.engine = game.engine.toLowerCase();

  const play = el('button', {
    className: 'cover',
    title: `Jugar ${game.name}`,
    type: 'button',
  });
  play.setAttribute('aria-label', `Jugar ${game.name}`);

  if (game.cover) {
    const img = el('img', {
      src: convertFileSrc(game.cover),
      alt: `Carátula de ${game.name}`,
    });
    img.onerror = () => {
      img.replaceWith(el('span', {
        className: 'cover-fallback',
        textContent: game.name,
      }));
    };
    play.append(img);
  } else {
    play.append(el('span', {
      className: 'cover-fallback',
      textContent: game.name,
    }));
  }

  play.onclick = async () => {
    try {
      await invoke('launch_game', { id: game.id });
      say(`Iniciando ${game.name}`);
    } catch (error) {
      say(`No se pudo iniciar ${game.name}. Revisa el ejecutable en Editar. (${error})`);
    }
  };

  const content = el('div', { className: 'game-content' });
  content.append(el('h2', {
    className: 'game-title',
    textContent: game.name,
  }));

  const footer = el('footer', { className: 'game-footer' });
  footer.append(el('span', {
    className: 'engine',
    textContent: game.engine,
  }));

  const edit = el('button', {
    className: 'edit-button',
    type: 'button',
  });
  edit.append(iconEdit(), el('span', { textContent: 'Editar' }));
  edit.onclick = () => openForm(game);
  footer.append(edit);
  content.append(footer);
  card.append(play, content);
  return card;
}

function render() {
  const term = $('#search').value.trim().toLowerCase();
  const shown = games.filter((game) =>
    game.name.toLowerCase().includes(term)
    || game.engine.toLowerCase().includes(term)
  );

  $('#grid').replaceChildren(...shown.map(createCard));
  const empty = shown.length === 0;
  $('#empty-state').hidden = !empty;

  if (empty) {
    const isSearch = term.length > 0;
    $('#empty-title').textContent = isSearch
      ? 'No se encontraron carátulas'
      : 'Tu biblioteca está vacía';
    $('#empty-description').textContent = isSearch
      ? 'Prueba con otro nombre o motor de juego.'
      : 'Agrega tu primer juego con el botón Agregar juego.';
    say(isSearch
      ? 'Ningún juego coincide con la búsqueda.'
      : 'Tu biblioteca está vacía. Agrega tu primer juego.');
  } else {
    say('');
  }
}

async function load() {
  try {
    games = await invoke('list_games');
    render();
  } catch (error) {
    say(`No se pudo leer la biblioteca: ${error}`);
  }
}

function field(name) {
  return form.elements.namedItem(name);
}

function openForm(game) {
  editing = game;
  form.reset();
  if (game) {
    field('exe').value = game.exe;
    field('title').value = game.name;
    field('engine').value = game.engine;
    field('cover').value = game.cover;
  }
  $('#remove').hidden = !game;
  $('#dialog-title').textContent = game ? 'Editar juego' : 'Agregar juego';
  dlg.showModal();
}

$('#pickExe').onclick = async () => {
  const path = await open({
    filters: [{ name: 'Juego', extensions: ['exe'] }],
  });
  if (!path) return;
  field('exe').value = path;
  if (!field('title').value) {
    field('title').value = path
      .split(/[\\/]/)
      .pop()
      .replace(/\.exe$/i, '');
  }
};

$('#pickCover').onclick = async () => {
  const path = await open({
    filters: [{ name: 'Imagen', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  });
  if (path) field('cover').value = path;
};

form.onsubmit = async (event) => {
  event.preventDefault();
  if (!field('exe').value) {
    alert('Elige el ejecutable del juego.');
    return;
  }

  const game = {
    id: editing?.id ?? null,
    name: field('title').value.trim(),
    exe: field('exe').value,
    engine: field('engine').value,
    cover: field('cover').value,
  };

  try {
    await invoke('save_game', { game });
    dlg.close();
    await load();
  } catch (error) {
    alert(`No se pudo guardar: ${error}`);
  }
};

$('#remove').onclick = async () => {
  if (!(await ask(`¿Quitar ${editing.name}? Los archivos del juego no se borran.`))) return;
  try {
    await invoke('remove_game', { id: editing.id });
    dlg.close();
    await load();
  } catch (error) {
    alert(`No se pudo quitar: ${error}`);
  }
};

$('#add').onclick = () => openForm(null);
$('#cancel').onclick = () => dlg.close();
$('#search').oninput = render;
load();
