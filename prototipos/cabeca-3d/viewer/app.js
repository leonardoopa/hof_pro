// Página local do HOF PRO 3D: lê o manifest do plano e monta antes e depois.
// Sem framework e sem build. Formato do manifest: ver global-context.md.
'use strict';

const NOMES_VISTA = { frente: 'Frente', '34d': 'Três quartos direito', perfil_d: 'Perfil direito' };
const NOMES_EXPRESSAO = { franzir: 'Franzir', surpresa: 'Surpresa', sorriso: 'Sorriso' };
// "C" é ponto sem lado (não bilateral): não mostra texto de lado.
const NOMES_LADO = { D: 'Lado direito', E: 'Lado esquerdo' };
const FASES = [
  ['antes', 'Antes'],
  ['depois', 'Depois'],
];

const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Regra do ?plano=: nome com "/" é relativo a viewer/; sem "/", fica em ../out/<nome>/. */
function pastaDoPlano(plano) {
  return plano.includes('/') ? plano.replace(/\/+$/, '') + '/' : `../out/${plano}/`;
}

/** Cria um elemento: h('div', {class: 'x', 'data-testid': 'y'}, filho, 'texto'). */
function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') for (const [prop, val] of Object.entries(v)) el.style.setProperty(prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), val);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const f of filhos.flat()) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}

