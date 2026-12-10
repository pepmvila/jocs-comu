/*
 * puntuacions.js · Connector comú de tots els jocs
 * =================================================
 * S'encarrega de tot el que és igual a tots els jocs:
 *   - la pantalla d'entrada amb el correu del centre (i el mode convidat)
 *   - desar les puntuacions al Google Sheets, amb cua i reintents si no hi ha xarxa
 *   - els avatars, que es desbloquegen amb els punts de cada joc per separat
 *
 * Ús dins d'un joc:
 *
 *   <script src="../comu/puntuacions.js"></script>
 *   <script>
 *     Puntuacions.inicia({
 *       joc: 'fraccions-2eso',              // identificador únic, en minúscules
 *       nomJoc: 'Fraccions · 2n ESO',
 *       categories: [                        // les categories del joc
 *         {id: 'sumes', nom: 'Sumes i restes'},
 *         {id: 'productes', nom: 'Productes i quocients'}
 *       ],
 *       lloc: '#jugador',                    // on es posa el botó del jugador (opcional)
 *       alEntrar(jugador) { ... },           // quan entra un alumne o un convidat
 *       alCanviarRecords(records) { ... },   // quan arriben rècords nous del full (opcional)
 *       trofeus: true                        // mostra els trofeus al perfil (opcional)
 *     });
 *
 *     const partida = Puntuacions.novaPartida();         // en començar una partida
 *     Puntuacions.desa('sumes', punts, partida);         // cada vegada que canvien els punts
 *     Puntuacions.record('sumes');                       // millor puntuació de la categoria
 *   </script>
 */