/** Ícones desenhados (traço 1,75, 20 px). */
const ICONES = {
  info: '<circle cx="10" cy="10" r="7.25"/><path d="M10 9v4.5M10 6.6v.1"/>',
  alerta: '<path d="M10 3.2 17.4 16H2.6L10 3.2Z"/><path d="M10 8.5v3.3M10 14v.1"/>',
  tocar: '<path d="M6.5 4.5v11l9-5.5-9-5.5Z"/>',
  pausar: '<path d="M7 4.5v11M13 4.5v11"/>',
  video: '<rect x="2.75" y="5" width="10.5" height="10" rx="2"/><path d="m13.25 9 4-2.25v6.5l-4-2.25"/><path d="M3 17 17 3"/>',
};
function icone(nome) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icone icone-${nome}`);
  svg.innerHTML = ICONES[nome];
  return svg;
}

function temQuantidade(p) {
  return Number(p.amount) > 0;
}

function textoDoPonto(p) {
  return `${p.label} · ${p.treatment_label} ${numero.format(p.amount)} ${p.unit}`;
}

function iniciar() {
  const app = document.getElementById('app');
  const plano = (new URLSearchParams(location.search).get('plano') || 'reference-demo').trim();
  const pasta = pastaDoPlano(plano);

  fetch(pasta + 'manifest.json', { cache: 'no-store' })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((m) => {
      if (!m || !Array.isArray(m.images) || !Array.isArray(m.points)) throw new Error('manifest incompleto');
      app.replaceChildren(...montarPagina(m, pasta));
      document.title = `${m.plan?.title || plano} · HOF PRO 3D`;
    })
    .catch((e) => {
      console.error(e);
      app.replaceChildren(montarErro(plano));
      document.title = 'Plano não encontrado · HOF PRO 3D';
    });
}

function montarErro(plano) {
  return h(
    'main',
    { class: 'erro-pagina' },
    h(
      'div',
      { class: 'erro', 'data-testid': 'erro', role: 'alert' },
      `Não encontrei o resultado do plano "${plano}". Rode make build e recarregue.`,
    ),
  );
}

function montarPagina(m, pasta) {
  // ?v=<generated_at> nas imagens e vídeos: depois de um make build, o navegador
  // não reaproveita PNG ou MP4 antigos debaixo dos marcadores novos.
  const versao = m.generated_at ? `?v=${encodeURIComponent(m.generated_at)}` : '';
  const arquivo = (nome) => pasta + nome + versao;
  const pontos = m.points;
  const tratados = pontos.filter(temQuantidade);
  const semQuantidade = pontos.filter((p) => !temQuantidade(p));
  // Só os pontos com quantidade ganham número (o mesmo no marcador e na lista).
  const ordem = new Map(tratados.map((p, i) => [p.id, i + 1]));
  // Estado dos marcadores, mudado pelas caixas de seleção acima das vistas.
  const estado = { zeros: false, ocultar: false };
  const desenhos = [];
  const imagem = (filtro) => m.images.find(filtro);

  // ---------- topo ----------
  const aviso = h(
    'div',
    { class: 'aviso-barra' },
    h('div', { class: 'aviso-conteudo' }, icone('info'), h('p', { 'data-testid': 'aviso' }, m.disclaimer || 'Ilustração gerada a partir do plano. Não é previsão de resultado.')),
  );

  const meta = [];
  if (m.plan?.id !== undefined) meta.push(`Plano nº ${m.plan.id}`);
  const quando = m.generated_at ? new Date(m.generated_at) : null;
  if (quando && !Number.isNaN(quando.getTime())) meta.push(`gerado em ${dataHora.format(quando)}`);
  meta.push(`${pontos.length} ${pontos.length === 1 ? 'ponto' : 'pontos'}`);

  const cabecalho = h(
    'header',
    { class: 'cabecalho' },
    h('p', { class: 'marca' }, 'HOF PRO ', h('span', {}, '3D')),
    h('h1', {}, m.plan?.title || 'Plano sem título'),
    h('p', { class: 'meta' }, meta.join(' · ')),
  );

  // ---------- imagens ----------
  function palco(img, fase, rotulo, comMarcadores) {
    const caixa = h('div', { class: 'palco', 'data-fase': fase });
    if (!img) {
      caixa.classList.add('is-vazio');
      caixa.append(h('p', { class: 'vazio' }, 'Imagem indisponível'));
      return caixa;
    }
    const el = h('img', { src: arquivo(img.file), alt: rotulo, width: img.width || 768, height: img.height || 1024 });
    el.addEventListener('error', () => {
      caixa.classList.add('is-vazio');
      el.replaceWith(h('p', { class: 'vazio' }, 'Imagem indisponível'));
    });
    caixa.append(el);
    if (comMarcadores) {
      const desenhar = () => {
        for (const antigo of caixa.querySelectorAll('.marcador')) antigo.remove();
        if (estado.ocultar) return;
        for (const p of pontos) {
          const s = p.screen?.[img.file];
          if (!s || s.visible !== true) continue;
          const zero = !temQuantidade(p);
          if (zero && !estado.zeros) continue;
          const texto = textoDoPonto(p);
          caixa.append(
            h(
              'span',
              {
                class: zero ? 'marcador is-zero' : 'marcador',
                'data-testid': 'marcador',
                'data-point-id': p.id,
                role: 'img',
                'aria-label': texto,
                title: texto,
                style: { left: `${s.x * 100}%`, top: `${s.y * 100}%`, '--cor': p.color || 'var(--primary)' },
              },
              zero ? null : String(ordem.get(p.id)),
            ),
          );
        }
      };
      desenhos.push(desenhar);
      desenhar();
    }
    return caixa;
  }

  function par(testid, titulo, achar, comMarcadores) {
    return h(
      'article',
      { class: 'comparacao', 'data-testid': testid },
      h('h3', {}, titulo),
      h(
        'div',
        { class: 'par' },
        FASES.map(([fase, rotulo]) =>
          h('figure', {}, palco(achar(fase), fase, `${rotulo}, ${titulo.toLowerCase()}`, comMarcadores), h('figcaption', {}, rotulo)),
        ),
      ),
    );
  }

  const vistas = (m.views || []).map((v) =>
    par(`comparar-${v}`, NOMES_VISTA[v] || v, (fase) => imagem((i) => i.kind === 'neutro' && i.view === v && i.phase === fase), true),
  );
  const expressoes = (m.expressions || []).map((e) =>
    par(`expressao-${e}`, NOMES_EXPRESSAO[e] || e, (fase) => imagem((i) => i.kind === 'expressao' && i.expression === e && i.phase === fase), false),
  );

  const redesenhar = () => desenhos.forEach((d) => d());
  const opcao = (testid, rotulo, chave, ajuda) => {
    const caixa = h('input', { type: 'checkbox', 'data-testid': testid });
    caixa.addEventListener('change', () => {
      estado[chave] = caixa.checked;
      redesenhar();
    });
    return h('label', { class: 'opcao', title: ajuda }, caixa, h('span', {}, rotulo));
  };
  const opcoes = h(
    'div',
    { class: 'opcoes', role: 'group', 'aria-label': 'Marcadores' },
    semQuantidade.length ? opcao('mostrar-zeros', 'Mostrar pontos sem quantidade', 'zeros', 'Pontos do plano com quantidade 0, em cinza e sem número') : null,
    opcao('ocultar-marcadores', 'Ocultar marcadores', 'ocultar', 'Compara o volume sem os marcadores por cima'),
  );
  const secaoVistas = h(
    'section',
    { class: 'secao', 'aria-labelledby': 's-vistas' },
    h('div', { class: 'secao-topo' }, h('h2', { id: 's-vistas' }, 'Vistas'), opcoes),
    h('div', { class: 'pilha' }, vistas),
  );
  const secaoExpressoes = h(
    'section',
    { class: 'secao', 'aria-labelledby': 's-expressoes' },
    h('h2', { id: 's-expressoes' }, 'Expressões'),
    h('div', { class: 'grade-expressoes' }, expressoes),
  );

  // ---------- vídeos ----------
  const secaoVideos = montarVideos(m, arquivo);

  // ---------- lista de pontos ----------
  const itemDaLista = (p) => {
    const lado = NOMES_LADO[p.side];
    const n = ordem.get(p.id);
    return h(
      'li',
      { 'data-point-id': p.id, class: n ? null : 'is-zero', tabindex: 0, 'aria-label': [`${n ? n + '. ' : ''}${textoDoPonto(p)}`, lado && lado.toLowerCase()].filter(Boolean).join(', ') },
      h('span', { class: 'num', style: { '--cor': p.color || 'var(--primary)' }, 'aria-hidden': 'true' }, n ? String(n) : null),
      h('span', { class: 'nome' }, h('strong', {}, p.label), h('small', {}, [lado, p.treatment_label].filter(Boolean).join(' · '))),
      h('span', { class: 'qtd' }, numero.format(p.amount), h('small', {}, ` ${p.unit}`)),
    );
  };
  const porRegiao = (lista) => {
    const grupos = new Map();
    for (const p of lista) {
      if (!grupos.has(p.region)) grupos.set(p.region, { titulo: p.region_label || p.region, itens: [] });
      grupos.get(p.region).itens.push(p);
    }
    return [...grupos.values()].map((g) => h('div', { class: 'grupo' }, h('h3', {}, g.titulo), h('ul', {}, g.itens.map(itemDaLista))));
  };
  const lista = h('div', { class: 'lista-pontos', 'data-testid': 'lista-pontos' }, porRegiao(tratados));
  if (semQuantidade.length) {
    lista.append(
      h(
        'details',
        { class: 'sem-quantidade', 'data-testid': 'pontos-sem-quantidade' },
        h('summary', {}, `Pontos sem quantidade (${semQuantidade.length})`),
        porRegiao(semQuantidade),
      ),
    );
  }
  if (pontos.length === 0) lista.append(h('p', { class: 'vazio-lista' }, 'O plano não tem pontos.'));

  const painel = [h('h2', {}, 'Pontos do plano'), lista];
  const avisos = Array.isArray(m.warnings) ? m.warnings : [];
  if (avisos.length) {
    painel.push(
      h(
        'section',
        { class: 'avisos', 'data-testid': 'avisos', 'aria-labelledby': 's-avisos' },
        h('h2', { id: 's-avisos' }, icone('alerta'), avisos.length === 1 ? '1 aviso do plano' : `${avisos.length} avisos do plano`),
        h('ul', {}, avisos.map((w) => h('li', {}, w.message || w.code))),
      ),
    );
  }

  const main = h(
    'main',
    { class: 'layout' },
    h('div', { class: 'conteudo' }, secaoVistas, secaoExpressoes, secaoVideos),
    h('aside', { class: 'painel', 'aria-label': 'Pontos e avisos' }, painel),
  );

  ligarDestaque(main);
  return [aviso, cabecalho, main];
}

/** Destaca os marcadores de um ponto ao passar o mouse ou focar o item (e o item ao passar no marcador). */
function ligarDestaque(raiz) {
  let atual = null;
  const ativar = (id) => {
    if (id === atual) return;
    atual = id;
    for (const el of raiz.querySelectorAll('[data-point-id]')) el.classList.toggle('is-active', id !== null && el.dataset.pointId === id);
    raiz.classList.toggle('tem-destaque', id !== null);
  };
  const alvo = (ev) => ev.target.closest?.('li[data-point-id], .marcador');
  raiz.addEventListener('mouseover', (ev) => {
    const el = alvo(ev);
    if (el) ativar(el.dataset.pointId);
  });
  raiz.addEventListener('mouseout', (ev) => {
    if (alvo(ev) && !alvo({ target: ev.relatedTarget || raiz })) ativar(null);
  });
  raiz.addEventListener('focusin', (ev) => {
    const el = alvo(ev);
    ativar(el ? el.dataset.pointId : null);
  });
  raiz.addEventListener('focusout', () => ativar(null));
}

function montarVideos(m, arquivo) {
  const videos = Array.isArray(m.videos) ? m.videos : [];
  const els = {};
  const botao = h('button', { type: 'button', class: 'botao-tocar', 'data-testid': 'tocar', 'aria-pressed': 'false', disabled: true }, icone('tocar'), h('span', {}, 'Tocar os dois'));

  const lugares = FASES.map(([fase, rotulo]) => {
    const caixa = h('div', { class: 'palco palco-video', 'data-testid': `video-${fase}` });
    const indisponivel = () => {
      delete els[fase];
      caixa.classList.add('is-vazio');
      caixa.replaceChildren(h('p', { class: 'vazio' }, icone('video'), 'Vídeo indisponível'));
      atualizar();
    };
    const info = videos.find((v) => v.phase === fase);
    if (!info) {
      queueMicrotask(indisponivel);
    } else {
      // Sem poster: a imagem neutra tem marcadores e o vídeo não. Com preload "auto",
      // o primeiro quadro do próprio vídeo aparece no lugar.
      const v = h('video', { muted: true, playsinline: true, loop: true, preload: 'auto', 'aria-label': `Vídeo ${rotulo.toLowerCase()}` });
      v.muted = true;
      v.addEventListener('error', indisponivel);
      v.addEventListener('loadedmetadata', atualizar);
      v.src = arquivo(info.file);
      els[fase] = v;
      caixa.append(v);
    }
    return h('figure', {}, caixa, h('figcaption', {}, rotulo));
  });

  function tocando() {
    return Object.values(els).some((v) => !v.paused);
  }
  function atualizar() {
    const algum = Object.keys(els).length > 0;
    botao.disabled = !algum;
    const t = tocando();
    botao.setAttribute('aria-pressed', String(t));
    botao.replaceChildren(icone(t ? 'pausar' : 'tocar'), h('span', {}, !algum ? 'Vídeos indisponíveis' : t ? 'Pausar' : 'Tocar os dois'));
  }
  // O "depois" segue o tempo do "antes".
  function sincronizar() {
    const { antes, depois } = els;
    if (antes && depois && Math.abs(depois.currentTime - antes.currentTime) > 0.08) depois.currentTime = antes.currentTime;
  }

  botao.addEventListener('click', () => {
    const lista = Object.values(els);
    if (tocando()) {
      lista.forEach((v) => v.pause());
    } else {
      sincronizar();
      lista.forEach((v) => v.play().catch(() => {}));
    }
  });
  for (const [fase] of FASES) {
    const v = els[fase];
    if (!v) continue;
    v.addEventListener('play', atualizar);
    v.addEventListener('pause', atualizar);
    if (fase === 'antes') {
      v.addEventListener('timeupdate', sincronizar);
      v.addEventListener('seeked', sincronizar);
    }
  }

  return h(
    'section',
    { class: 'secao', 'aria-labelledby': 's-videos' },
    h('div', { class: 'secao-topo' }, h('h2', { id: 's-videos' }, 'Vídeos'), botao),
    h('div', { class: 'comparacao' }, h('div', { class: 'par' }, lugares)),
  );
}

iniciar();