(function () {
  'use strict';

  const CONFIG = {
    // URL de l'aplicació web de l'Apps Script (Implementa > Gestiona les implementacions).
    url: 'https://script.google.com/macros/s/AKfycbxvth19fHx7k9B7E8Ip_74pmJ-ItBK9IZ97WakcHunVrKHni1_T-8ul0l33TBINyMY/exec'
  };

  const BASE = document.currentScript && document.currentScript.src
    ? new URL('.', document.currentScript.src).href : '';
  const IMG_AVATARS = BASE + 'avatars.webp';
  const IMG_HISTORICS = BASE + 'historics.webp';

  /* ---------------- Avatars ---------------- */

  const N_AVATARS = 41;
  // Compte de prova del docent: entra sense passar pel full, amb 999 punts a totes les categories,
  // i no envia res al full de puntuacions.
  const CORREU_PROVA = 'prova@institutmestres.com';
  const PUNTS_PROVA = 999;
  const esProva = () => !!(jugador && jugador.prova);
  const senseFull = () => !jugador || jugador.convidat || jugador.prova;
  const AVATAR_NAMES = ['Explorador', 'Fada estel·lar', 'Guineu', 'Calculadora riallera', 'Núvol d’un ull', 'Pilot robot', 'Elfa del bosc', 'Labrador', 'Vamba viva', 'Medusa astronauta', 'Cavaller', 'Sirena', 'Mussol', 'Cactus caminant', 'Drac galàctic', 'Ninja', 'Geneta de drac', 'Capibara', 'Torrada científica', 'Bolet alienígena', 'Heroi còsmic', 'Reina lunar', 'Axolot', 'Bròcoli disco', 'Cristall d’ulls'];
  const STYLES = ['Aventura', 'Fantasia', 'Animals', 'Objectes vius', 'Surrealisme'];
  const HISTORICS = [
    ['Pitàgores', 'El teorema dels triangles rectangles.'], ['Tales de Milet', 'Proporcionalitat i semblança de triangles.'], ['Euclides', 'Geometria i algoritme del màxim comú divisor.'], ['Arquimedes', 'Àrees, volums i el famós «Eureka!».'], ['René Descartes', 'Les coordenades cartesianes porten el seu nom.'], ['Blaise Pascal', 'El triangle de Pascal i la probabilitat.'], ['Pierre de Fermat', 'Nombres primers i el seu famós últim teorema.'], ['Leonhard Euler', 'Poliedres, grafs i el nombre e.'], ['Carl Friedrich Gauss', 'La suma d’1 a 100 i la campana de Gauss.'], ['Isaac Newton', 'Gravetat i càlcul matemàtic.'], ['Gottfried Wilhelm Leibniz', 'Càlcul i numeració binària.'], ['Hipàtia d’Alexandria', 'Matemàtica, astrònoma i mestra de l’antiguitat.'], ['Sophie Germain', 'Els nombres primers de Germain.'], ['Maria Gaetana Agnesi', 'Matemàtica coneguda per la corba d’Agnesi.'], ['Ada Lovelace', 'Pionera de la programació.'], ['Emmy Noether', 'Àlgebra, simetries i lleis de la física.']
  ];

  // Mateix càlcul que a l'Apps Script: l'ordre depèn del correu i del joc.
  function avatarOrder(email, game) {
    let seed = 2166136261;
    for (const c of (email + '|' + game)) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return [...Array.from({length: 5}, (_, level) => shuffle(Array.from({length: 5}, (_, style) => level * 5 + style))).flat(),
      ...shuffle(Array.from({length: 16}, (_, i) => 25 + i))];
  }
  function avatarThreshold(index, email, game, count) {
    const rank = avatarOrder(email, game).indexOf(index);
    const half = count * 100 / 2;
    return rank < 25 ? Math.ceil((rank + 1) * half / 25) : Math.ceil(half + (rank - 24) * half / 16);
  }
  function avatarPoints(recs) {
    return Object.values(recs).reduce((s, n) => s + Math.min(100, Math.max(0, Number(n) || 0)), 0);
  }
  function avatarInfo(i) {
    return i >= 25
      ? {name: HISTORICS[i - 25][0], description: HISTORICS[i - 25][1], historic: true}
      : {name: AVATAR_NAMES[i], description: STYLES[i % 5] + ' · Nivell ' + (Math.floor(i / 5) + 1), historic: false};
  }
  function portraitStyle(index) {
    const historic = index >= 25, i = historic ? index - 25 : index, cols = historic ? 4 : 7, rows = historic ? 4 : 6;
    return 'background-image:url("' + (historic ? IMG_HISTORICS : IMG_AVATARS) + '");background-size:' + (cols * 100) + '% ' + (rows * 100) +
      '%;background-position:' + ((i % cols) * 100 / (cols - 1)) + '% ' + (Math.floor(i / cols) * 100 / (rows - 1)) + '%';
  }

  /* ---------------- Estat ---------------- */

  let opts = null;
  let jugador = null;          // {correu, nom, cognoms, convidat, avatar}
  let categories = [];         // [{id, nom}] segons el full
  let records = {};            // {categoria: punts}
  let cua = {};                // {idPartida: {categoria, punts}} pendents d'enviar
  let enviant = false, entrant = false, desantAvatar = false;
  let temporitzador = null, darrerError = '';
  const $ = sel => typeof sel === 'string' ? document.querySelector(sel) : sel;
  const el = (tag, attrs = {}, ...fills) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...fills.filter(f => f !== null && f !== undefined));
    return e;
  };
  const guarda = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const llegeix = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const clauCua = () => 'puntuacions:cua:' + opts.joc + ':' + jugador.correu;
  const nouId = () => (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  const configurat = () => /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(CONFIG.url);

  /* ---------------- Comunicació amb l'Apps Script ---------------- */

  async function crida(dades) {
    if (!configurat()) throw new Error('Falta configurar l’URL de l’Apps Script a puntuacions.js. Pots jugar com a convidat.');
    let resposta;
    try {
      resposta = await fetch(CONFIG.url, {
        method: 'POST',
        body: new URLSearchParams({payload: JSON.stringify(dades)}),
        credentials: 'omit',
        signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined
      });
    } catch (e) {
      throw new Error('No hi ha connexió amb el full de puntuacions.');
    }
    if (!resposta.ok) throw new Error('El full de puntuacions no respon (' + resposta.status + ').');
    const r = await resposta.json();
    if (!r.ok) { const err = new Error(r.error || 'Error desconegut.'); err.servidor = true; throw err; }
    return r;
  }

  function aplicaEstat(r) {
    categories = r.categories;
    const nous = {};
    categories.forEach(c => { nous[c.id] = Number(r.records[c.id]) || 0; });
    for (const p of Object.values(cua)) if (p.categoria in nous) nous[p.categoria] = Math.max(nous[p.categoria], p.punts);
    records = nous;
    jugador.nom = r.nom;
    jugador.cognoms = r.cognoms;
    jugador.avatar = r.avatar;
    pintaXip();
    if (opts.alCanviarRecords) opts.alCanviarRecords({...records});
  }

  function persisteixCua() {
    if (senseFull()) return true;
    return guarda(clauCua(), Object.keys(cua).length ? JSON.stringify(cua) : null);
  }

  function programa(ms = 3000) {
    clearTimeout(temporitzador);
    temporitzador = setTimeout(envia, ms);
  }

  async function envia() {
    clearTimeout(temporitzador);
    if (enviant || senseFull()) return;
    const ids = Object.keys(cua);
    if (!ids.length) { pintaEstat(); return; }
    enviant = true;
    pintaEstat();
    const lot = ids.slice(0, 50).map(id => ({id, categoria: cua[id].categoria, punts: cua[id].punts}));
    const qui = jugador;
    let repeteix = false;
    try {
      const r = await crida({accio: 'desa', correu: qui.correu, joc: opts.joc, partides: lot});
      if (qui !== jugador) return;
      for (const p of lot) if (cua[p.id] && cua[p.id].punts <= p.punts) delete cua[p.id];
      persisteixCua();
      darrerError = '';
      aplicaEstat(r);
      repeteix = Object.keys(cua).length > 0;
    } catch (e) {
      darrerError = e.message;
    } finally {
      enviant = false;
      pintaEstat();
    }
    if (repeteix) programa(300);
  }

  // Si l'alumne tanca la pestanya amb punts pendents, s'intenta un últim enviament.
  function enviaEnSortir() {
    if (senseFull() || !configurat() || !Object.keys(cua).length || !navigator.sendBeacon) return;
    const partides = Object.entries(cua).slice(0, 50).map(([id, p]) => ({id, categoria: p.categoria, punts: p.punts}));
    navigator.sendBeacon(CONFIG.url, new URLSearchParams({payload: JSON.stringify({accio: 'desa', correu: jugador.correu, joc: opts.joc, partides})}));
  }

  /* ---------------- Entrada ---------------- */

  function entraProva(correu) {
    const desat = Number(llegeix('puntuacions:prova-avatar:' + opts.joc));
    jugador = {correu, nom: 'Prova', cognoms: 'Docent', convidat: false, prova: true, avatar: Number.isInteger(desat) && llegeix('puntuacions:prova-avatar:' + opts.joc) !== null ? desat : null};
    categories = opts.categories.map(c => ({id: c.id, nom: c.nom}));
    records = {};
    categories.forEach(c => { records[c.id] = PUNTS_PROVA; });
    cua = {};
    darrerError = '';
    guarda('puntuacions:correu', correu);
    refs.login.close();
    refs.error.textContent = '';
    pintaXip();
    if (opts.alEntrar) opts.alEntrar(api.jugador());
    if (opts.alCanviarRecords) opts.alCanviarRecords({...records});
  }

  async function entra(correu) {
    if (entrant) return;
    if (correu === CORREU_PROVA) return entraProva(correu);
    entrant = true;
    const ui = refs;
    ui.entra.disabled = ui.convidat.disabled = true;
    ui.correu.readOnly = true;
    ui.entra.textContent = 'Entrant…';
    ui.error.textContent = 'Recuperant les teves puntuacions…';
    try {
      const r = await crida({
        accio: 'entra', correu, joc: opts.joc, nomJoc: opts.nomJoc || opts.joc,
        categories: opts.categories.map(c => ({id: c.id, nom: c.nom}))
      });
      jugador = {correu, nom: r.nom, cognoms: r.cognoms, convidat: false, avatar: r.avatar};
      try { cua = JSON.parse(llegeix(clauCua()) || '{}') || {}; } catch (e) { cua = {}; }
      darrerError = '';
      aplicaEstat(r);
      guarda('puntuacions:correu', correu);
      ui.login.close();
      ui.error.textContent = '';
      if (opts.alEntrar) opts.alEntrar(api.jugador());
      if (Object.keys(cua).length) envia();
    } catch (e) {
      ui.error.textContent = e.message;
    } finally {
      entrant = false;
      ui.entra.disabled = ui.convidat.disabled = false;
      ui.correu.readOnly = false;
      ui.entra.textContent = 'Entra';
    }
  }

  function entraConvidat() {
    const i = Math.floor(Math.random() * HISTORICS.length);
    jugador = {correu: '', nom: HISTORICS[i][0], cognoms: '', convidat: true, avatar: 25 + i};
    categories = opts.categories.map(c => ({id: c.id, nom: c.nom}));
    records = {};
    cua = {};
    darrerError = '';
    refs.login.close();
    pintaXip();
    if (opts.alEntrar) opts.alEntrar(api.jugador());
  }

  function obreEntrada() {
    refs.correu.value = jugador && !jugador.convidat ? jugador.correu : (llegeix('puntuacions:correu') || '');
    refs.error.textContent = configurat() ? '' : 'Falta configurar l’URL de l’Apps Script a puntuacions.js. Pots jugar com a convidat.';
    refs.login.showModal();
    setTimeout(() => refs.correu.focus(), 50);
  }

  /* ---------------- Interfície ---------------- */

  const CSS = `
  .pt-dialog{border:0;border-radius:22px;padding:0;width:min(480px,calc(100% - 24px));color:#142039;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 20px 70px #0006}
  .pt-dialog::backdrop{background:#081224cc}
  .pt-dialog .pt-cap{background:#101d35;color:white;padding:22px 24px 18px}
  .pt-dialog .pt-cap small{color:#65e3e0;font-weight:700;letter-spacing:.08em;font-size:12px;text-transform:uppercase}
  .pt-dialog .pt-cap h2{margin:4px 0 0;font-size:24px;line-height:1.2}
  .pt-dialog .pt-cos{padding:20px 24px 24px;display:grid;gap:12px}
  .pt-dialog label{font-weight:600;font-size:14px}
  .pt-dialog input{font:inherit;width:100%;padding:11px 12px;border:1px solid #7586a1;border-radius:10px;margin-top:5px;color:#142039;background:white}
  .pt-dialog button,.pt-xip,.pt-toast{font:inherit;cursor:pointer}
  .pt-dialog button{border:1px solid #dbe2ec;background:#f7f9fd;color:#142039;border-radius:12px;padding:11px 16px}
  .pt-dialog button:hover:not(:disabled){border-color:#2055cb}
  .pt-dialog button:disabled{opacity:.6;cursor:default}
  .pt-dialog .pt-primari{background:#2055cb;border-color:#2055cb;color:white;font-weight:700}
  .pt-dialog .pt-botons{display:flex;gap:10px;flex-wrap:wrap}
  .pt-dialog .pt-error{min-height:1.4em;margin:0;color:#a52a3a;font-size:14px}
  .pt-dialog .pt-nota{margin:0;color:#52617a;font-size:13px}
  .pt-dialog :focus-visible,.pt-xip:focus-visible{outline:3px solid #e3a748;outline-offset:2px}
  .pt-perfil{width:min(860px,calc(100% - 24px));max-height:calc(100% - 24px)}
  .pt-perfil .pt-cap{display:flex;align-items:center;gap:16px}
  .pt-perfil .pt-cap h2{font-size:22px}
  .pt-perfil .pt-tanca{margin-left:auto;background:transparent!important;color:white!important;border-color:#7586a1!important}
  .pt-perfil .pt-cos{max-height:calc(100dvh - 160px);overflow:auto}
  .pt-av{display:inline-grid;place-items:center;border-radius:50%;background-color:#65e3e0;color:#10203b;font-weight:800;background-repeat:no-repeat;flex:none;overflow:hidden}
  .pt-av.pt-hist{box-shadow:0 0 0 3px #e4b64e}
  .pt-av-gran{width:84px;height:84px;font-size:28px}
  .pt-graella{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px}
  .pt-opcio{display:grid!important;justify-items:center;gap:5px;padding:10px 4px!important;font-size:12px!important;line-height:1.25}
  .pt-opcio .pt-av{width:70px;height:70px;font-size:22px}
  .pt-opcio small{color:#52617a;font-size:11px}
  .pt-opcio[aria-pressed="true"]{border-color:#2055cb!important;background:#e7efff!important;box-shadow:inset 0 0 0 2px #2055cb}
  .pt-opcio.pt-bloquejat .pt-av{filter:grayscale(1) brightness(.35)}
  .pt-opcio.pt-bloquejat{background:#e8ebf0!important}
  .pt-trofeus{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin:8px 0 12px}
  .pt-trofeu{border:1px solid #dbe2ec;border-radius:14px;padding:10px 12px;display:grid;gap:3px;font-size:14px}
  .pt-trofeu.pt-fet{border-color:#9be3c1;background:#effbf5}
  .pt-trofeu .pt-icona{font-size:26px;line-height:1.1}
  .pt-trofeu b{color:#2055cb}
  .pt-mitjana{margin:2px 0 0;font-size:17px;font-weight:700;color:#142039}
  .pt-progres{height:10px;background:#e9effb;border-radius:6px;overflow:hidden}
  .pt-progres span{display:block;height:100%;background:#2055cb}
  button.pt-xip{display:inline-flex;align-items:center;gap:9px;border:1px solid #7586a1;background:#203350;color:white;border-radius:30px;padding:4px 12px 4px 4px;max-width:100%;min-height:44px}
  button.pt-xip:hover{border-color:#65e3e0;background:#203350;color:white}
  .pt-xip .pt-av{width:36px;height:36px;font-size:14px}
  .pt-xip .pt-nom{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:22ch;font-weight:600}
  .pt-xip .pt-punt{width:10px;height:10px;border-radius:50%;flex:none;background:#7586a1}
  .pt-xip[data-estat="desat"] .pt-punt{background:#4ade80}
  .pt-xip[data-estat="desant"] .pt-punt{background:#65e3e0;animation:pt-batec 1s infinite}
  .pt-xip[data-estat="pendent"] .pt-punt,.pt-xip[data-estat="error"] .pt-punt{background:#f59e0b}
  .pt-flotant{position:fixed;top:12px;right:12px;z-index:50}
  button.pt-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:60;background:#101d35;color:white;border:2px solid #65e3e0;border-radius:16px;padding:12px 18px;box-shadow:0 10px 40px #0005;max-width:calc(100% - 24px)}
  button.pt-toast:hover{background:#101d35;color:white}
  .pt-estat-text{margin:0;font-size:14px;color:#52617a}
  .pt-xip[hidden],.pt-toast[hidden],.pt-dialog [hidden]{display:none!important}
  @keyframes pt-batec{50%{opacity:.35}}
  @media (prefers-reduced-motion:reduce){.pt-xip[data-estat="desant"] .pt-punt{animation:none}}
  @media (max-width:560px){.pt-xip .pt-nom{max-width:12ch}.pt-graella{grid-template-columns:repeat(3,minmax(0,1fr))}.pt-opcio .pt-av{width:58px;height:58px}}
  `;

  const refs = {};

  function construeix() {
    document.head.append(el('style', {text: CSS}));

    refs.correu = el('input', {type: 'email', id: 'pt-correu', required: true, maxlength: 254, autocomplete: 'email', placeholder: 'nom.cognom@centre.cat'});
    refs.error = el('p', {class: 'pt-error', role: 'status', 'aria-live': 'polite'});
    refs.entra = el('button', {type: 'submit', class: 'pt-primari', text: 'Entra'});
    refs.convidat = el('button', {type: 'button', text: 'Juga com a convidat', onclick: entraConvidat});
    refs.login = el('dialog', {class: 'pt-dialog', 'aria-labelledby': 'pt-titol'},
      el('div', {class: 'pt-cap'}, el('small', {text: 'Laboratori de matemàtiques'}), el('h2', {id: 'pt-titol', text: opts.nomJoc || 'Benvingut!'})),
      el('form', {class: 'pt-cos', onsubmit: e => {
        e.preventDefault();
        const c = refs.correu.value.trim().toLowerCase();
        if (!refs.correu.checkValidity() || !c) { refs.error.textContent = 'Escriu el teu correu del centre.'; return; }
        entra(c);
      }},
      el('label', {for: 'pt-correu', text: 'Correu del centre'}, refs.correu),
      refs.error,
      el('div', {class: 'pt-botons'}, refs.entra, refs.convidat),
      el('p', {class: 'pt-nota', text: 'Amb el correu, els teus rècords i avatars es desen i els recuperes des de qualsevol dispositiu. Com a convidat, no es desa res.'}))
    );
    refs.login.addEventListener('cancel', e => { if (!jugador || entrant) e.preventDefault(); });

    refs.perfilAv = el('span', {class: 'pt-av pt-av-gran', 'aria-hidden': 'true'});
    refs.perfilNom = el('h2');
    refs.perfilSub = el('div', {class: 'pt-nota', style: 'color:#c5d4ed'});
    refs.estatText = el('p', {class: 'pt-estat-text', role: 'status'});
    refs.reintenta = el('button', {type: 'button', text: 'Torna a desar ara', onclick: () => envia()});
    refs.canvia = el('button', {type: 'button', text: 'Canvia d’alumne', onclick: () => { refs.perfil.close(); canviaJugador(); }});
    refs.progres = el('div');
    refs.graella = el('div', {class: 'pt-graella'});
    refs.coleccio = el('section', {}, el('h3', {text: 'Els teus avatars en aquest joc', style: 'margin:6px 0'}), refs.progres, refs.graella);
    refs.mitjana = el('p', {class: 'pt-mitjana'});
    refs.llistaTrofeus = el('div', {class: 'pt-trofeus'});
    refs.trofeus = el('section', {hidden: true},
      el('h3', {text: 'Els teus trofeus', style: 'margin:6px 0 0'}), refs.mitjana,
      el('p', {class: 'pt-nota', text: 'Cada categoria compta entre 0 i 100 punts. Amb 100 punts aconsegueixes el trofeu 🏆.'}),
      refs.llistaTrofeus,
      el('div', {class: 'pt-botons'}, el('button', {type: 'button', class: 'pt-primari', text: 'Descarrega captura dels trofeus', onclick: () => descarregaTrofeus()})),
      el('div', {style: 'height:14px'}));
    refs.perfil = el('dialog', {class: 'pt-dialog pt-perfil', 'aria-label': 'Perfil del jugador'},
      el('div', {class: 'pt-cap'}, refs.perfilAv, el('div', {}, refs.perfilNom, refs.perfilSub),
        el('button', {type: 'button', class: 'pt-tanca', text: 'Tanca', onclick: () => refs.perfil.close()})),
      el('div', {class: 'pt-cos'}, refs.estatText, el('div', {class: 'pt-botons'}, refs.reintenta, refs.canvia), refs.trofeus, refs.coleccio)
    );

    refs.xipAv = el('span', {class: 'pt-av', 'aria-hidden': 'true'});
    refs.xipNom = el('span', {class: 'pt-nom'});
    refs.xip = el('button', {type: 'button', class: 'pt-xip', hidden: true, onclick: obrePerfil}, refs.xipAv, refs.xipNom, el('span', {class: 'pt-punt', 'aria-hidden': 'true'}));
    const lloc = opts.lloc && $(opts.lloc);
    if (lloc) lloc.append(refs.xip);
    else { refs.xip.classList.add('pt-flotant'); document.body.append(refs.xip); }

    refs.toast = el('button', {type: 'button', class: 'pt-toast', hidden: true, onclick: () => { refs.toast.hidden = true; obrePerfil(); }});
    document.body.append(refs.login, refs.perfil, refs.toast);
  }

  function inicials() {
    const a = Array.from(jugador.nom || '')[0] || '', b = Array.from(jugador.cognoms || '')[0] || '';
    return (a + b).toLocaleUpperCase('ca') || '?';
  }

  function avatarActual() {
    const id = jugador && jugador.avatar;
    if (!Number.isInteger(id) || id < 0 || id >= N_AVATARS) return null;
    if (jugador.convidat) return id;
    return avatarPoints(records) >= avatarThreshold(id, jugador.correu, opts.joc, categories.length) ? id : null;
  }

  function pintaAvatar(node, id) {
    node.style.cssText = id === null ? '' : portraitStyle(id);
    node.classList.toggle('pt-hist', id !== null && id >= 25);
    node.textContent = id === null ? inicials() : '';
  }

  function pintaXip() {
    if (!jugador) { refs.xip.hidden = true; return; }
    pintaAvatar(refs.xipAv, avatarActual());
    refs.xipNom.textContent = jugador.convidat ? jugador.nom + ' (convidat)' : jugador.nom;
    refs.xip.hidden = false;
    pintaEstat();
    if (refs.perfil.open) pintaPerfil();
  }

  function textEstat() {
    if (!jugador) return ['', ''];
    if (jugador.convidat) return ['convidat', 'Mode convidat: els punts no es desen.'];
    if (jugador.prova) return ['convidat', 'Compte de prova: 999 punts a totes les categories. No es desa res al full.'];
    const pendents = Object.keys(cua).length;
    if (enviant) return ['desant', 'Desant les puntuacions…'];
    if (pendents && darrerError) return ['error', darrerError + ' Hi ha ' + pendents + ' partida' + (pendents > 1 ? 's' : '') + ' pendent' + (pendents > 1 ? 's' : '') + ' de desar; es tornarà a provar automàticament.'];
    if (pendents) return ['pendent', 'Hi ha puntuacions pendents de desar.'];
    return ['desat', 'Tot desat al full de puntuacions.'];
  }

  function pintaEstat() {
    const [estat, text] = textEstat();
    refs.xip.dataset.estat = estat;
    refs.xip.title = text + ' Toca per obrir el perfil.';
    refs.xip.setAttribute('aria-label', (jugador ? jugador.nom : '') + '. ' + text + ' Obre el perfil.');
    refs.estatText.textContent = text;
    refs.reintenta.hidden = senseFull() || !Object.keys(cua).length;
  }

  function pintaPerfil() {
    const actual = avatarActual();
    pintaAvatar(refs.perfilAv, actual);
    refs.perfilNom.textContent = jugador.convidat ? jugador.nom : jugador.nom + ' ' + jugador.cognoms;
    refs.perfilSub.textContent = jugador.convidat ? 'Convidat · ' + HISTORICS[jugador.avatar - 25][1] : jugador.correu;
    pintaEstat();
    refs.trofeus.hidden = !opts.trofeus;
    if (opts.trofeus) pintaTrofeus();
    refs.coleccio.hidden = jugador.convidat;
    if (jugador.convidat) return;

    const punts = avatarPoints(records), total = categories.length * 100, n = categories.length;
    const desbloquejats = Array.from({length: N_AVATARS}, (_, i) => punts >= avatarThreshold(i, jugador.correu, opts.joc, n)).filter(Boolean).length;
    refs.progres.replaceChildren(
      el('p', {class: 'pt-nota', text: punts + ' / ' + total + ' punts · ' + desbloquejats + ' / ' + N_AVATARS +
        ' avatars desbloquejats. Cada categoria aporta fins a 100 punts. Els avatars d’aquest joc només es desbloquegen jugant-hi.'}),
      el('div', {class: 'pt-progres'}, el('span', {style: 'width:' + Math.min(100, punts / total * 100) + '%'})),
      el('div', {style: 'height:10px'})
    );

    const opcio = (id, nom, sub, bloquejat) => {
      const av = el('span', {class: 'pt-av', 'aria-hidden': 'true'});
      pintaAvatar(av, id);
      return el('button', {
        type: 'button', class: 'pt-opcio' + (bloquejat ? ' pt-bloquejat' : ''), 'aria-pressed': String(actual === id),
        disabled: bloquejat || desantAvatar, title: nom + (sub ? ' · ' + sub : ''), onclick: () => triaAvatar(id)
      }, av, el('span', {text: nom}), sub ? el('small', {text: sub}) : null);
    };
    refs.graella.replaceChildren(
      opcio(null, 'Inicials', '', false),
      ...avatarOrder(jugador.correu, opts.joc).map(i => {
        const llindar = avatarThreshold(i, jugador.correu, opts.joc, n), info = avatarInfo(i), bloquejat = punts < llindar;
        return opcio(i, info.name, bloquejat ? llindar + ' punts' : (info.historic ? 'Històric' : info.description), bloquejat);
      })
    );
  }

  /* ---------------- Trofeus ---------------- */

  // Puntuació de cada categoria entre 0 i 100: si un rècord passa de 100, només en compten 100.
  function resumTrofeus() {
    const llista = opts.categories.map(c => {
      const brut = Math.max(0, Math.round(Number(records[c.id]) || 0));
      return {nom: c.nom || c.id, punts: Math.min(100, brut), extra: Math.max(0, brut - 100)};
    });
    const mitjana = llista.reduce((s, c) => s + c.punts, 0) / llista.length;
    return {llista, mitjana, aconseguits: llista.filter(c => c.punts >= 100).length};
  }
  const decimal = n => n.toFixed(1).replace('.', ',').replace(/,0$/, '');

  function pintaTrofeus() {
    const {llista, mitjana, aconseguits} = resumTrofeus();
    refs.mitjana.textContent = 'Puntuació mitjana: ' + decimal(mitjana) + ' / 100 · ' + aconseguits + ' de ' + llista.length + ' trofeus';
    refs.llistaTrofeus.replaceChildren(...llista.map(c => el('div', {class: 'pt-trofeu' + (c.punts >= 100 ? ' pt-fet' : '')},
      el('span', {class: 'pt-icona', 'aria-hidden': 'true', text: c.punts >= 100 ? '🏆' : '🌱'}),
      el('span', {text: c.nom}),
      el('b', {text: c.punts + ' / 100'}),
      c.extra ? el('small', {text: '🔥 +' + c.extra + ' punts extra (no compten per a la mitjana)', style: 'color:#986014'}) : null,
      el('div', {class: 'pt-progres'}, el('span', {style: 'width:' + c.punts + '%'})))));
  }

  // Dibuixa el resum en una imatge PNG i la descarrega.
  function descarregaTrofeus() {
    const {llista, mitjana, aconseguits} = resumTrofeus();
    const W = 900, CAP = 210, FILA = 58, H = CAP + llista.length * FILA + 70, escala = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * escala; canvas.height = H * escala;
    const g = canvas.getContext('2d');
    g.scale(escala, escala);
    const font = (mida, gruix = 400) => gruix + ' ' + mida + 'px system-ui,-apple-system,"Segoe UI",sans-serif';
    const retalla = (text, ample) => { let t = text; while (t.length > 1 && g.measureText(t).width > ample) t = t.slice(0, -2) + '…'; return t; };
    g.fillStyle = 'white'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#101d35'; g.fillRect(0, 0, W, CAP - 30);
    g.fillStyle = '#65e3e0'; g.font = font(14, 700); g.fillText('LABORATORI DE MATEMÀTIQUES · TROFEUS', 36, 42);
    g.fillStyle = 'white'; g.font = font(30, 800); g.fillText(retalla(opts.nomJoc || opts.joc, W - 72), 36, 82);
    const qui = jugador.convidat ? jugador.nom + ' (convidat)' : (jugador.nom + ' ' + jugador.cognoms).trim();
    g.font = font(19, 600); g.fillText(retalla(qui, W - 300), 36, 116);
    g.fillStyle = '#c5d4ed'; g.font = font(15);
    g.fillText(retalla((jugador.correu ? jugador.correu + ' · ' : '') + new Date().toLocaleString('ca-ES', {dateStyle: 'long', timeStyle: 'short'}), W - 300), 36, 142);
    g.textAlign = 'right';
    g.fillStyle = '#65e3e0'; g.font = font(44, 800); g.fillText(decimal(mitjana), W - 36, 100);
    g.fillStyle = 'white'; g.font = font(15, 600); g.fillText('mitjana sobre 100 · ' + aconseguits + '/' + llista.length + ' trofeus', W - 36, 130);
    g.textAlign = 'left';
    llista.forEach((c, i) => {
      const y = CAP + i * FILA;
      if (i % 2) { g.fillStyle = '#f5f8fd'; g.fillRect(20, y - 8, W - 40, FILA); }
      g.font = font(26); g.fillStyle = '#142039'; g.fillText(c.punts >= 100 ? '🏆' : '🌱', 36, y + 30);
      g.font = font(17, 600); g.fillText(retalla(c.nom, 400), 80, y + 28);
      g.fillStyle = '#e9effb'; g.fillRect(460, y + 14, 200, 14);
      g.fillStyle = c.punts >= 100 ? '#1f9d63' : '#2055cb'; g.fillRect(460, y + 14, 2 * c.punts, 14);
      g.textAlign = 'right';
      g.fillStyle = '#142039'; g.font = font(17, 700); g.fillText(c.punts + ' / 100', c.extra ? W - 130 : W - 36, y + 28);
      if (c.extra) { g.fillStyle = '#986014'; g.font = font(15, 700); g.fillText('🔥 +' + c.extra, W - 36, y + 28); }
      g.textAlign = 'left';
    });
    g.fillStyle = '#52617a'; g.font = font(13);
    g.fillText('Cada categoria compta entre 0 i 100 punts per a la mitjana. 🔥 = punts extra, que no compten per a la mitjana.', 36, H - 28);
    const nom = ('trofeus-' + opts.joc + '-' + (jugador.nom || 'alumne')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '-') + '.png';
    canvas.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = el('a', {href: url, download: nom});
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }, 'image/png');
  }

  function obrePerfil() {
    if (!jugador) return obreEntrada();
    refs.toast.hidden = true;
    pintaPerfil();
    refs.perfil.showModal();
  }

  async function triaAvatar(id) {
    if (desantAvatar || jugador.convidat) return;
    if (jugador.prova) {
      jugador.avatar = id;
      guarda('puntuacions:prova-avatar:' + opts.joc, String(id));
      pintaXip();
      pintaPerfil();
      refs.estatText.textContent = 'Avatar canviat (compte de prova: només en aquest navegador).';
      return;
    }
    desantAvatar = true;
    pintaPerfil();
    refs.estatText.textContent = 'Desant l’avatar…';
    try {
      if (Object.keys(cua).length) await envia();
      const r = await crida({accio: 'avatar', correu: jugador.correu, joc: opts.joc, avatar: id});
      desantAvatar = false;
      aplicaEstat(r);
      refs.estatText.textContent = 'Avatar desat.';
    } catch (e) {
      desantAvatar = false;
      pintaPerfil();
      refs.estatText.textContent = e.message;
    }
  }

  function avisa(text) {
    refs.toast.textContent = text;
    refs.toast.hidden = false;
    clearTimeout(refs.toastTemps);
    refs.toastTemps = setTimeout(() => { refs.toast.hidden = true; }, 7000);
  }

  function canviaJugador() {
    if (jugador && !jugador.convidat && Object.keys(cua).length) {
      envia();
      // La cua queda guardada en aquest navegador i s'enviarà quan l'alumne torni a entrar.
    }
    jugador = null;
    records = {};
    cua = {};
    pintaXip();
    obreEntrada();
  }

  /* ---------------- API pública ---------------- */

  const api = {
    inicia(o) {
      if (opts) throw new Error('Puntuacions.inicia només es pot cridar una vegada.');
      if (!o || !/^[a-z0-9][a-z0-9_-]{1,60}$/.test(o.joc || '')) throw new Error('Puntuacions: cal un identificador de joc en minúscules (ex.: «fraccions-2eso»).');
      if (!Array.isArray(o.categories) || !o.categories.length) throw new Error('Puntuacions: cal indicar les categories del joc.');
      o.categories.forEach(c => { if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,60}$/.test(c.id || '')) throw new Error('Puntuacions: identificador de categoria no vàlid: ' + c.id); });
      opts = o;
      categories = o.categories.map(c => ({id: c.id, nom: c.nom}));
      const arrenca = () => {
        construeix();
        obreEntrada();
        setInterval(() => { if (Object.keys(cua).length) envia(); }, 20000);
        window.addEventListener('online', () => envia());
        window.addEventListener('pagehide', enviaEnSortir);
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enviaEnSortir(); });
        window.addEventListener('beforeunload', e => {
          if (jugador && !jugador.convidat && Object.keys(cua).length) { e.preventDefault(); e.returnValue = ''; }
        });
      };
      if (document.body) arrenca(); else document.addEventListener('DOMContentLoaded', arrenca);
      return api;
    },

    /** {correu, nom, cognoms, convidat} o null si encara no ha entrat ningú. */
    jugador() {
      return jugador ? {correu: jugador.correu, nom: jugador.nom, cognoms: jugador.cognoms, convidat: jugador.convidat, prova: !!jugador.prova} : null;
    },

    /** Categories tal com són al full (el docent pot haver-ne canviat els noms). */
    categories() { return categories.map(c => ({...c})); },

    /** Millor puntuació de l'alumne en una categoria. */
    record(categoria) { return records[categoria] || 0; },

    records() { return {...records}; },

    /** Identificador per a una partida nova. Una partida = una fila al full. */
    novaPartida() { return nouId(); },

    /**
     * Desa la puntuació d'una partida. Es pot cridar tantes vegades com calgui durant
     * la partida amb el mateix identificador: al full es queda la puntuació més alta.
     * Retorna {record: true si és un rècord nou, nousAvatars: nombre d'avatars desbloquejats}.
     */
    desa(categoria, punts, partida) {
      if (!jugador) return {record: false, nousAvatars: 0};
      if (!categories.some(c => c.id === categoria)) {
        console.error('Puntuacions: la categoria «' + categoria + '» no existeix en aquest joc.');
        return {record: false, nousAvatars: 0};
      }
      punts = Math.max(0, Math.round(Number(punts) || 0));
      const abans = avatarPoints(records), anterior = records[categoria] || 0;
      if (punts > anterior) records[categoria] = punts;
      let nousAvatars = 0;
      if (!senseFull()) {
        const id = partida || nouId();
        if (!cua[id] || cua[id].punts < punts) cua[id] = {categoria, punts};
        if (!persisteixCua()) darrerError = 'No es pot guardar una còpia en aquest navegador. No tanquis la pàgina fins que tot estigui desat.';
        programa();
        const despres = avatarPoints(records);
        if (despres > abans) {
          nousAvatars = Array.from({length: N_AVATARS}, (_, i) => avatarThreshold(i, jugador.correu, opts.joc, categories.length))
            .filter(t => t > abans && t <= despres).length;
          if (nousAvatars) avisa('🎉 Has desbloquejat ' + (nousAvatars === 1 ? 'un avatar nou! Toca aquí per veure’l.' : nousAvatars + ' avatars nous! Toca aquí per veure’ls.'));
        }
        pintaEstat();
      }
      if (punts > anterior && opts.alCanviarRecords) opts.alCanviarRecords({...records});
      return {record: punts > anterior, nousAvatars};
    },

    /** Envia ara mateix el que hi hagi pendent (per exemple, en acabar una partida). */
    desaAra() { return envia(); },

    canviaJugador,
    obrePerfil
  };

  window.Puntuacions = api;
})();
